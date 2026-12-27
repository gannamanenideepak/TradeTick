# TradeTick — AI Trading Analyst & Paper Portfolio

## Live Demo

![TradeTick Demo](assets/demo.gif)

**TradeTick** is a single-user AI stock trading analyst and paper-trading platform built with **FastAPI**, **LangChain**, **Gemini 3.5 Flash Lite**, **LangSmith**, and **React / TypeScript / WebGL2 / GSAP**.

Instead of relying on an LLM’s static training weights, the agent queries live market data (**TwelveData**), 7-day company news (**Finnhub**), and your live paper account (**Alpaca**) at runtime, explains every `BUY / SELL / HOLD` decision with explicit RSI & SMA cutoffs, and lets **you** execute paper trades with full FIFO P&L analytics and strategy backtesting.

---

## Key Features
- **WebGL2 $100 Cylinder Landing Page + 4-Button Dock** with GSAP GPU-composited transitions.
- **3D Cursor-Tracking Retro TV Voice Assistant** (`AI Trading Analyst`) with blinking CRT eyes, thinking scan, Web Speech voice output, and explicit **RSI(14)**, **50/200 SMA**, and **News** cutoffs.
- **Groww-Style Paper Portfolio & Trade Ledger**: Live Alpaca equity, cash, buying power, queued after-hours orders, equity curve, allocation donut, FIFO realized P&L, win rate, profit factor, and holding duration.
- **Strategy Backtester (`backtest.py`)**: Proves the Agent Strategy against an RSI-only baseline and Buy & Hold (`SPY`) with Alpha, Sharpe Ratio, Max Drawdown, and cumulative return curves.
- **LangSmith Observability & Automated Eval (`evaluate.py`)**: Full step-by-step tracing (`@tool` + `@traceable`), achieving **100% structured output compliance**, **100% tool completeness**, and **100% numerical grounding** against live TwelveData feeds.

---

## Quick Start

### 1. Configure Environment Variables
```bash
cp .env.example .env
```
Fill in `GOOGLE_API_KEY`, `TWELVEDATA_API_KEY`, `FINNHUB_API_KEY`, `ALPACA_API_KEY`, `ALPACA_SECRET_KEY`, and `LANGSMITH_API_KEY`.

### 2. Start Backend (`:8000`)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.api:app --reload --port 8000
```

### 3. Start Frontend (`:5173`)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Deploy (Render / Docker)

The included [Dockerfile](Dockerfile) builds the React frontend and serves both `/api/*` and the UI from FastAPI on a single port:

1. Push to GitHub (already configured).
2. In **Render** → **New +** → **Blueprint** (or **Web Service**), connect `gannamanenideepak/TradeTick`.
3. Render automatically reads [render.yaml](render.yaml) and prompts for your 6 API keys (`GOOGLE_API_KEY`, `TWELVEDATA_API_KEY`, `FINNHUB_API_KEY`, `ALPACA_API_KEY`, `ALPACA_SECRET_KEY`, `LANGSMITH_API_KEY`).
4. Click **Deploy** — health check runs at `/api/health`.
