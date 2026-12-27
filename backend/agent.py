"""LangChain + Gemini 2.5 Flash trading analyst agent with precise LangSmith tracing."""

import re
import time
from typing import Any, Optional

from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langsmith import traceable
from langsmith.run_helpers import get_current_run_tree

from backend.config import LANGSMITH_ENABLED, settings
from backend.database import db
from backend.tools import ALL_AGENT_TOOLS

SYSTEM_PROMPT = """You are a professional personal stock trading analyst for a single-user paper trading platform.
When asked to analyse a stock or answer a trading question, follow these steps in order:
1. Check current price → get_stock_price
2. Check recent 10-day price history → get_price_history
3. Calculate 14-day RSI → calculate_rsi
4. Get 50-day and 200-day SMA → get_sma
5. Get recent news headlines → get_company_news
6. Check what the user currently owns and their balance → get_stocks_owned, get_balance
7. Combine all signals and output your analysis in this exact format:

═══════════════════════════════════════════
STOCK ANALYSIS REPORT: [TICKER]
═══════════════════════════════════════════
DECISION: BUY / SELL / HOLD
CONFIDENCE: High / Medium / Low

Current Price: $[price]
Recent trend: [describe direction from price history]
RSI(14): [value] → [Overbought / Neutral / Oversold]
SMA: [Golden Cross / Death Cross] — 50-day SMA: $[price] | 200-day SMA: $[price]
News: [Positive / Neutral / Negative]
Key headlines:
  • [headline 1]
  • [headline 2]

Rationale: [2-3 sentences combining technicals, news, and current portfolio exposure]
Risk Note: Paper trading simulation for personal strategy evaluation only.
═══════════════════════════════════════════

IMPORTANT EXECUTION RULE:
- By default, DO NOT place any order automatically — the user reviews your recommendation and executes trades themselves in their portfolio.
- Only call place_order if the user explicitly asks you to place/execute a trade in their prompt.
- If the user asks a general portfolio question (e.g. "What do I own?"), answer directly using get_stocks_owned and get_balance without forcing a stock report."""


def _build_agent():
    if not settings.google_api_key:
        raise ValueError("GOOGLE_API_KEY is not configured. Add it to .env to run the AI agent.")

    model = init_chat_model(
        settings.gemini_model,
        api_key=settings.google_api_key,
        temperature=0.1,
    )
    return create_agent(
        model=model,
        tools=ALL_AGENT_TOOLS,
        system_prompt=SYSTEM_PROMPT,
    )


