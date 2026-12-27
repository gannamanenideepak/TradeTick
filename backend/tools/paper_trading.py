"""Alpaca Paper Trading tools and direct single-user order execution."""

import uuid
from typing import Any, Optional
import requests
from langchain.tools import tool
from langsmith import traceable

from backend.config import settings
from backend.database import db
from backend.tools.market_data import _twelvedata_get


def _alpaca_headers() -> dict[str, str]:
    return {
        "APCA-API-KEY-ID": settings.alpaca_api_key,
        "APCA-API-SECRET-KEY": settings.alpaca_secret_key,
        "Content-Type": "application/json",
    }


def _alpaca_configured() -> bool:
    return bool(settings.alpaca_api_key and settings.alpaca_secret_key)


@traceable(name="alpaca_get_account", run_type="tool")
def fetch_alpaca_account() -> dict[str, Any]:
    """Fetch Alpaca paper account summary, or raise if not configured."""
    if not _alpaca_configured():
        raise ValueError("ALPACA_API_KEY and ALPACA_SECRET_KEY are not configured.")
    resp = requests.get(
        f"{settings.alpaca_base_url}/v2/account",
        headers=_alpaca_headers(),
        timeout=15,
    )
    data = resp.json()
    if resp.status_code >= 400:
        raise ValueError(data.get("message", "Failed to fetch Alpaca account."))
    return data


@traceable(name="alpaca_get_positions", run_type="tool")
def fetch_alpaca_positions() -> list[dict[str, Any]]:
    """Fetch open Alpaca paper trading positions."""
    if not _alpaca_configured():
        raise ValueError("ALPACA_API_KEY and ALPACA_SECRET_KEY are not configured.")
    resp = requests.get(
        f"{settings.alpaca_base_url}/v2/positions",
        headers=_alpaca_headers(),
        timeout=15,
    )
    data = resp.json()
    if resp.status_code >= 400:
        raise ValueError(data.get("message", "Failed to fetch Alpaca positions."))
    return data if isinstance(data, list) else []


def fetch_alpaca_open_orders() -> list[dict[str, Any]]:
    """Fetch open/accepted Alpaca paper trading orders (e.g. queued after hours)."""
    if not _alpaca_configured():
        return []
    resp = requests.get(
        f"{settings.alpaca_base_url}/v2/orders?status=open&limit=50",
        headers=_alpaca_headers(),
        timeout=15,
    )
    if resp.status_code >= 400:
        return []
    data = resp.json()
    return data if isinstance(data, list) else []


def _resolve_fill_price(ticker: str, fallback_price: Optional[float] = None) -> float:
    """Resolve current market price for local trade ledger logging."""
    if fallback_price and fallback_price > 0:
        return float(fallback_price)
    quote = _twelvedata_get("price", {"symbol": ticker.upper()}, ttl_seconds=30)
    if "price" in quote:
        return float(quote["price"])
    return 0.0


@traceable(name="execute_paper_order", run_type="tool")
def execute_user_order(
    *,
    ticker: str,
    side: str,
    quantity: float,
    source: str = "user",
    decision_id: Optional[int] = None,
    notes: str = "",
) -> dict[str, Any]:
    """Execute a paper market order on Alpaca and record it in the local SQLite ledger."""
    sym = ticker.upper().strip()
    clean_side = side.lower().strip()
    if clean_side not in ("buy", "sell"):
        raise ValueError("side must be 'buy' or 'sell'")
    if quantity <= 0:
        raise ValueError("quantity must be greater than 0")

    if not _alpaca_configured():
        raise ValueError("Alpaca API keys are not configured. Add ALPACA_API_KEY and ALPACA_SECRET_KEY to .env.")

    resp = requests.post(
        f"{settings.alpaca_base_url}/v2/orders",
        json={
            "symbol": sym,
            "qty": str(quantity),
            "side": clean_side,
            "type": "market",
            "time_in_force": "day",
        },
        headers=_alpaca_headers(),
        timeout=15,
    )
    data = resp.json()
    if resp.status_code >= 400 or "id" not in data:
        raise ValueError(data.get("message", "Alpaca order failed"))

    filled_price = float(data.get("filled_avg_price") or 0)
    if filled_price <= 0:
        filled_price = _resolve_fill_price(sym)

    trade_id = db.record_trade(
        order_id=str(data.get("id") or uuid.uuid4()),
        ticker=sym,
        side=clean_side,
        quantity=float(quantity),
        price=filled_price,
        order_type=data.get("type", "market"),
        status=data.get("status", "accepted"),
        source=source,
        decision_id=decision_id,
        notes=notes,
    )
    return {
        "trade_id": trade_id,
        "order_id": data["id"],
        "ticker": sym,
        "side": clean_side,
        "quantity": float(quantity),
        "estimated_price": filled_price,
        "status": data.get("status", "accepted"),
        "source": source,
    }


@tool
def place_order(ticker: str, side: str, quantity: int) -> str:
    """Place a paper trade market order on Alpaca ONLY when the user explicitly asks to execute a trade. side must be 'buy' or 'sell'."""
    try:
        res = execute_user_order(ticker=ticker, side=side, quantity=quantity, source="agent")
        return (
            f"Paper trade placed: {res['side'].upper()} {res['quantity']} share(s) of {res['ticker']} "
            f"@ ~${res['estimated_price']:.2f} | Order ID: {res['order_id']}"
        )
    except Exception as exc:
        return f"Order failed: {exc}"


@tool
def get_stocks_owned() -> str:
    """Check what stocks the user currently owns and their profit or loss."""
    try:
        positions = fetch_alpaca_positions()
    except Exception as exc:
        return f"Could not fetch positions: {exc}"

    if not positions:
        return "You do not own any stocks yet."
    lines = ["Stocks you own:"]
    for p in positions:
        lines.append(
            f"  {p['symbol']}: {p['qty']} share(s) | "
            f"Avg Entry: ${float(p['avg_entry_price']):.2f} | "
            f"Current: ${float(p['current_price']):.2f} | "
            f"Unrealized P/L: ${float(p['unrealized_pl']):.2f}"
        )
    return "\n".join(lines)


@tool
def get_balance() -> str:
    """Check how much virtual money is available in the user's paper trading account."""
    try:
        data = fetch_alpaca_account()
    except Exception as exc:
        return f"Could not fetch balance: {exc}"

    return (
        f"Total account value: ${float(data['equity']):,.2f} | "
        f"Cash: ${float(data['cash']):,.2f} | "
        f"Buying power: ${float(data['buying_power']):,.2f}"
    )
