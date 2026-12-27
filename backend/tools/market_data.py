"""TwelveData market data tools with TTL caching and LangSmith tracing."""

import time
from typing import Any
import requests
from langchain.tools import tool
from langsmith import traceable

from backend.config import settings

TWELVEDATA_BASE_URL = "https://api.twelvedata.com"

# Simple in-memory TTL cache to preserve TwelveData's 800 credits/day free quota
_CACHE: dict[str, tuple[float, Any]] = {}


def _get_cached(key: str, ttl_seconds: int) -> Any | None:
    entry = _CACHE.get(key)
    if entry and (time.time() - entry[0]) < ttl_seconds:
        return entry[1]
    return None


def _set_cached(key: str, value: Any) -> None:
    _CACHE[key] = (time.time(), value)


@traceable(name="twelvedata_request", run_type="tool")
def _twelvedata_get(endpoint: str, params: dict[str, Any], ttl_seconds: int = 60) -> dict[str, Any]:
    if not settings.twelvedata_api_key:
        return {"status": "error", "message": "TWELVEDATA_API_KEY is not configured."}

    cache_key = f"{endpoint}:{sorted(params.items())}"
    cached = _get_cached(cache_key, ttl_seconds)
    if cached is not None:
        return cached

    full_params = {**params, "apikey": settings.twelvedata_api_key}
    response = requests.get(f"{TWELVEDATA_BASE_URL}/{endpoint}", params=full_params, timeout=15)
    data = response.json()
    if response.status_code == 200 and data.get("status") != "error":
        _set_cached(cache_key, data)
    return data


def fetch_time_series(ticker: str, outputsize: int = 10, interval: str = "1day") -> list[dict[str, Any]]:
    """Fetch chronological OHLCV bars from TwelveData (oldest first)."""
    data = _twelvedata_get(
        "time_series",
        {"symbol": ticker.upper(), "interval": interval, "outputsize": str(outputsize)},
        ttl_seconds=300,
    )
    if "values" not in data:
        raise ValueError(data.get("message", f"Could not fetch time series for {ticker}"))

    bars = []
    for item in reversed(data["values"]):
        bars.append(
            {
                "datetime": item["datetime"],
                "open": float(item.get("open", item["close"])),
                "high": float(item.get("high", item["close"])),
                "low": float(item.get("low", item["close"])),
                "close": float(item["close"]),
                "volume": int(float(item.get("volume", 0) or 0)),
            }
        )
    return bars


def fetch_quote_snapshot(ticker: str) -> dict[str, Any]:
    """Fetch current price, 10-day history, RSI(14), and SMA(50/200) for UI/API."""
    sym = ticker.upper()
    price_data = _twelvedata_get("price", {"symbol": sym}, ttl_seconds=60)
    if "price" not in price_data:
        raise ValueError(price_data.get("message", f"Could not fetch price for {sym}"))

    current_price = float(price_data["price"])
    bars = fetch_time_series(sym, outputsize=10)
    rsi_data = _twelvedata_get(
        "rsi", {"symbol": sym, "interval": "1day", "time_period": "14"}, ttl_seconds=300
    )
    sma50_data = _twelvedata_get(
        "sma", {"symbol": sym, "interval": "1day", "time_period": "50"}, ttl_seconds=300
    )
    sma200_data = _twelvedata_get(
        "sma", {"symbol": sym, "interval": "1day", "time_period": "200"}, ttl_seconds=300
    )

    rsi = float(rsi_data["values"][0]["rsi"]) if "values" in rsi_data else None
    sma_50 = float(sma50_data["values"][0]["sma"]) if "values" in sma50_data else None
    sma_200 = float(sma200_data["values"][0]["sma"]) if "values" in sma200_data else None

    prev_close = bars[-2]["close"] if len(bars) >= 2 else current_price
    day_change = round(current_price - prev_close, 2)
    day_change_pct = round((day_change / prev_close) * 100, 2) if prev_close else 0.0

    return {
        "ticker": sym,
        "current_price": current_price,
        "day_change": day_change,
        "day_change_pct": day_change_pct,
        "rsi_14": round(rsi, 2) if rsi is not None else None,
        "sma_50": round(sma_50, 2) if sma_50 is not None else None,
        "sma_200": round(sma_200, 2) if sma_200 is not None else None,
        "history": bars,
    }


@tool
def get_stock_price(ticker: str) -> str:
    """Get the current market price for a stock. Example: ticker='AAPL'"""
    data = _twelvedata_get("price", {"symbol": ticker.upper()}, ttl_seconds=60)
    if "price" not in data:
        return f"Could not fetch price for {ticker}: {data.get('message', 'Unknown error')}"
    return f"{ticker.upper()} current price: ${float(data['price']):.2f}"


@tool
def get_price_history(ticker: str) -> str:
    """Get the last 10 days of closing prices for a stock. Example: ticker='AAPL'"""
    try:
        bars = fetch_time_series(ticker.upper(), outputsize=10)
    except ValueError as exc:
        return f"Could not fetch price history for {ticker}: {exc}"
    prices = [f"  {b['datetime']}: ${b['close']:.2f}" for b in bars]
    return f"{ticker.upper()} closing prices (last 10 days):\n" + "\n".join(prices)


@tool
def calculate_rsi(ticker: str) -> str:
    """Calculate the current 14-day RSI for a stock to check if it is overbought or oversold. Example: ticker='AAPL'"""
    data = _twelvedata_get(
        "rsi",
        {"symbol": ticker.upper(), "interval": "1day", "time_period": "14"},
        ttl_seconds=300,
    )
    if "values" not in data:
        return f"Could not fetch RSI for {ticker}: {data.get('message', 'Unknown error')}"
    rsi = float(data["values"][0]["rsi"])
    if rsi > 70:
        signal = "Overbought — price may drop soon"
    elif rsi < 30:
        signal = "Oversold — price may rise soon"
    else:
        signal = "Normal"
    return f"{ticker.upper()} RSI(14): {rsi:.1f} → {signal}"


@tool
def get_sma(ticker: str) -> str:
    """Get the 50-day and 200-day Simple Moving Averages to check the long-term price trend. Example: ticker='AAPL'"""
    sym = ticker.upper()
    data_50 = _twelvedata_get("sma", {"symbol": sym, "interval": "1day", "time_period": "50"}, ttl_seconds=300)
    data_200 = _twelvedata_get("sma", {"symbol": sym, "interval": "1day", "time_period": "200"}, ttl_seconds=300)
    if "values" not in data_50 or "values" not in data_200:
        return f"Could not fetch SMA for {sym}: {data_50.get('message') or data_200.get('message', 'Unknown error')}"
    sma_50 = float(data_50["values"][0]["sma"])
    sma_200 = float(data_200["values"][0]["sma"])
    if sma_50 > sma_200:
        trend = "Golden Cross — long-term uptrend (Bullish)"
    else:
        trend = "Death Cross — long-term downtrend (Bearish)"
    return f"{sym} 50-day SMA: ${sma_50:.2f} | 200-day SMA: ${sma_200:.2f} | {trend}"
