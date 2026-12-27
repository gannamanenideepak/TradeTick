export interface KeyStatusItem {
  configured: boolean;
  env_var: string;
  url: string;
}

export interface HealthResponse {
  status: string;
  single_user: boolean;
  langsmith: {
    enabled: boolean;
    project: string;
  };
  keys: Record<string, KeyStatusItem>;
}

export interface Holding {
  ticker: string;
  quantity: number;
  avg_buy_price: number;
  current_price: number;
  invested_value: number;
  market_value: number;
  unrealized_pl: number;
  unrealized_pl_pct: number;
  allocation_pct: number;
  day_change_pct: number;
}

export interface ClosedTrade {
  ticker: string;
  quantity: number;
  entry_price: number;
  exit_price: number;
  realized_pl: number;
  return_pct: number;
  holding_hours: number;
  opened_at: string;
  closed_at: string;
}

export interface TradeAnalytics {
  total_trades: number;
  buy_trades: number;
  sell_trades: number;
  closed_trades_count: number;
  winning_trades: number;
  losing_trades: number;
  win_rate_pct: number;
  total_realized_pl: number;
  gross_profit: number;
  gross_loss: number;
  profit_factor: number;
  avg_holding_hours: number;
  best_trade: ClosedTrade | null;
  worst_trade: ClosedTrade | null;
  closed_trades: ClosedTrade[];
  ticker_breakdown: Array<{
    ticker: string;
    trades: number;
    realized_pl: number;
    wins: number;
    losses: number;
  }>;
}

export interface PortfolioSnapshot {
  id?: number;
  equity: number;
  cash: number;
  buying_power: number;
  invested_value: number;
  unrealized_pl: number;
  realized_pl: number;
  recorded_at: string;
}

export interface PortfolioOverview {
  alpaca_connected: boolean;
  alpaca_error: string | null;
  demo_mode?: boolean;
  summary: {
    equity: number;
    cash: number;
    buying_power: number;
    invested_value: number;
    current_holdings_value: number;
    unrealized_pl: number;
    unrealized_pl_pct: number;
    realized_pl: number;
    total_pl: number;
    day_pl: number;
  };
  holdings: Holding[];
  pending_orders?: Array<{
    order_id: string;
    ticker: string;
    side: string;
    quantity: number;
    status: string;
    submitted_at: string;
  }>;
  trade_analytics: TradeAnalytics;
  equity_curve: PortfolioSnapshot[];
}

export interface TradeRecord {
  id: number;
  order_id: string;
  ticker: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  total_value: number;
  order_type: string;
  status: string;
  source: string;
  decision_id?: number | null;
  executed_at: string;
  notes?: string;
}

export interface AgentAnalysis {
  analysis_id?: number;
  ticker: string | null;
  query: string;
  decision: 'BUY' | 'SELL' | 'HOLD' | null;
  confidence: 'High' | 'Medium' | 'Low' | null;
  current_price: number | null;
  rsi: number | null;
  rsi_zone?: string | null;
  sma_50?: number | null;
  sma_200?: number | null;
  sma_signal?: string | null;
  news_sentiment: 'Positive' | 'Neutral' | 'Negative' | null;
  decision_rule?: string;
  headlines?: string[];
  rationale: string;
  raw_response: string;
  langsmith: {
    enabled: boolean;
    project: string;
    run_id: string | null;
    url: string | null;
  };
  latency_ms: number;
  demo_mode?: boolean;
  created_at?: string;
}

export interface StrategyMetrics {
  final_equity: number;
  total_return_usd: number;
  total_return_pct: number;
  cagr_pct: number;
  sharpe_ratio: number;
  max_drawdown_pct: number;
  win_rate_pct: number;
  total_trades: number;
}

export interface BacktestResult {
  backtest_id?: number;
  ticker: string;
  benchmark_ticker: string;
  days: number;
  initial_capital: number;
  period: { start: string; end: string };
  agent_strategy: StrategyMetrics;
  rsi_baseline: StrategyMetrics;
  benchmark_strategy: StrategyMetrics;
  comparison: {
    alpha_pct: number;
    alpha_vs_rsi_pct: number;
    outperformed_benchmark: boolean;
    outperformed_rsi_baseline: boolean;
    verdict: string;
  };
  trades: Array<{
    date: string;
    side: 'buy' | 'sell';
    price: number;
    shares: number;
    rsi?: number;
    pnl?: number;
    reason: string;
  }>;
  equity_curve: Array<{
    date: string;
    price: number;
    agent_equity: number;
    rsi_baseline_equity: number;
    benchmark_equity: number;
  }>;
  demo_mode?: boolean;
}
