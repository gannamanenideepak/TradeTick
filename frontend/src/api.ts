import {
  DEMO_HEALTH,
  DEMO_PRICES,
  INITIAL_DEMO_TRADES,
  buildDemoAnalysis,
  buildDemoBacktest,
  buildDemoPortfolio,
} from './demoData';
import type {
  AgentAnalysis,
  BacktestResult,
  HealthResponse,
  PortfolioOverview,
  TradeRecord,
} from './types';

const DEMO_TRADES_KEY = 'veloce_demo_trades_v1';

function loadDemoTrades(): TradeRecord[] {
  try {
    const raw = localStorage.getItem(DEMO_TRADES_KEY);
    if (raw) return JSON.parse(raw) as TradeRecord[];
  } catch {
    // ignore storage errors
  }
  return INITIAL_DEMO_TRADES;
}

function saveDemoTrades(trades: TradeRecord[]): void {
  try {
    localStorage.setItem(DEMO_TRADES_KEY, JSON.stringify(trades));
  } catch {
    // ignore storage errors
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    return (await res.json()) as HealthResponse;
  } catch {
    return DEMO_HEALTH;
  }
}

export async function fetchPortfolio(): Promise<PortfolioOverview> {
  try {
    const res = await fetch('/api/portfolio');
    if (!res.ok) throw new Error('Portfolio failed');
    return (await res.json()) as PortfolioOverview;
  } catch {
    return buildDemoPortfolio(loadDemoTrades());
  }
}

export async function fetchTrades(): Promise<TradeRecord[]> {
  try {
    const res = await fetch('/api/trades');
    if (!res.ok) throw new Error('Trades failed');
    const data = (await res.json()) as { trades: TradeRecord[] };
    return data.trades;
  } catch {
    return loadDemoTrades();
  }
}

export async function askAgent(query: string, ticker?: string): Promise<AgentAnalysis> {
  try {
    const res = await fetch('/api/agent/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, ticker: ticker || null }),
    });
    if (!res.ok) throw new Error('Agent unavailable');
    return (await res.json()) as AgentAnalysis;
  } catch {
    await new Promise((r) => setTimeout(r, 450));
    return buildDemoAnalysis(query, ticker);
  }
}

export async function placeOrder(params: {
  ticker: string;
  side: 'buy' | 'sell';
  quantity: number;
  notes?: string;
}): Promise<{ ok: boolean; demo_mode: boolean; trade: TradeRecord }> {
  try {
    const res = await fetch('/api/trades/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error('Order endpoint unavailable');
    const data = await res.json();
    return {
      ok: true,
      demo_mode: false,
      trade: {
        id: data.trade_id,
        order_id: data.order_id,
        ticker: data.ticker,
        side: data.side,
        quantity: data.quantity,
        price: data.estimated_price,
        total_value: data.quantity * data.estimated_price,
        order_type: 'market',
        status: data.status,
        source: 'user',
        executed_at: new Date().toISOString(),
        notes: params.notes,
      },
    };
  } catch {
    const trades = loadDemoTrades();
    const sym = params.ticker.toUpperCase();
    const price = DEMO_PRICES[sym] ?? 185.0;
    const newTrade: TradeRecord = {
      id: Date.now(),
      order_id: `demo-ord-${Date.now().toString().slice(-5)}`,
      ticker: sym,
      side: params.side,
      quantity: params.quantity,
      price,
      total_value: Math.round(params.quantity * price * 100) / 100,
      order_type: 'market',
      status: 'filled',
      source: 'user',
      executed_at: new Date().toISOString(),
      notes: params.notes || 'User paper execution',
    };
    const updated = [newTrade, ...trades];
    saveDemoTrades(updated);
    return { ok: true, demo_mode: true, trade: newTrade };
  }
}

export async function runBacktestRequest(params: {
  ticker: string;
  benchmark_ticker?: string;
  days: number;
  initial_capital: number;
}): Promise<BacktestResult> {
  try {
    const res = await fetch('/api/backtest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error('Backtest endpoint unavailable');
    return (await res.json()) as BacktestResult;
  } catch {
    await new Promise((r) => setTimeout(r, 350));
    return buildDemoBacktest(
      params.ticker,
      params.days,
      params.initial_capital,
      params.benchmark_ticker
    );
  }
}
