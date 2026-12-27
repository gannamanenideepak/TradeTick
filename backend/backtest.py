"""Strategy evaluation and benchmark comparison engine (Agent vs. RSI Baseline vs. Buy & Hold)."""

import math
from typing import Any, Optional
import numpy as np
from langsmith import traceable

from backend.database import db
from backend.tools.market_data import fetch_time_series


def compute_sma(closes: list[float], period: int) -> list[Optional[float]]:
    """Compute rolling Simple Moving Average."""
    result: list[Optional[float]] = [None] * len(closes)
    if period <= 0 or len(closes) < period:
        return result
    window_sum = sum(closes[:period])
    result[period - 1] = window_sum / period
    for i in range(period, len(closes)):
        window_sum += closes[i] - closes[i - period]
        result[i] = window_sum / period
    return result


def compute_rsi(closes: list[float], period: int = 14) -> list[Optional[float]]:
    """Compute rolling Wilder RSI(14)."""
    result: list[Optional[float]] = [None] * len(closes)
    if len(closes) <= period:
        return result

    deltas = [closes[i] - closes[i - 1] for i in range(1, len(closes))]
    gains = [max(d, 0.0) for d in deltas[:period]]
    losses = [abs(min(d, 0.0)) for d in deltas[:period]]

    avg_gain = sum(gains) / period
    avg_loss = sum(losses) / period

    if avg_loss == 0:
        result[period] = 100.0
    else:
        rs = avg_gain / avg_loss
        result[period] = 100.0 - (100.0 / (1.0 + rs))

    for i in range(period, len(deltas)):
        gain = max(deltas[i], 0.0)
        loss = abs(min(deltas[i], 0.0))
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period
        if avg_loss == 0:
            result[i + 1] = 100.0
        else:
            rs = avg_gain / avg_loss
            result[i + 1] = 100.0 - (100.0 / (1.0 + rs))

    return result


def _calculate_metrics(
    equity_series: list[float],
    closed_pnls: list[float],
    initial_capital: float,
) -> dict[str, Any]:
    if not equity_series:
        return {
            "final_equity": initial_capital,
            "total_return_usd": 0.0,
            "total_return_pct": 0.0,
            "cagr_pct": 0.0,
            "sharpe_ratio": 0.0,
            "max_drawdown_pct": 0.0,
            "win_rate_pct": 0.0,
            "total_trades": 0,
        }

    final_eq = equity_series[-1]
    total_ret_usd = final_eq - initial_capital
    total_ret_pct = (total_ret_usd / initial_capital) * 100.0 if initial_capital > 0 else 0.0

    # Annualized return assuming ~252 trading days per year
    n_days = max(len(equity_series), 1)
    if final_eq > 0 and initial_capital > 0:
        cagr_pct = ((final_eq / initial_capital) ** (252.0 / n_days) - 1.0) * 100.0
    else:
        cagr_pct = 0.0

    # Daily returns for Sharpe
    daily_returns = []
    for i in range(1, len(equity_series)):
        prev = equity_series[i - 1]
        if prev > 0:
            daily_returns.append((equity_series[i] - prev) / prev)

    if len(daily_returns) >= 2:
        std = float(np.std(daily_returns, ddof=1))
        mean = float(np.mean(daily_returns))
        sharpe = (mean / std) * math.sqrt(252.0) if std > 1e-12 else 0.0
    else:
        sharpe = 0.0

    # Max drawdown
    peak = equity_series[0]
    max_dd = 0.0
    for eq in equity_series:
        if eq > peak:
            peak = eq
        dd = ((peak - eq) / peak) * 100.0 if peak > 0 else 0.0
        if dd > max_dd:
            max_dd = dd

    wins = sum(1 for p in closed_pnls if p > 0)
    win_rate = (wins / len(closed_pnls)) * 100.0 if closed_pnls else 0.0

    return {
        "final_equity": round(final_eq, 2),
        "total_return_usd": round(total_ret_usd, 2),
        "total_return_pct": round(total_ret_pct, 2),
        "cagr_pct": round(cagr_pct, 2),
        "sharpe_ratio": round(sharpe, 2),
        "max_drawdown_pct": round(max_dd, 2),
        "win_rate_pct": round(win_rate, 2),
        "total_trades": len(closed_pnls),
    }


