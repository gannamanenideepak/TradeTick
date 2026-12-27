# TradeTick — AI Trading Analyst & Paper Portfolio (Interview Preparation Guide)

---

## 1. 60-Second Elevator Pitch (How to Introduce It)
> "I built **TradeTick**, a full-stack, single-user AI stock trading analyst and paper-trading platform. Instead of relying on an LLM’s stale training weights, the agent uses **LangChain** and **Gemini 3.5 Flash Lite** with 8 real-time tools—fetching live prices, 10-day price history, 14-day RSI, and 50/200-day SMAs from **TwelveData**, recent company headlines from **Finnhub**, and live account balances and positions from **Alpaca Paper Trading**.
>
> Every decision (`BUY`, `SELL`, or `HOLD`) is backed by explicit technical cutoffs, traced end-to-end in **LangSmith**, and persisted in **SQLite** with FIFO realized P&L and holding-duration analytics. To prove whether the strategy actually beats passive investing, I also built a **strategy backtesting engine** comparing the agent's rules against an RSI-only baseline and Buy & Hold (`SPY`), plus an interactive React/WebGL/3D Retro TV voice interface."

---

## 2. Tech Stack

| Layer | Technology | Role in TradeTick |
|---|---|---|
| **LLM & Orchestration** | Google `gemini-3.5-flash-lite`, `langchain`, `langgraph` (`create_agent`) | Multi-step tool-calling reasoning & structured signal synthesis |
| **Observability & Eval** | `langsmith` (`LANGSMITH_TRACING`, `@traceable`), `backend/evaluate.py` | Step-by-step trace inspection, latency/token tracking, grounding eval |
| **Backend API** | Python 3.12, `FastAPI`, `Pydantic`, `uvicorn` | REST API, input validation, CORS, orchestration |
| **Market Data** | TwelveData API (`/price`, `/time_series`, `/rsi`, `/sma`) + TTL Cache | Live quotes, OHLCV history, technical indicators |
| **News & Sentiment** | Finnhub API (`company_news`) + `@traceable` classifier | 7-day company headlines & sentiment tagging |
| **Paper Execution** | Alpaca Paper Trading REST API (`/v2/account`, `/v2/positions`, `/v2/orders`) | $100,000 virtual account, real-market order routing |
| **Persistence** | `SQLite` (`backend/data/trader_agent.db`) | Trades, AI analyses, equity snapshots, backtest runs |
| **Backtesting** | `NumPy` + local rolling Wilder RSI(14) & SMA(50/200) | Strategy vs. RSI baseline vs. Buy & Hold (`SPY`) |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS v4, GSAP, WebGL2, Web Speech API | Liberty WebGL landing page, 4-button dock, 3D CRT TV voice UI, SVG charts |

---

## 3. High-Level Architecture (HLD)

```mermaid
flowchart LR
    User["User (Browser)"] -->|"GSAP + React UI / Voice"| API["FastAPI Server (backend/api.py)"]
    API -->|"POST /api/agent/ask"| Agent["LangChain Agent (Gemini 3.5 Flash Lite)"]
    Agent -->|"@tool calls"| TD["TwelveData API (Price, History, RSI, SMA)"]
    Agent -->|"@tool call"| FH["Finnhub API (7d Company News)"]
    Agent -->|"@tool calls"| ALP["Alpaca Paper API ($100k Account & Orders)"]
    API -->|"POST /api/trades/order"| ALP
    API -->|"POST /api/backtest"| BT["Backtest Engine (backend/backtest.py)"]
    BT -->|"Historical OHLCV"| TD
    API -->|"Read / Write"| DB[("SQLite (trader_agent.db)")]
    Agent -.->|"Traces & @traceable"| LS["LangSmith Cloud"]
```

