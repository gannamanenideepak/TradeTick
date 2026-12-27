"""Finnhub company news tool with LangSmith @traceable sentiment helper."""

from datetime import datetime, timedelta
from typing import Any
import finnhub
from langchain.tools import tool
from langsmith import traceable

from backend.config import settings

POSITIVE_KEYWORDS = {
    "beat", "beats", "surge", "surges", "record", "growth", "profit",
    "upgrade", "upgraded", "bullish", "rally", "rallies", "gain", "gains",
    "partnership", "approval", "approved", "dividend", "outperform", "strong",
}
NEGATIVE_KEYWORDS = {
    "miss", "misses", "drop", "drops", "plunge", "plunges", "loss", "crash",
    "downgrade", "downgraded", "bearish", "lawsuit", "antitrust", "probe",
    "investigation", "recall", "warning", "cuts", "layoff", "layoffs", "tariff",
}


@traceable(name="classify_news_headline", run_type="chain")
def classify_news_headline(headline: str) -> str:
    """Classify a single news headline as positive, negative, or neutral."""
    words = set(headline.lower().replace(",", " ").replace(".", " ").split())
    pos_hits = len(words & POSITIVE_KEYWORDS)
    neg_hits = len(words & NEGATIVE_KEYWORDS)
    if pos_hits > neg_hits:
        return "positive"
    if neg_hits > pos_hits:
        return "negative"
    return "neutral"


@traceable(name="fetch_finnhub_news", run_type="tool")
def fetch_company_news_raw(ticker: str, days: int = 7, limit: int = 5) -> list[dict[str, Any]]:
    """Fetch recent company news from Finnhub and attach headline sentiment."""
    if not settings.finnhub_api_key:
        raise ValueError("FINNHUB_API_KEY is not configured.")

    client = finnhub.Client(api_key=settings.finnhub_api_key)
    today = datetime.now().strftime("%Y-%m-%d")
    start = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
    raw = client.company_news(ticker.upper(), _from=start, to=today) or []

    items = []
    for article in raw[:limit]:
        headline = article.get("headline", "").strip()
        if not headline:
            continue
        items.append(
            {
                "headline": headline,
                "source": article.get("source", ""),
                "url": article.get("url", ""),
                "datetime": article.get("datetime", 0),
                "sentiment": classify_news_headline(headline),
            }
        )
    return items


@tool
def get_company_news(ticker: str) -> str:
    """Get the latest 5 news headlines for a stock from the past 7 days with sentiment tags. Example: ticker='AAPL'"""
    try:
        items = fetch_company_news_raw(ticker.upper(), days=7, limit=5)
    except Exception as exc:
        return f"Could not fetch news for {ticker}: {exc}"

    if not items:
        return f"No recent news found for {ticker.upper()} in the past 7 days."

    lines = [f"  • [{item['sentiment'].upper()}] {item['headline']}" for item in items]
    return f"Latest news for {ticker.upper()}:\n" + "\n".join(lines)
