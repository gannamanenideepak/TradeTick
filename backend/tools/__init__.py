"""LangChain tools and data clients for market data, news, and paper trading."""

from backend.tools.market_data import (
    calculate_rsi,
    fetch_quote_snapshot,
    fetch_time_series,
    get_price_history,
    get_sma,
    get_stock_price,
)
from backend.tools.news_data import classify_news_headline, fetch_company_news_raw, get_company_news
from backend.tools.paper_trading import (
    execute_user_order,
    fetch_alpaca_account,
    fetch_alpaca_positions,
    get_balance,
    get_stocks_owned,
    place_order,
)

ALL_AGENT_TOOLS = [
    get_stock_price,
    get_price_history,
    calculate_rsi,
    get_sma,
    get_company_news,
    get_stocks_owned,
    get_balance,
    place_order,
]

__all__ = [
    "ALL_AGENT_TOOLS",
    "get_stock_price",
    "get_price_history",
    "calculate_rsi",
    "get_sma",
    "get_company_news",
    "get_stocks_owned",
    "get_balance",
    "place_order",
    "fetch_time_series",
    "fetch_quote_snapshot",
    "fetch_company_news_raw",
    "classify_news_headline",
    "execute_user_order",
    "fetch_alpaca_account",
    "fetch_alpaca_positions",
]