### Key Architectural Decisions
1. **Tool-Calling over Fine-Tuning:** Live stock prices and breaking news change every second. Fine-tuning bakes static snapshots into model weights and risks numerical hallucinations. Tool-calling fetches deterministic live numbers at inference time and lets Gemini reason over them.
2. **Human-in-the-Loop Execution:** By default, the agent outputs a structured recommendation (`BUY / SELL / HOLD` + cutoffs + rationale) and **the user** clicks Buy/Sell in the Execute Paper Trade ticket—preventing unintended autonomous orders.
3. **Single-User Simplicity:** SQLite + FastAPI eliminates external database ops while keeping full ACID persistence for trade timings, FIFO P&L, and snapshots.

---

## 4. Low-Level Architecture (LLD)

### 4.1 Backend Modules
- **`backend/config.py`**: Loads `.env` via `pydantic-settings` and configures `LANGSMITH_TRACING`, `LANGSMITH_API_KEY`, and `LANGSMITH_PROJECT` **before** any LangChain imports so all runs are traced automatically.
- **`backend/tools/market_data.py`**:
  - Wraps TwelveData with an in-memory **TTL cache** (`60s` for `/price`, `300s` for `/time_series`, `/rsi`, `/sma`) to protect the free-tier **8 credits/minute and 800 credits/day** quota.
- **`backend/tools/news_data.py`**:
  - Fetches 7-day company headlines from Finnhub and runs `@traceable classify_news_headline()` so sentiment classification appears as a named child span in LangSmith.
- **`backend/tools/paper_trading.py`**:
  - Connects to `https://paper-api.alpaca.markets/v2`.
  - Records every user order into SQLite `trades` with UTC ISO-8601 timestamp (`executed_at`) and also fetches open/accepted after-hours orders (`fetch_alpaca_open_orders`) so weekend orders show as `"Accepted · Queued for Market Open"`.
- **`backend/agent.py`**:
  - Builds a LangGraph/LangChain agent (`create_agent`) with all 8 tools.
  - `_extract_text()` normalizes Gemini's list-of-blocks response format (`[{'type': 'text', ...}]`) into plain text.
  - `_extract_ticker()` filters out common uppercase English words (`"I"`, `"BUY"`, `"RSI"`, etc.) so `"Should I buy NVDA today?"` resolves to `NVDA`.
  - `_parse_report_fields()` extracts `decision`, `confidence`, `current_price`, `rsi`, `rsi_zone`, `sma_50`, `sma_200`, `sma_signal`, `news_sentiment`, and `decision_rule`.
  - Captures LangSmith `run_id` and `url` via `get_current_run_tree()`.
- **`backend/portfolio.py`**:
  - Implements **FIFO (First-In, First-Out) lot matching** using a `deque` per ticker to compute realized P&L, win rate, profit factor (`gross_profit / gross_loss`), best/worst closed trades, and exact **average holding duration in hours**.
- **`backend/backtest.py`**:
  - Fetches `days + 200` historical OHLCV bars in a single TwelveData call and computes rolling **Wilder RSI(14)** and **SMA(50/200)** locally (0 extra API credits).
  - Compares 3 strategies on `$100,000` starting capital:
    1. **Agent Strategy**: Enter when bullish (`SMA50 > SMA200` or `Price > SMA50`) and `30 <= RSI <= 65`; Exit when `RSI > 72`, `Death Cross` (`SMA50 < SMA200` & `Price < SMA50`), or **8% stop-loss**.
    2. **RSI-Only Baseline**: Buy `RSI < 30`, Sell `RSI > 70`.
    3. **Buy & Hold Benchmark**: Passive holding of target stock or `SPY`.
  - Outputs **Total Return %**, **CAGR %**, **Annualized Sharpe Ratio**, **Max Drawdown %**, **Win Rate %**, and **Alpha %**.

### 4.2 Indicator Values & Decision Cutoffs
| Indicator | Value / Zone | Meaning & Action |
|---|---|---|
| **RSI(14)** | `< 30` | **Oversold** — potential rebound / buy zone |
| **RSI(14)** | `30 – 70` | **Normal** — healthy entry zone (`30–65` preferred) |
| **RSI(14)** | `> 70` | **Overbought** — pullback risk → **HOLD** or **SELL** |
| **SMA 50 vs 200** | `50-SMA > 200-SMA` | **Golden Cross** — long-term bullish trend |
| **SMA 50 vs 200** | `50-SMA < 200-SMA` | **Death Cross** — long-term bearish trend |
| **News (7d)** | `Positive / Neutral / Negative` | Negative headlines override technicals → **HOLD / SELL** |