def _simulate_agent_strategy(
    bars: list[dict[str, Any]],
    start_idx: int,
    rsi: list[Optional[float]],
    sma_50: list[Optional[float]],
    sma_200: list[Optional[float]],
    initial_capital: float,
    stop_loss_pct: float = 0.08,
) -> tuple[list[float], list[float], list[dict[str, Any]]]:
    """Simulate the agent's combined RSI + Golden Cross + Risk-Management rules."""
    cash = initial_capital
    shares = 0.0
    entry_price = 0.0
    equity_curve: list[float] = []
    closed_pnls: list[float] = []
    trades: list[dict[str, Any]] = []

    for i in range(start_idx, len(bars)):
        bar = bars[i]
        price = bar["close"]
        r = rsi[i]
        s50 = sma_50[i]
        s200 = sma_200[i]

        if shares == 0:
            # Entry: bullish trend (Golden Cross or price above SMA50) + healthy RSI (not overbought)
            trend_ok = (s50 is not None and s200 is not None and s50 > s200) or (
                s50 is not None and price > s50
            )
            rsi_ok = r is not None and (30.0 <= r <= 65.0)
            if trend_ok and rsi_ok and cash >= price:
                shares = cash / price
                entry_price = price
                cash = 0.0
                trades.append(
                    {
                        "date": bar["datetime"],
                        "side": "buy",
                        "price": round(price, 2),
                        "shares": round(shares, 4),
                        "rsi": round(r, 1),
                        "reason": "Bullish trend + RSI in healthy entry zone",
                    }
                )
        else:
            # Exit: overbought RSI, bearish Death Cross reversal, or stop-loss hit
            hit_stop = price <= entry_price * (1.0 - stop_loss_pct)
            overbought = r is not None and r > 72.0
            bearish_cross = s50 is not None and s200 is not None and s50 < s200 and price < s50

            if hit_stop or overbought or bearish_cross:
                proceeds = shares * price
                pnl = (price - entry_price) * shares
                closed_pnls.append(pnl)
                reason = (
                    "Stop-loss triggered"
                    if hit_stop
                    else ("RSI Overbought (>72)" if overbought else "Death Cross trend reversal")
                )
                trades.append(
                    {
                        "date": bar["datetime"],
                        "side": "sell",
                        "price": round(price, 2),
                        "shares": round(shares, 4),
                        "pnl": round(pnl, 2),
                        "reason": reason,
                    }
                )
                cash = proceeds
                shares = 0.0
                entry_price = 0.0

        equity_curve.append(round(cash + shares * price, 2))

    # Mark-to-market open position in closed_pnls only for final metrics if closed; keep equity accurate
    return equity_curve, closed_pnls, trades


def _simulate_rsi_baseline(
    bars: list[dict[str, Any]],
    start_idx: int,
    rsi: list[Optional[float]],
    initial_capital: float,
) -> tuple[list[float], list[float]]:
    """Simple RSI-only baseline: buy < 30, sell > 70."""
    cash = initial_capital
    shares = 0.0
    entry_price = 0.0
    equity_curve: list[float] = []
    closed_pnls: list[float] = []

    for i in range(start_idx, len(bars)):
        price = bars[i]["close"]
        r = rsi[i]
        if shares == 0 and r is not None and r < 30.0 and cash >= price:
            shares = cash / price
            entry_price = price
            cash = 0.0
        elif shares > 0 and r is not None and r > 70.0:
            closed_pnls.append((price - entry_price) * shares)
            cash = shares * price
            shares = 0.0
        equity_curve.append(round(cash + shares * price, 2))

    return equity_curve, closed_pnls


def _simulate_buy_and_hold(
    bars: list[dict[str, Any]],
    start_idx: int,
    initial_capital: float,
) -> list[float]:
    if start_idx >= len(bars):
        return []
    start_price = bars[start_idx]["close"]
    shares = initial_capital / start_price if start_price > 0 else 0.0
    return [round(shares * bars[i]["close"], 2) for i in range(start_idx, len(bars))]


