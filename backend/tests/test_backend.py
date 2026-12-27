"""Unit and integration tests for database, analytics, backtest, and FastAPI routes."""

from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from backend.api import app
from backend.backtest import compute_rsi, compute_sma, run_backtest
from backend.database import Database
from backend.portfolio import compute_trade_analytics
from backend.tools.news_data import classify_news_headline


def _make_synthetic_bars(n: int = 320, start_price: float = 100.0) -> list[dict]:
    """Generate a deterministic trending-with-pullbacks price series."""
    bars = []
    base = datetime(2025, 1, 1, tzinfo=timezone.utc)
    price = start_price
    for i in range(n):
        # Gentle uptrend with periodic waves so RSI & SMA signals trigger
        wave = 2.5 if (i % 20) < 12 else -1.8
        price = max(20.0, price + 0.25 + wave * 0.4)
        bars.append(
            {
                "datetime": (base + timedelta(days=i)).strftime("%Y-%m-%d"),
                "open": round(price - 0.5, 2),
                "high": round(price + 1.0, 2),
                "low": round(price - 1.0, 2),
                "close": round(price, 2),
                "volume": 1_000_000,
            }
        )
    return bars


def test_database_and_fifo_analytics(tmp_path):
    test_db = Database(str(tmp_path / "test.db"))
    t1 = "2026-01-01T10:00:00+00:00"
    t2 = "2026-01-02T14:00:00+00:00"
    t3 = "2026-01-03T10:00:00+00:00"
    t4 = "2026-01-04T10:00:00+00:00"

    test_db.record_trade(
        order_id="ord-1", ticker="AAPL", side="buy", quantity=2, price=150.0, executed_at=t1
    )
    test_db.record_trade(
        order_id="ord-2", ticker="AAPL", side="sell", quantity=2, price=180.0, executed_at=t2
    )
    test_db.record_trade(
        order_id="ord-3", ticker="NVDA", side="buy", quantity=1, price=140.0, executed_at=t3
    )
    test_db.record_trade(
        order_id="ord-4", ticker="NVDA", side="sell", quantity=1, price=130.0, executed_at=t4
    )

    trades = test_db.list_trades_chronological()
    analytics = compute_trade_analytics(trades)

    assert analytics["total_trades"] == 4
    assert analytics["closed_trades_count"] == 2
    assert analytics["winning_trades"] == 1
    assert analytics["losing_trades"] == 1
    assert analytics["win_rate_pct"] == 50.0
    assert analytics["total_realized_pl"] == 50.0  # +60 AAPL - 10 NVDA
    assert analytics["profit_factor"] == 6.0
    assert analytics["avg_holding_hours"] == 26.0  # (28h + 24h) / 2


def test_rsi_and_sma_indicators():
    closes = [float(i) for i in range(1, 61)]
    sma_5 = compute_sma(closes, 5)
    assert sma_5[3] is None
    assert sma_5[4] == 3.0
    assert sma_5[-1] == 58.0

    rsi = compute_rsi(closes, 14)
    assert rsi[13] is None
    assert rsi[14] == 100.0


def test_backtest_engine_offline():
    bars = _make_synthetic_bars(320)
    result = run_backtest(
        "AAPL",
        days=100,
        initial_capital=100000.0,
        bars_override=bars,
        persist=False,
    )
    assert result["ticker"] == "AAPL"
    assert result["benchmark_ticker"] == "AAPL"
    assert result["days"] == 100
    assert len(result["equity_curve"]) == 100
    assert "sharpe_ratio" in result["agent_strategy"]
    assert "max_drawdown_pct" in result["agent_strategy"]
    assert "alpha_pct" in result["comparison"]


def test_news_sentiment_classifier():
    assert classify_news_headline("Apple reports record profit and dividend surge") == "positive"
    assert classify_news_headline("Company faces antitrust lawsuit and earnings miss") == "negative"
    assert classify_news_headline("Company announces annual shareholder meeting date") == "neutral"


def test_fastapi_health_and_history():
    client = TestClient(app)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["single_user"] is True
    assert "google_gemini" in data["keys"]

    hist = client.get("/api/agent/history")
    assert hist.status_code == 200
    assert "analyses" in hist.json()