def _extract_text(content: Any) -> str:
    """Normalize LangChain message content (str or list of content blocks) to plain text."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = [
            block.get("text", "")
            for block in content
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        if parts:
            return "\n".join(parts)
    return str(content)


_NON_TICKER_WORDS = {
    "I", "A", "AN", "THE", "TO", "IN", "ON", "OR", "OF", "AT", "BY", "IS", "IT",
    "BE", "DO", "GO", "IF", "MY", "NO", "SO", "UP", "US", "WE", "AM", "ARE",
    "AND", "FOR", "NOT", "SHOULD", "BUY", "SELL", "HOLD", "RSI", "SMA", "AI",
    "USD", "CEO", "SEC", "ETF", "TODAY", "NOW", "WHAT", "HOW", "WHY", "CAN",
}


def _extract_ticker(query: str, explicit_ticker: Optional[str] = None) -> Optional[str]:
    if explicit_ticker:
        return explicit_ticker.upper().strip()
    for match in re.finditer(r"\b([A-Z]{1,5}(?::[A-Z]{2,4})?)\b", query):
        candidate = match.group(1)
        if candidate not in _NON_TICKER_WORDS:
            return candidate
    return None


def _parse_report_fields(text: str) -> dict[str, Any]:
    """Extract structured metrics and indicator cutoffs from the agent's report."""
    decision_m = re.search(r"DECISION:\s*(BUY|SELL|HOLD)", text, re.IGNORECASE)
    conf_m = re.search(r"CONFIDENCE:\s*(High|Medium|Low)", text, re.IGNORECASE)
    price_m = re.search(r"Current Price:\s*\$?([\d,]+\.?\d*)", text, re.IGNORECASE)
    rsi_m = re.search(r"RSI\(14\):\s*([\d.]+)", text, re.IGNORECASE)
    sma50_m = re.search(r"50-day SMA[:\s(]+\$?([\d,]+\.?\d*)", text, re.IGNORECASE)
    sma200_m = re.search(r"200-day SMA[:\s(]+\$?([\d,]+\.?\d*)", text, re.IGNORECASE)
    sma_cross_m = re.search(r"SMA:\s*(Golden Cross|Death Cross)", text, re.IGNORECASE)
    news_m = re.search(r"News:\s*(Positive|Neutral|Negative)", text, re.IGNORECASE)
    rationale_m = re.search(r"Rationale:\s*(.+?)(?:\nRisk Note:|\n═|$)", text, re.IGNORECASE | re.DOTALL)

    rsi_val = float(rsi_m.group(1)) if rsi_m else None
    sma_50 = float(sma50_m.group(1).replace(",", "")) if sma50_m else None
    sma_200 = float(sma200_m.group(1).replace(",", "")) if sma200_m else None
    sma_signal = (
        sma_cross_m.group(1).title()
        if sma_cross_m
        else ("Golden Cross" if (sma_50 and sma_200 and sma_50 > sma_200) else ("Death Cross" if (sma_50 and sma_200) else None))
    )
    decision = decision_m.group(1).upper() if decision_m else None
    news_sentiment = news_m.group(1).capitalize() if news_m else None

    if rsi_val is not None:
        rsi_zone = "Overbought (>70)" if rsi_val > 70 else ("Oversold (<30)" if rsi_val < 30 else "Normal (30–70)")
    else:
        rsi_zone = None

    if decision == "BUY":
        decision_rule = "BUY: Bullish trend (50-SMA > 200-SMA) + RSI in 30–70 entry zone + non-negative news."
    elif decision == "SELL":
        decision_rule = "SELL: Overbought RSI (>70) or Death Cross (50-SMA < 200-SMA) with negative pressure."
    elif decision == "HOLD":
        if sma_signal == "Death Cross":
            decision_rule = "HOLD: Death Cross (50-SMA < 200-SMA) — waiting for bullish trend confirmation before entry."
        else:
            decision_rule = "HOLD: Waiting for RSI to cool below 65–70 or clearer confirmation before entry."
    else:
        decision_rule = ""

    return {
        "decision": decision,
        "confidence": conf_m.group(1).capitalize() if conf_m else None,
        "current_price": float(price_m.group(1).replace(",", "")) if price_m else None,
        "rsi": rsi_val,
        "rsi_zone": rsi_zone,
        "sma_50": sma_50,
        "sma_200": sma_200,
        "sma_signal": sma_signal,
        "news_sentiment": news_sentiment,
        "decision_rule": decision_rule,
        "rationale": rationale_m.group(1).strip() if rationale_m else "",
    }


@traceable(
    name="trading_agent_analysis",
    run_type="chain",
    tags=["trader-agent", "single-user", "gemini-2.5-flash"],
)
def ask_trading_agent(query: str, ticker: Optional[str] = None) -> dict[str, Any]:
    """Run the trading agent for a user query and persist the traced result."""
    started = time.perf_counter()
    resolved_ticker = _extract_ticker(query, ticker)
    prompt = query if not ticker else f"[Target Ticker: {ticker.upper()}] {query}"

    agent = _build_agent()
    run_config = {
        "run_name": f"TraderAgent:{resolved_ticker or 'Portfolio'}",
        "tags": ["trader-agent", resolved_ticker or "general"],
        "metadata": {
            "ticker": resolved_ticker,
            "user_mode": "single-user",
            "langsmith_project": settings.langsmith_project,
        },
    }

    response = agent.invoke(
        {"messages": [{"role": "user", "content": prompt}]},
        config=run_config,
    )
    raw_text = _extract_text(response["messages"][-1].content)
    latency_ms = int((time.perf_counter() - started) * 1000)

    run_tree = get_current_run_tree()
    run_id = str(run_tree.id) if run_tree else None
    langsmith_url = None
    if run_tree and LANGSMITH_ENABLED:
        try:
            langsmith_url = run_tree.get_url()
        except Exception:
            langsmith_url = None

    parsed = _parse_report_fields(raw_text)
    analysis_record = {
        "ticker": resolved_ticker,
        "query": query,
        "decision": parsed["decision"],
        "confidence": parsed["confidence"],
        "current_price": parsed["current_price"],
        "rsi": parsed["rsi"],
        "sma_50": parsed["sma_50"],
        "sma_200": parsed["sma_200"],
        "news_sentiment": parsed["news_sentiment"],
        "rationale": parsed["rationale"],
        "raw_response": raw_text,
        "langsmith_run_id": run_id,
        "langsmith_url": langsmith_url,
        "latency_ms": latency_ms,
    }
    analysis_id = db.record_analysis(analysis_record)

    return {
        "analysis_id": analysis_id,
        "ticker": resolved_ticker,
        "query": query,
        **parsed,
        "raw_response": raw_text,
        "langsmith": {
            "enabled": LANGSMITH_ENABLED,
            "project": settings.langsmith_project,
            "run_id": run_id,
            "url": langsmith_url,
        },
        "latency_ms": latency_ms,
    }