@traceable(name="run_backtest", run_type="chain", tags=["trader-agent", "backtest"])
def run_backtest(
    ticker: str,
    *,
    days: int = 120,
    initial_capital: float = 100000.0,
    benchmark_ticker: Optional[str] = None,
    bars_override: Optional[list[dict[str, Any]]] = None,
    benchmark_bars_override: Optional[list[dict[str, Any]]] = None,
    persist: bool = True,
) -> dict[str, Any]:
    """Evaluate the Agent strategy against RSI-only baseline and Buy & Hold benchmark."""
    sym = ticker.upper().strip()
    bench_sym = (benchmark_ticker or sym).upper().strip()

    # Fetch extra warmup bars so SMA(200) is ready when possible
    warmup = 200
    bars = bars_override or fetch_time_series(sym, outputsize=days + warmup)
    if len(bars) < 30:
        raise ValueError(f"Insufficient historical data for {sym} (got {len(bars)} bars).")

    if bench_sym == sym:
        bench_bars = bars
    else:
        bench_bars = benchmark_bars_override or fetch_time_series(bench_sym, outputsize=len(bars))

    eval_len = min(days, len(bars) - 20)
    start_idx = len(bars) - eval_len

    closes = [b["close"] for b in bars]
    rsi = compute_rsi(closes, 14)
    sma_50 = compute_sma(closes, 50)
    sma_200 = compute_sma(closes, 200)

    agent_eq, agent_pnls, agent_trades = _simulate_agent_strategy(
        bars, start_idx, rsi, sma_50, sma_200, initial_capital
    )
    rsi_eq, rsi_pnls = _simulate_rsi_baseline(bars, start_idx, rsi, initial_capital)

    bench_start = max(len(bench_bars) - eval_len, 0)
    bench_eq = _simulate_buy_and_hold(bench_bars, bench_start, initial_capital)
    # Align lengths if external benchmark has slight calendar mismatch
    min_len = min(len(agent_eq), len(bench_eq), len(rsi_eq))
    agent_eq = agent_eq[:min_len]
    rsi_eq = rsi_eq[:min_len]
    bench_eq = bench_eq[:min_len]

    agent_metrics = _calculate_metrics(agent_eq, agent_pnls, initial_capital)
    rsi_metrics = _calculate_metrics(rsi_eq, rsi_pnls, initial_capital)
    bench_metrics = _calculate_metrics(bench_eq, [], initial_capital)

    alpha_vs_bench = round(
        agent_metrics["total_return_pct"] - bench_metrics["total_return_pct"], 2
    )
    alpha_vs_rsi = round(
        agent_metrics["total_return_pct"] - rsi_metrics["total_return_pct"], 2
    )

    curve = []
    for idx in range(min_len):
        bar = bars[start_idx + idx]
        curve.append(
            {
                "date": bar["datetime"],
                "price": round(bar["close"], 2),
                "agent_equity": agent_eq[idx],
                "rsi_baseline_equity": rsi_eq[idx],
                "benchmark_equity": bench_eq[idx],
            }
        )

    outperformed = alpha_vs_bench > 0
    verdict = (
        f"Agent Strategy outperformed {bench_sym} Buy & Hold by +{alpha_vs_bench}% "
        f"with {agent_metrics['max_drawdown_pct']}% max drawdown (Sharpe {agent_metrics['sharpe_ratio']})."
        if outperformed
        else f"Agent Strategy trailed {bench_sym} Buy & Hold by {alpha_vs_bench}% "
        f"with {agent_metrics['max_drawdown_pct']}% max drawdown (Sharpe {agent_metrics['sharpe_ratio']})."
    )

    result = {
        "ticker": sym,
        "benchmark_ticker": bench_sym,
        "days": min_len,
        "initial_capital": initial_capital,
        "period": {
            "start": bars[start_idx]["datetime"],
            "end": bars[start_idx + min_len - 1]["datetime"],
        },
        "agent_strategy": agent_metrics,
        "rsi_baseline": rsi_metrics,
        "benchmark_strategy": bench_metrics,
        "comparison": {
            "alpha_pct": alpha_vs_bench,
            "alpha_vs_rsi_pct": alpha_vs_rsi,
            "outperformed_benchmark": outperformed,
            "outperformed_rsi_baseline": alpha_vs_rsi > 0,
            "verdict": verdict,
        },
        "trades": agent_trades,
        "equity_curve": curve,
    }

    if persist:
        result["backtest_id"] = db.record_backtest(result)

    return result
