"""FastAPI application for the single-user Trader Agent platform."""

from pathlib import Path
from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.agent import ask_trading_agent
from backend.backtest import run_backtest
from backend.evaluate import run_agent_evaluation
from backend.config import LANGSMITH_ENABLED, get_api_key_status, settings
from backend.database import db
from backend.portfolio import compute_trade_analytics, get_portfolio_overview
from backend.tools.market_data import fetch_quote_snapshot
from backend.tools.news_data import fetch_company_news_raw
from backend.tools.paper_trading import execute_user_order

app = FastAPI(
    title="Personal Trader Agent API",
    description="Single-user AI trading analyst, Groww-style paper portfolio, LangSmith tracing, and strategy backtester.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AgentAskRequest(BaseModel):
    query: str = Field(..., min_length=2, description="User question for the trading agent")
    ticker: Optional[str] = Field(None, description="Optional explicit ticker symbol, e.g. AAPL")


class OrderRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=16)
    side: str = Field(..., pattern="^(buy|sell|BUY|SELL)$")
    quantity: float = Field(..., gt=0)
    decision_id: Optional[int] = None
    notes: str = ""


class BacktestRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=16)
    benchmark_ticker: Optional[str] = Field(None, max_length=16)
    days: int = Field(120, ge=30, le=500)
    initial_capital: float = Field(100000.0, gt=0)


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "single_user": True,
        "langsmith": {
            "enabled": LANGSMITH_ENABLED,
            "project": settings.langsmith_project,
        },
        "keys": get_api_key_status(),
    }


@app.post("/api/agent/ask")
def agent_ask(payload: AgentAskRequest) -> dict:
    try:
        return ask_trading_agent(query=payload.query, ticker=payload.ticker)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent execution failed: {exc}") from exc


@app.get("/api/agent/history")
def agent_history(limit: int = 30) -> dict:
    return {"analyses": db.list_analyses(limit=limit)}


@app.get("/api/portfolio")
def portfolio_overview() -> dict:
    return get_portfolio_overview()


@app.get("/api/portfolio/performance")
def portfolio_performance() -> dict:
    trades = db.list_trades_chronological()
    return {
        "trade_analytics": compute_trade_analytics(trades),
        "equity_curve": db.list_snapshots(limit=500),
    }


@app.get("/api/trades")
def list_trades(ticker: Optional[str] = None, limit: int = 200) -> dict:
    return {"trades": db.list_trades(ticker=ticker, limit=limit)}


@app.post("/api/trades/order")
def place_user_order(payload: OrderRequest) -> dict:
    try:
        return execute_user_order(
            ticker=payload.ticker,
            side=payload.side,
            quantity=payload.quantity,
            source="user",
            decision_id=payload.decision_id,
            notes=payload.notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Order execution failed: {exc}") from exc


@app.post("/api/backtest")
def backtest_strategy(payload: BacktestRequest) -> dict:
    try:
        return run_backtest(
            ticker=payload.ticker,
            days=payload.days,
            initial_capital=payload.initial_capital,
            benchmark_ticker=payload.benchmark_ticker,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Backtest failed: {exc}") from exc


@app.get("/api/backtest/history")
def backtest_history(limit: int = 20) -> dict:
    return {"runs": db.list_backtests(limit=limit)}


@app.post("/api/evaluate")
def evaluate_agent() -> dict:
    try:
        return run_agent_evaluation()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Evaluation failed: {exc}") from exc


@app.get("/api/market/quote/{ticker}")
def market_quote(ticker: str) -> dict:
    try:
        quote = fetch_quote_snapshot(ticker)
        try:
            news = fetch_company_news_raw(ticker, days=7, limit=5)
        except Exception:
            news = []
        return {**quote, "news": news}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Market quote failed: {exc}") from exc


# Serve built React frontend in production (when frontend/dist exists)
_FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _FRONTEND_DIST.is_dir():
    _ASSETS_DIR = _FRONTEND_DIST / "assets"
    if _ASSETS_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = _FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_FRONTEND_DIST / "index.html"))