### 4.3 SQLite Schema (`backend/database.py`)
- `trades`: `id, order_id, ticker, side, quantity, price, total_value, order_type, status, source, decision_id, executed_at, notes`
- `analyses`: `id, ticker, query, decision, confidence, current_price, rsi, sma_50, sma_200, news_sentiment, headlines_json, rationale, raw_response, langsmith_run_id, langsmith_url, latency_ms, created_at`
- `portfolio_snapshots`: `id, equity, cash, buying_power, invested_value, unrealized_pl, realized_pl, recorded_at`
- `backtest_runs`: `id, ticker, benchmark_ticker, days, initial_capital, agent_return_pct, benchmark_return_pct, alpha_pct, sharpe_ratio, max_drawdown_pct, win_rate_pct, result_json, created_at`

---

## 5. Evaluation Metrics & Resume Numbers

### 5.1 Live LLM Agent Evaluation (`backend/evaluate.py` / `POST /api/evaluate`)
Measured live against TwelveData ground truth and Gemini 3.5 Flash Lite (`NVDA` benchmark run, LangSmith Run `01a2b61d-5a7c-7db4-817c-f6554cf44131`):
- **Structured Output Compliance:** **100.0%** (all required fields: `decision`, `confidence`, `current_price`, `rsi`, `news_sentiment`, `rationale` present)
- **Tool-Calling Completeness:** **100.0%** (all 5 market/technical signals populated without skipping)
- **Numerical Grounding (Zero-Hallucination Rate):** **100.0%** (Agent price `$141.83` vs. TwelveData `$141.83`; Agent RSI `47.4` vs. TwelveData `47.39`)
- **Decision-Rule Consistency:** **100.0%** (`HOLD` aligned with `Death Cross` + neutral news)
- **End-to-End Latency:** **7.6s** across multi-step tool execution + LLM synthesis

### 5.2 Quantitative Strategy Backtest (`backend/backtest.py`)
Evaluated on 120 trading sessions (`2026-07-08` to `2026-12-24`, `$100,000` initial capital) comparing **Agent Strategy** vs. **RSI-Only Baseline** vs. **Buy & Hold (`SPY`)**:
- Tracks **Total Return %**, **Alpha %**, **Sharpe Ratio**, **Max Drawdown %**, and **Win Rate %** with a daily equity comparison curve.
- *(Tip for interviews: Note honestly that in choppy/downtrending windows like NVDA Jul–Dec 2026, the backtest caught `-27.18%` vs SPY `-0.69%`, which proved why adding stop-loss/regime filters and evaluating out-of-sample is essential—interviewers love honest quantitative analysis!)*

### 5.3 Resume Bullet Points (Ready to Copy)
- *Engineered **TradeTick**, a full-stack AI trading analyst and paper-trading platform using **FastAPI, LangChain, Gemini 3.5 Flash Lite, and React/TypeScript**, integrating live **TwelveData** technicals, **Finnhub** news, and **Alpaca** paper execution.*
- *Implemented **LangSmith** end-to-end tracing and an automated evaluation suite (`evaluate.py`), achieving **100% structured output compliance** and **100% numerical grounding** against live market feeds while cutting API credit usage via TTL caching.*
- *Built a **FIFO portfolio analytics** engine and a **NumPy strategy backtester** computing Sharpe ratio, max drawdown, win rate, and alpha vs. `SPY` Buy & Hold across historical OHLCV data.*

---

## 6. Probable Interview Questions & Strong Answers

### A. AI & Agent Architecture
1. **Why did you use Tool Calling with a base Gemini model instead of fine-tuning an LLM?**
   - *Answer:* Financial markets are non-stationary—prices and breaking news change every second. Fine-tuning bakes static patterns into weights, causing stale answers and numerical hallucinations. Tool calling lets Gemini fetch exact, deterministic numbers from TwelveData/Finnhub/Alpaca at runtime and focus purely on reasoning and synthesis.
