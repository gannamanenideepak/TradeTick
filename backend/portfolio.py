"""Single-user portfolio & trade performance analytics (Groww-style metrics)."""

from collections import defaultdict, deque
from datetime import datetime
from typing import Any

from backend.database import db
from backend.tools.paper_trading import (
    fetch_alpaca_account,
    fetch_alpaca_open_orders,
    fetch_alpaca_positions,
)


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def compute_trade_analytics(trades: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute FIFO realized P&L, win rate, profit factor, and holding-time analytics."""
    chronological = sorted(trades, key=lambda t: (t["executed_at"], t["id"]))
    lots: dict[str, deque[dict[str, Any]]] = defaultdict(deque)

    closed_trades: list[dict[str, Any]] = []
    ticker_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"ticker": "", "trades": 0, "realized_pl": 0.0, "wins": 0, "losses": 0}
    )

    buy_count = 0
    sell_count = 0

    for t in chronological:
        sym = t["ticker"].upper()
        qty = float(t["quantity"])
        price = float(t["price"])
        ts = _parse_iso(t["executed_at"])
        ticker_stats[sym]["ticker"] = sym
        ticker_stats[sym]["trades"] += 1

        if t["side"] == "buy":
            buy_count += 1
            lots[sym].append({"qty": qty, "price": price, "ts": ts})
        else:
            sell_count += 1
            remaining = qty
            while remaining > 1e-9 and lots[sym]:
                lot = lots[sym][0]
                matched = min(remaining, lot["qty"])
                pnl = (price - lot["price"]) * matched
                hold_hours = max((ts - lot["ts"]).total_seconds() / 3600.0, 0.0)

                closed_trades.append(
                    {
                        "ticker": sym,
                        "quantity": matched,
                        "entry_price": lot["price"],
                        "exit_price": price,
                        "realized_pl": round(pnl, 2),
                        "return_pct": round(((price - lot["price"]) / lot["price"]) * 100, 2)
                        if lot["price"] > 0
                        else 0.0,
                        "holding_hours": round(hold_hours, 2),
                        "opened_at": lot["ts"].isoformat(),
                        "closed_at": ts.isoformat(),
                    }
                )

                ticker_stats[sym]["realized_pl"] += pnl
                if pnl > 0:
                    ticker_stats[sym]["wins"] += 1
                elif pnl < 0:
                    ticker_stats[sym]["losses"] += 1

                lot["qty"] -= matched
                remaining -= matched
                if lot["qty"] <= 1e-9:
                    lots[sym].popleft()

    wins = [c for c in closed_trades if c["realized_pl"] > 0]
    losses = [c for c in closed_trades if c["realized_pl"] < 0]

    gross_profit = sum(c["realized_pl"] for c in wins)
    gross_loss = abs(sum(c["realized_pl"] for c in losses))
    total_realized_pl = round(sum(c["realized_pl"] for c in closed_trades), 2)

    win_rate = round((len(wins) / len(closed_trades)) * 100, 2) if closed_trades else 0.0
    profit_factor = round(gross_profit / gross_loss, 2) if gross_loss > 0 else (999.0 if gross_profit > 0 else 0.0)
    avg_hold_hours = (
        round(sum(c["holding_hours"] for c in closed_trades) / len(closed_trades), 2)
        if closed_trades
        else 0.0
    )

    best_trade = max(closed_trades, key=lambda c: c["realized_pl"], default=None)
    worst_trade = min(closed_trades, key=lambda c: c["realized_pl"], default=None)

    for s in ticker_stats.values():
        s["realized_pl"] = round(s["realized_pl"], 2)

    return {
        "total_trades": len(chronological),
        "buy_trades": buy_count,
        "sell_trades": sell_count,
        "closed_trades_count": len(closed_trades),
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "win_rate_pct": win_rate,
        "total_realized_pl": total_realized_pl,
        "gross_profit": round(gross_profit, 2),
        "gross_loss": round(gross_loss, 2),
        "profit_factor": profit_factor,
        "avg_holding_hours": avg_hold_hours,
        "best_trade": best_trade,
        "worst_trade": worst_trade,
        "closed_trades": list(reversed(closed_trades)),
        "ticker_breakdown": sorted(
            ticker_stats.values(), key=lambda x: x["realized_pl"], reverse=True
        ),
    }


def get_portfolio_overview() -> dict[str, Any]:
    """Build complete single-user Groww-style portfolio overview + analytics."""
    trades = db.list_trades_chronological()
    trade_analytics = compute_trade_analytics(trades)

    alpaca_connected = False
    alpaca_error = None
    holdings: list[dict[str, Any]] = []
    pending_orders: list[dict[str, Any]] = []
    equity = 100000.0
    cash = 100000.0
    buying_power = 200000.0
    day_pl = 0.0

    try:
        acct = fetch_alpaca_account()
        raw_positions = fetch_alpaca_positions()
        raw_open_orders = fetch_alpaca_open_orders()
        alpaca_connected = True

        for o in raw_open_orders:
            pending_orders.append(
                {
                    "order_id": o.get("id", ""),
                    "ticker": o.get("symbol", ""),
                    "side": o.get("side", "buy"),
                    "quantity": float(o.get("qty") or 0),
                    "status": o.get("status", "accepted"),
                    "submitted_at": o.get("submitted_at", ""),
                }
            )

        equity = float(acct.get("equity", 0))
        cash = float(acct.get("cash", 0))
        buying_power = float(acct.get("buying_power", 0))
        last_equity = float(acct.get("last_equity", equity))
        day_pl = round(equity - last_equity, 2)

        total_market_value = sum(float(p.get("market_value", 0)) for p in raw_positions)
        for p in raw_positions:
            qty = float(p.get("qty", 0))
            avg_entry = float(p.get("avg_entry_price", 0))
            curr_price = float(p.get("current_price", 0))
            market_val = float(p.get("market_value", 0))
            invested_val = qty * avg_entry
            unrealized = float(p.get("unrealized_pl", 0))
            unrealized_pct = float(p.get("unrealized_plpc", 0)) * 100
            alloc_pct = (market_val / total_market_value * 100) if total_market_value > 0 else 0.0

            holdings.append(
                {
                    "ticker": p["symbol"],
                    "quantity": qty,
                    "avg_buy_price": round(avg_entry, 2),
                    "current_price": round(curr_price, 2),
                    "invested_value": round(invested_val, 2),
                    "market_value": round(market_val, 2),
                    "unrealized_pl": round(unrealized, 2),
                    "unrealized_pl_pct": round(unrealized_pct, 2),
                    "allocation_pct": round(alloc_pct, 2),
                    "day_change_pct": round(float(p.get("change_today", 0)) * 100, 2),
                }
            )
    except Exception as exc:
        alpaca_error = str(exc)

    invested_value = round(sum(h["invested_value"] for h in holdings), 2)
    current_holdings_value = round(sum(h["market_value"] for h in holdings), 2)
    unrealized_pl = round(sum(h["unrealized_pl"] for h in holdings), 2)
    unrealized_pl_pct = round((unrealized_pl / invested_value) * 100, 2) if invested_value > 0 else 0.0

    if alpaca_connected:
        db.record_snapshot(
            equity=equity,
            cash=cash,
            buying_power=buying_power,
            invested_value=invested_value,
            unrealized_pl=unrealized_pl,
            realized_pl=trade_analytics["total_realized_pl"],
        )

    return {
        "alpaca_connected": alpaca_connected,
        "alpaca_error": alpaca_error,
        "summary": {
            "equity": round(equity, 2),
            "cash": round(cash, 2),
            "buying_power": round(buying_power, 2),
            "invested_value": invested_value,
            "current_holdings_value": current_holdings_value,
            "unrealized_pl": unrealized_pl,
            "unrealized_pl_pct": unrealized_pl_pct,
            "realized_pl": trade_analytics["total_realized_pl"],
            "total_pl": round(unrealized_pl + trade_analytics["total_realized_pl"], 2),
            "day_pl": day_pl,
        },
        "holdings": holdings,
        "pending_orders": pending_orders,
        "trade_analytics": trade_analytics,
        "equity_curve": db.list_snapshots(limit=300),
    }
