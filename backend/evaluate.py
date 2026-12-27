"""Automated evaluation suite for the TradeTick AI Trading Agent.

Measures:
1. Tool-calling / data completeness (price, RSI, SMA50, SMA200, news parsed)
2. Structured output compliance (DECISION, CONFIDENCE, Rationale)
3. Numerical grounding (LLM-reported price & RSI match live TwelveData values)
4. Decision-rule consistency (BUY/SELL/HOLD aligns with RSI/SMA/News cutoffs)
5. End-to-end latency (ms)
"""

import json
import time
from typing import Any

from langsmith import traceable

from backend.agent import ask_trading_agent
from backend.tools.market_data import fetch_quote_snapshot

DEFAULT_EVAL_CASES = [
    {"ticker": "NVDA", "query": "Should I buy NVDA today?"},
    {"ticker": "AAPL", "query": "Should I buy AAPL today?"},
    {"ticker": "MSFT", "query": "Analyze MSFT and tell me whether to buy, sell, or hold."},
]


def _is_rule_consistent(result: dict[str, Any]) -> bool:
    decision = result.get("decision")
    rsi = result.get("rsi")
    sma_signal = result.get("sma_signal")
    news = result.get("news_sentiment")
    if decision not in ("BUY", "SELL", "HOLD"):
        return False
    # Basic logical consistency checks against the trading rules:
    # - Should not BUY when RSI > 70 (Overbought) or news is Negative
    if decision == "BUY":
        if rsi is not None and rsi > 70:
            return False
        if news == "Negative":
            return False
    # - Death Cross + Negative news should not be BUY
    if sma_signal == "Death Cross" and news == "Negative" and decision == "BUY":
        return False
    return True


@traceable(name="evaluate_trading_agent", run_type="chain", tags=["trader-agent", "eval"])
def run_agent_evaluation(cases: list[dict[str, str]] | None = None) -> dict[str, Any]:
    """Run live end-to-end evaluation across benchmark stock queries."""
    eval_cases = cases or DEFAULT_EVAL_CASES
    results: list[dict[str, Any]] = []

    for case in eval_cases:
        ticker = case["ticker"].upper()
        query = case["query"]

        t0 = time.perf_counter()
        agent_out = ask_trading_agent(query=query, ticker=ticker)
        # fetch_quote_snapshot reuses the TTL cache warmed by the agent's tools (0 extra credits)
        truth = fetch_quote_snapshot(ticker)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)

        # 1. Structured output compliance
        required_fields = ["decision", "confidence", "current_price", "rsi", "news_sentiment", "rationale"]
        present_fields = sum(1 for f in required_fields if agent_out.get(f))
        format_score = present_fields / len(required_fields)

        # 2. Tool completeness (price, rsi, sma_50, sma_200, sma_signal)
        tool_fields = ["current_price", "rsi", "sma_50", "sma_200", "sma_signal"]
        tool_present = sum(1 for f in tool_fields if agent_out.get(f) is not None)
        tool_score = tool_present / len(tool_fields)

        # 3. Numerical grounding (price within 1%, RSI within 1.5 points of live TwelveData)
        price_ok = (
            agent_out.get("current_price") is not None
            and abs(agent_out["current_price"] - truth["current_price"]) <= max(0.5, truth["current_price"] * 0.01)
        )
        rsi_ok = (
            agent_out.get("rsi") is not None
            and truth.get("rsi_14") is not None
            and abs(agent_out["rsi"] - truth["rsi_14"]) <= 1.5
        )
        grounding_score = (int(price_ok) + int(rsi_ok)) / 2.0

        # 4. Rule consistency
        rule_ok = _is_rule_consistent(agent_out)

        results.append(
            {
                "ticker": ticker,
                "decision": agent_out.get("decision"),
                "confidence": agent_out.get("confidence"),
                "truth_price": truth["current_price"],
                "agent_price": agent_out.get("current_price"),
                "truth_rsi": truth.get("rsi_14"),
                "agent_rsi": agent_out.get("rsi"),
                "sma_signal": agent_out.get("sma_signal"),
                "format_compliance_pct": round(format_score * 100, 1),
                "tool_completeness_pct": round(tool_score * 100, 1),
                "numerical_grounding_pct": round(grounding_score * 100, 1),
                "rule_consistent": rule_ok,
                "latency_ms": agent_out.get("latency_ms", elapsed_ms),
                "langsmith_run_id": agent_out.get("langsmith", {}).get("run_id"),
            }
        )

    n = max(len(results), 1)
    latencies = sorted(r["latency_ms"] for r in results)
    summary = {
        "total_cases": len(results),
        "avg_format_compliance_pct": round(sum(r["format_compliance_pct"] for r in results) / n, 1),
        "avg_tool_completeness_pct": round(sum(r["tool_completeness_pct"] for r in results) / n, 1),
        "avg_numerical_grounding_pct": round(sum(r["numerical_grounding_pct"] for r in results) / n, 1),
        "rule_consistency_pct": round((sum(1 for r in results if r["rule_consistent"]) / n) * 100, 1),
        "avg_latency_ms": int(sum(latencies) / n),
        "p95_latency_ms": latencies[-1] if latencies else 0,
    }

    return {"summary": summary, "cases": results}


if __name__ == "__main__":
    report = run_agent_evaluation()
    print(json.dumps(report, indent=2))