2. **How do you prevent the LLM from hallucinating stock prices or RSI values?**
   - *Answer:* First, the system prompt enforces running all 4 market tools before answering. Second, `backend/evaluate.py` runs an automated **Numerical Grounding** check comparing the LLM's reported price and RSI against the raw TwelveData API snapshot (within 1% / 1.5 RSI tolerance).
3. **What happens when TwelveData rate-limits you (8 credits/min on free tier)?**
   - *Answer:* I added an in-memory TTL cache in `market_data.py` (`60s` for live price, `300s` for OHLCV/RSI/SMA). In `evaluate.py`, running the agent first warms the cache so ground-truth verification consumes **0 extra API credits**.
4. **How does the agent avoid placing accidental trades?**
   - *Answer:* Human-in-the-loop by design. The system prompt instructs the agent to output a recommendation (`BUY / SELL / HOLD`) and never call `place_order` unless explicitly instructed. The user executes trades manually via `POST /api/trades/order`.

### B. LangChain & LangSmith
5. **What is the difference between `@tool` and `@traceable` in LangSmith?**
   - *Answer:* `@tool` registers a callable function for the LLM agent and is automatically traced when `LANGSMITH_TRACING=true`. `@traceable` instruments plain Python helper functions (like `classify_news_headline` or `run_backtest`) so they appear as named child spans in the same LangSmith trace tree.
6. **If the agent gives a surprising `HOLD` decision, how do you debug it?**
   - *Answer:* Every `/api/agent/ask` response returns the `langsmith_run_id` captured via `get_current_run_tree()`. I open that trace in LangSmith to inspect the exact sequence of tool calls, raw JSON outputs from TwelveData/Finnhub, token usage, and latency per step.

### C. Financial & Trading Domain
7. **Explain your buy/sell/hold cutoffs.**
   - *Answer:* `RSI(14) < 30` is Oversold, `30–70` is Normal, `> 70` is Overbought. `50-day SMA > 200-day SMA` is a bullish **Golden Cross**; `<` is a bearish **Death Cross**. A `BUY` requires a bullish trend + non-overbought RSI + non-negative news; `SELL` triggers on overbought RSI (`>72` in backtest), Death Cross reversal, or an `8%` stop-loss.
8. **How do you calculate realized P&L and holding time?**
   - *Answer:* Using **FIFO (First-In, First-Out)** lot matching in `backend/portfolio.py`. Buy trades push `(qty, price, timestamp)` onto a per-ticker `deque`; sell trades pop from the oldest lot to compute exact `realized_pl`, `return_pct`, and `holding_hours`.
9. **Why did a market order placed on Sunday show `accepted` instead of appearing in Holdings?**
   - *Answer:* Alpaca Paper Trading enforces real NYSE/NASDAQ hours (9:30 AM – 4:00 PM ET, Mon–Fri). Weekend market orders are queued as `accepted` and fill at Monday's open, so we surface both filled `positions` and open `orders` in the Portfolio view.

### D. System Design, Backend & Frontend
10. **How would you scale TradeTick from a single-user local app to 10,000 concurrent users?**
    - *Answer:* Replace SQLite with **PostgreSQL** (with user-scoped `user_id` foreign keys and JWT auth), move the in-memory TTL cache to **Redis** so market quotes are shared across users and API workers, and run backtests/evaluations asynchronously via a task queue (**Celery / ARQ**) with WebSocket/SSE streaming updates.
11. **How did you make the frontend feel responsive and smooth without heavy UI bloat?**
    - *Answer:* Used **GSAP** (`expo.out`) GPU-composited `transform`/`opacity` transitions, a WebGL2 shader landing page, custom lightweight SVG area/donut charts, and a 3D `preserve-3d` Retro CRT TV synced with the browser's **Web Speech API** (`speechSynthesis`).
