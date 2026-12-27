"""SQLite persistence for single-user trades, agent analyses, snapshots, and backtests."""

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from backend.config import settings


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


class Database:
    """Lightweight SQLite store for single-user portfolio and analytics."""

    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or settings.db_path
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS trades (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id TEXT NOT NULL,
                    ticker TEXT NOT NULL,
                    side TEXT NOT NULL CHECK(side IN ('buy', 'sell')),
                    quantity REAL NOT NULL,
                    price REAL NOT NULL,
                    total_value REAL NOT NULL,
                    order_type TEXT NOT NULL DEFAULT 'market',
                    status TEXT NOT NULL DEFAULT 'filled',
                    source TEXT NOT NULL DEFAULT 'user',
                    decision_id INTEGER,
                    executed_at TEXT NOT NULL,
                    notes TEXT DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS analyses (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ticker TEXT,
                    query TEXT NOT NULL,
                    decision TEXT,
                    confidence TEXT,
                    current_price REAL,
                    rsi REAL,
                    sma_50 REAL,
                    sma_200 REAL,
                    news_sentiment TEXT,
                    headlines_json TEXT DEFAULT '[]',
                    rationale TEXT DEFAULT '',
                    raw_response TEXT NOT NULL,
                    langsmith_run_id TEXT,
                    langsmith_url TEXT,
                    latency_ms INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS portfolio_snapshots (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    equity REAL NOT NULL,
                    cash REAL NOT NULL,
                    buying_power REAL NOT NULL,
                    invested_value REAL NOT NULL,
                    unrealized_pl REAL NOT NULL,
                    realized_pl REAL NOT NULL,
                    recorded_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS backtest_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ticker TEXT NOT NULL,
                    benchmark_ticker TEXT NOT NULL,
                    days INTEGER NOT NULL,
                    initial_capital REAL NOT NULL,
                    agent_return_pct REAL NOT NULL,
                    benchmark_return_pct REAL NOT NULL,
                    alpha_pct REAL NOT NULL,
                    sharpe_ratio REAL NOT NULL,
                    max_drawdown_pct REAL NOT NULL,
                    win_rate_pct REAL NOT NULL,
                    result_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def record_trade(
        self,
        *,
        order_id: str,
        ticker: str,
        side: str,
        quantity: float,
        price: float,
        order_type: str = "market",
        status: str = "filled",
        source: str = "user",
        decision_id: Optional[int] = None,
        executed_at: Optional[str] = None,
        notes: str = "",
    ) -> int:
        ts = executed_at or utc_now_iso()
        total_value = round(float(quantity) * float(price), 4)
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO trades (
                    order_id, ticker, side, quantity, price, total_value,
                    order_type, status, source, decision_id, executed_at, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order_id,
                    ticker.upper(),
                    side.lower(),
                    float(quantity),
                    float(price),
                    total_value,
                    order_type,
                    status,
                    source,
                    decision_id,
                    ts,
                    notes,
                ),
            )
            return int(cur.lastrowid)

    def list_trades(self, ticker: Optional[str] = None, limit: int = 200) -> list[dict[str, Any]]:
        with self.connect() as conn:
            if ticker:
                rows = conn.execute(
                    "SELECT * FROM trades WHERE ticker = ? ORDER BY executed_at DESC, id DESC LIMIT ?",
                    (ticker.upper(), limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM trades ORDER BY executed_at DESC, id DESC LIMIT ?",
                    (limit,),
                ).fetchall()
            return [dict(r) for r in rows]

    def list_trades_chronological(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM trades ORDER BY executed_at ASC, id ASC"
            ).fetchall()
            return [dict(r) for r in rows]

    def record_analysis(self, data: dict[str, Any]) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO analyses (
                    ticker, query, decision, confidence, current_price,
                    rsi, sma_50, sma_200, news_sentiment, headlines_json,
                    rationale, raw_response, langsmith_run_id, langsmith_url,
                    latency_ms, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data.get("ticker"),
                    data["query"],
                    data.get("decision"),
                    data.get("confidence"),
                    data.get("current_price"),
                    data.get("rsi"),
                    data.get("sma_50"),
                    data.get("sma_200"),
                    data.get("news_sentiment"),
                    json.dumps(data.get("headlines", [])),
                    data.get("rationale", ""),
                    data["raw_response"],
                    data.get("langsmith_run_id"),
                    data.get("langsmith_url"),
                    data.get("latency_ms", 0),
                    data.get("created_at") or utc_now_iso(),
                ),
            )
            return int(cur.lastrowid)

    def list_analyses(self, limit: int = 50) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM analyses ORDER BY created_at DESC, id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            results = []
            for r in rows:
                item = dict(r)
                item["headlines"] = json.loads(item.pop("headlines_json", "[]") or "[]")
                results.append(item)
            return results

    def record_snapshot(
        self,
        *,
        equity: float,
        cash: float,
        buying_power: float,
        invested_value: float,
        unrealized_pl: float,
        realized_pl: float,
        recorded_at: Optional[str] = None,
    ) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO portfolio_snapshots (
                    equity, cash, buying_power, invested_value,
                    unrealized_pl, realized_pl, recorded_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    equity,
                    cash,
                    buying_power,
                    invested_value,
                    unrealized_pl,
                    realized_pl,
                    recorded_at or utc_now_iso(),
                ),
            )
            return int(cur.lastrowid)

    def list_snapshots(self, limit: int = 500) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM portfolio_snapshots ORDER BY recorded_at ASC, id ASC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def record_backtest(self, summary: dict[str, Any]) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO backtest_runs (
                    ticker, benchmark_ticker, days, initial_capital,
                    agent_return_pct, benchmark_return_pct, alpha_pct,
                    sharpe_ratio, max_drawdown_pct, win_rate_pct,
                    result_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    summary["ticker"],
                    summary["benchmark_ticker"],
                    summary["days"],
                    summary["initial_capital"],
                    summary["agent_strategy"]["total_return_pct"],
                    summary["benchmark_strategy"]["total_return_pct"],
                    summary["comparison"]["alpha_pct"],
                    summary["agent_strategy"]["sharpe_ratio"],
                    summary["agent_strategy"]["max_drawdown_pct"],
                    summary["agent_strategy"]["win_rate_pct"],
                    json.dumps(summary),
                    utc_now_iso(),
                ),
            )
            return int(cur.lastrowid)

    def list_backtests(self, limit: int = 20) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT id, ticker, benchmark_ticker, days, initial_capital, agent_return_pct, benchmark_return_pct, alpha_pct, sharpe_ratio, max_drawdown_pct, win_rate_pct, created_at FROM backtest_runs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]


db = Database()
