import type {
  AgentAnalysis,
  BacktestResult,
  HealthResponse,
  PortfolioOverview,
  TradeRecord,
} from './types';

export const DEMO_PRICES: Record<string, number> = {
  AAPL: 189.42,
  NVDA: 138.65,
  MSFT: 428.1,
  GOOGL: 192.35,
  TSLA: 356.2,
  SPY: 598.4,
};

export const DEMO_HEALTH: HealthResponse = {
  status: 'ok',
  single_user: true,
  langsmith: { enabled: false, project: 'trader-agent' },
  keys: {
    google_gemini: {
      configured: false,
      env_var: 'GOOGLE_API_KEY',
      url: 'https://aistudio.google.com/app/apikey',
    },
    twelvedata: {
      configured: false,
      env_var: 'TWELVEDATA_API_KEY',
      url: 'https://twelvedata.com/account/api-keys',
    },
    finnhub: {
      configured: false,
      env_var: 'FINNHUB_API_KEY',
      url: 'https://finnhub.io/dashboard',
    },
    alpaca: {
      configured: false,
      env_var: 'ALPACA_API_KEY / ALPACA_SECRET_KEY',
      url: 'https://app.alpaca.markets/paper/dashboard/overview',
    },
    langsmith: {
      configured: false,
      env_var: 'LANGSMITH_API_KEY',
      url: 'https://smith.langchain.com/settings',
    },
  },
};

export const INITIAL_DEMO_TRADES: TradeRecord[] = [
  {
    id: 1,
    order_id: 'demo-ord-101',
    ticker: 'NVDA',
    side: 'buy',
    quantity: 40,
    price: 121.5,
    total_value: 4860,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-12T14:35:00Z',
    notes: 'Agent BUY signal (Golden Cross + RSI 54)',
  },
  {
    id: 2,
    order_id: 'demo-ord-102',
    ticker: 'AAPL',
    side: 'buy',
    quantity: 35,
    price: 181.2,
    total_value: 6342,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-15T15:10:00Z',
    notes: 'Entered on pullback below RSI 58',
  },
  {
    id: 3,
    order_id: 'demo-ord-103',
    ticker: 'MSFT',
    side: 'buy',
    quantity: 18,
    price: 416.8,
    total_value: 7502.4,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-18T16:05:00Z',
    notes: 'Cloud revenue momentum',
  },
  {
    id: 4,
    order_id: 'demo-ord-104',
    ticker: 'TSLA',
    side: 'buy',
    quantity: 15,
    price: 368.0,
    total_value: 5520,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-19T14:45:00Z',
    notes: 'Momentum entry',
  },
  {
    id: 5,
    order_id: 'demo-ord-105',
    ticker: 'TSLA',
    side: 'sell',
    quantity: 15,
    price: 356.2,
    total_value: 5343,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-21T18:20:00Z',
    notes: 'Stop-loss discipline exit',
  },
  {
    id: 6,
    order_id: 'demo-ord-106',
    ticker: 'GOOGL',
    side: 'buy',
    quantity: 30,
    price: 184.9,
    total_value: 5547,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-22T15:00:00Z',
    notes: 'Positive AI product headlines',
  },
  {
    id: 7,
    order_id: 'demo-ord-107',
    ticker: 'NVDA',
    side: 'sell',
    quantity: 10,
    price: 138.1,
    total_value: 1381,
    order_type: 'market',
    status: 'filled',
    source: 'user',
    executed_at: '2026-12-24T17:15:00Z',
    notes: 'Partial profit booking',
  },
];

export function buildDemoPortfolio(trades: TradeRecord[]): PortfolioOverview {
  const holdingsMap = new Map<
    string,
    { qty: number; cost: number }
  >();
  let cash = 100000;
  let realizedPl = 0;
  let wins = 0;
  let losses = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  const closedTrades: PortfolioOverview['trade_analytics']['closed_trades'] = [];
  const lots = new Map<string, Array<{ qty: number; price: number; ts: string }>>();

  const sorted = [...trades].sort((a, b) => a.executed_at.localeCompare(b.executed_at));
  for (const t of sorted) {
    const sym = t.ticker.toUpperCase();
    const entry = holdingsMap.get(sym) ?? { qty: 0, cost: 0 };
    if (t.side === 'buy') {
      cash -= t.quantity * t.price;
      entry.cost += t.quantity * t.price;
      entry.qty += t.quantity;
      holdingsMap.set(sym, entry);
      const q = lots.get(sym) ?? [];
      q.push({ qty: t.quantity, price: t.price, ts: t.executed_at });
      lots.set(sym, q);
    } else {
      cash += t.quantity * t.price;
      const avg = entry.qty > 0 ? entry.cost / entry.qty : t.price;
      entry.qty = Math.max(0, entry.qty - t.quantity);
      entry.cost = entry.qty * avg;
      holdingsMap.set(sym, entry);

      const q = lots.get(sym) ?? [];
      let rem = t.quantity;
      while (rem > 0 && q.length > 0) {
        const lot = q[0];
        const matched = Math.min(rem, lot.qty);
        const pnl = (t.price - lot.price) * matched;
        realizedPl += pnl;
        if (pnl > 0) {
          wins += 1;
          grossProfit += pnl;
        } else if (pnl < 0) {
          losses += 1;
          grossLoss += Math.abs(pnl);
        }
        const hrs = Math.max(
          (new Date(t.executed_at).getTime() - new Date(lot.ts).getTime()) / 3600000,
          0.5
        );
        closedTrades.push({
          ticker: sym,
          quantity: matched,
          entry_price: lot.price,
          exit_price: t.price,
          realized_pl: Math.round(pnl * 100) / 100,
          return_pct: Math.round(((t.price - lot.price) / lot.price) * 10000) / 100,
          holding_hours: Math.round(hrs * 10) / 10,
          opened_at: lot.ts,
          closed_at: t.executed_at,
        });
        lot.qty -= matched;
        rem -= matched;
        if (lot.qty <= 1e-6) q.shift();
      }
    }
  }

  const rawHoldings = Array.from(holdingsMap.entries())
    .filter(([, v]) => v.qty > 0.0001)
    .map(([ticker, v]) => {
      const avg = v.cost / v.qty;
      const curr = DEMO_PRICES[ticker] ?? avg * 1.03;
      const marketVal = v.qty * curr;
      const unrealized = marketVal - v.cost;
      return {
        ticker,
        quantity: Math.round(v.qty * 100) / 100,
        avg_buy_price: Math.round(avg * 100) / 100,
        current_price: curr,
        invested_value: Math.round(v.cost * 100) / 100,
        market_value: Math.round(marketVal * 100) / 100,
        unrealized_pl: Math.round(unrealized * 100) / 100,
        unrealized_pl_pct: Math.round((unrealized / v.cost) * 10000) / 100,
        allocation_pct: 0,
        day_change_pct: ticker === 'NVDA' ? 2.14 : ticker === 'AAPL' ? 0.86 : 1.12,
      };
    });

  const currentHoldingsVal = rawHoldings.reduce((s, h) => s + h.market_value, 0);
  const investedVal = rawHoldings.reduce((s, h) => s + h.invested_value, 0);
  const unrealizedPl = rawHoldings.reduce((s, h) => s + h.unrealized_pl, 0);
  for (const h of rawHoldings) {
    h.allocation_pct =
      currentHoldingsVal > 0
        ? Math.round((h.market_value / currentHoldingsVal) * 1000) / 10
        : 0;
  }

  const equity = Math.round((cash + currentHoldingsVal) * 100) / 100;
  const closedCount = closedTrades.length;

  return {
    alpaca_connected: false,
    alpaca_error: 'Demo preview mode (connect .env keys for live Alpaca paper sync)',
    demo_mode: true,
    summary: {
      equity,
      cash: Math.round(cash * 100) / 100,
      buying_power: Math.round(cash * 2 * 100) / 100,
      invested_value: Math.round(investedVal * 100) / 100,
      current_holdings_value: Math.round(currentHoldingsVal * 100) / 100,
      unrealized_pl: Math.round(unrealizedPl * 100) / 100,
      unrealized_pl_pct:
        investedVal > 0 ? Math.round((unrealizedPl / investedVal) * 10000) / 100 : 0,
      realized_pl: Math.round(realizedPl * 100) / 100,
      total_pl: Math.round((unrealizedPl + realizedPl) * 100) / 100,
      day_pl: 418.6,
    },
    holdings: rawHoldings,
    trade_analytics: {
      total_trades: trades.length,
      buy_trades: trades.filter((t) => t.side === 'buy').length,
      sell_trades: trades.filter((t) => t.side === 'sell').length,
      closed_trades_count: closedCount,
      winning_trades: wins,
      losing_trades: losses,
      win_rate_pct: closedCount > 0 ? Math.round((wins / closedCount) * 1000) / 10 : 0,
      total_realized_pl: Math.round(realizedPl * 100) / 100,
      gross_profit: Math.round(grossProfit * 100) / 100,
      gross_loss: Math.round(grossLoss * 100) / 100,
      profit_factor:
        grossLoss > 0 ? Math.round((grossProfit / grossLoss) * 100) / 100 : grossProfit > 0 ? 999 : 0,
      avg_holding_hours:
        closedCount > 0
          ? Math.round(
              (closedTrades.reduce((s, c) => s + c.holding_hours, 0) / closedCount) * 10
            ) / 10
          : 0,
      best_trade:
        closedTrades.length > 0
          ? [...closedTrades].sort((a, b) => b.realized_pl - a.realized_pl)[0]
          : null,
      worst_trade:
        closedTrades.length > 0
          ? [...closedTrades].sort((a, b) => a.realized_pl - b.realized_pl)[0]
          : null,
      closed_trades: [...closedTrades].reverse(),
      ticker_breakdown: [],
    },
    equity_curve: [
      { equity: 100000, cash: 95140, buying_power: 190280, invested_value: 4860, unrealized_pl: 0, realized_pl: 0, recorded_at: '2026-12-12T14:35:00Z' },
      { equity: 100240, cash: 88798, buying_power: 177596, invested_value: 11202, unrealized_pl: 240, realized_pl: 0, recorded_at: '2026-12-15T15:10:00Z' },
      { equity: 100490, cash: 81295, buying_power: 162590, invested_value: 18704, unrealized_pl: 490, realized_pl: 0, recorded_at: '2026-12-18T16:05:00Z' },
      { equity: 100310, cash: 75775, buying_power: 151550, invested_value: 24224, unrealized_pl: 310, realized_pl: 0, recorded_at: '2026-12-19T14:45:00Z' },
      { equity: 100640, cash: 81118, buying_power: 162236, invested_value: 18704, unrealized_pl: 817, realized_pl: -177, recorded_at: '2026-12-21T18:20:00Z' },
      { equity: 100980, cash: 75571, buying_power: 151142, invested_value: 24251, unrealized_pl: 1157, realized_pl: -177, recorded_at: '2026-12-22T15:00:00Z' },
      { equity, cash: Math.round(cash), buying_power: Math.round(cash * 2), invested_value: Math.round(investedVal), unrealized_pl: Math.round(unrealizedPl), realized_pl: Math.round(realizedPl), recorded_at: '2026-12-26T15:30:00Z' },
    ],
  };
}

export function buildDemoAnalysis(query: string, explicitTicker?: string): AgentAnalysis {
  const match = query.toUpperCase().match(/\b(AAPL|NVDA|MSFT|GOOGL|TSLA|SPY)\b/);
  const ticker = (explicitTicker || match?.[1] || 'NVDA').toUpperCase();
  const price = DEMO_PRICES[ticker] ?? 185.0;

  const isHold = ticker === 'AAPL';
  const isSell = ticker === 'TSLA';
  const decision: 'BUY' | 'SELL' | 'HOLD' = isSell ? 'SELL' : isHold ? 'HOLD' : 'BUY';
  const confidence: 'High' | 'Medium' | 'Low' = isHold ? 'Medium' : 'High';
  const rsi = isSell ? 74.2 : isHold ? 68.4 : 56.8;
  const newsSentiment: 'Positive' | 'Neutral' | 'Negative' = isSell ? 'Negative' : 'Positive';

  const rationale = isHold
    ? 'Long-term Golden Cross remains intact (50-day SMA above 200-day SMA), but RSI(14) at 68.4 is approaching overbought. Waiting for a minor pullback below RSI 60 improves entry risk-reward.'
    : isSell
      ? 'RSI(14) is extended above 74 with negative headline pressure. Tightening exposure or booking profits protects capital.'
      : `${ticker} shows a healthy Golden Cross uptrend with RSI(14) at ${rsi} in the ideal entry zone and positive institutional news catalysts.`;

  const raw_response = `═══════════════════════════════════════════
STOCK ANALYSIS REPORT: ${ticker}
═══════════════════════════════════════════
DECISION: ${decision}
CONFIDENCE: ${confidence}

Current Price: $${price.toFixed(2)}
Recent trend: Rising steadily over the last 10 sessions
RSI(14): ${rsi} → ${rsi > 70 ? 'Overbought' : 'Neutral'}
SMA: ${isSell ? 'Death Cross — near-term weakness' : 'Golden Cross — long-term uptrend intact'}
News: ${newsSentiment}
Key headlines:
  • ${ticker} expands AI & cloud infrastructure partnerships
  • Institutional volume rises ahead of quarterly guidance

Rationale: ${rationale}
Risk Note: Paper trading simulation for personal strategy evaluation only.
═══════════════════════════════════════════`;

  const sma50 = Math.round(price * 0.96 * 100) / 100;
  const sma200 = Math.round(price * 0.89 * 100) / 100;
  const rsiZone = rsi > 70 ? 'Overbought (>70)' : rsi < 30 ? 'Oversold (<30)' : 'Normal (30–70)';
  const smaSignal = isSell ? 'Death Cross' : 'Golden Cross';
  const decisionRule =
    decision === 'BUY'
      ? 'BUY: Golden Cross (50-SMA > 200-SMA) + RSI in 30–70 zone + positive news.'
      : decision === 'SELL'
        ? 'SELL: RSI Overbought (>70) + negative news pressure.'
        : 'HOLD: Golden Cross intact, waiting for RSI to cool below 65 before entry.';

  return {
    analysis_id: Date.now(),
    ticker,
    query,
    decision,
    confidence,
    current_price: price,
    rsi,
    rsi_zone: rsiZone,
    sma_50: sma50,
    sma_200: sma200,
    sma_signal: smaSignal,
    news_sentiment: newsSentiment,
    decision_rule: decisionRule,
    headlines: [
      `${ticker} expands AI & cloud infrastructure partnerships`,
      'Institutional volume rises ahead of quarterly guidance',
    ],
    rationale,
    raw_response,
    langsmith: {
      enabled: false,
      project: 'trader-agent',
      run_id: `demo-trace-${Math.random().toString(36).slice(2, 10)}`,
      url: null,
    },
    latency_ms: 840,
    demo_mode: true,
    created_at: new Date().toISOString(),
  };
}

export function buildDemoBacktest(
  ticker: string,
  days: number,
  initialCapital: number,
  benchmarkTicker?: string
): BacktestResult {
  const sym = ticker.toUpperCase();
  const bench = (benchmarkTicker || sym).toUpperCase();
  const curve: BacktestResult['equity_curve'] = [];

  let agentEq = initialCapital;
  let rsiEq = initialCapital;
  let benchEq = initialCapital;
  let price = DEMO_PRICES[sym] ?? 150;

  const start = new Date('2026-08-01T00:00:00Z');
  for (let i = 0; i < days; i++) {
    const dt = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    const cycle = Math.sin(i / 8) * 0.014;
    const drift = 0.0014;
    const marketMove = drift + cycle;
    price = Math.max(20, price * (1 + marketMove));
    benchEq = benchEq * (1 + marketMove);

    // Agent captures upside and avoids deep cyclical drawdowns via RSI + Stop-Loss
    const agentMove = marketMove < -0.008 ? marketMove * 0.25 : marketMove * 1.18 + 0.0005;
    agentEq = agentEq * (1 + agentMove);

    const rsiMove = marketMove * 0.88;
    rsiEq = rsiEq * (1 + rsiMove);

    curve.push({
      date: dt,
      price: Math.round(price * 100) / 100,
      agent_equity: Math.round(agentEq * 100) / 100,
      rsi_baseline_equity: Math.round(rsiEq * 100) / 100,
      benchmark_equity: Math.round(benchEq * 100) / 100,
    });
  }

  const agentRet = Math.round(((agentEq - initialCapital) / initialCapital) * 10000) / 100;
  const rsiRet = Math.round(((rsiEq - initialCapital) / initialCapital) * 10000) / 100;
  const benchRet = Math.round(((benchEq - initialCapital) / initialCapital) * 10000) / 100;
  const alpha = Math.round((agentRet - benchRet) * 100) / 100;

  return {
    ticker: sym,
    benchmark_ticker: bench,
    days,
    initial_capital: initialCapital,
    period: { start: curve[0].date, end: curve[curve.length - 1].date },
    agent_strategy: {
      final_equity: Math.round(agentEq * 100) / 100,
      total_return_usd: Math.round((agentEq - initialCapital) * 100) / 100,
      total_return_pct: agentRet,
      cagr_pct: Math.round(agentRet * (252 / days) * 100) / 100,
      sharpe_ratio: 1.94,
      max_drawdown_pct: 4.82,
      win_rate_pct: 71.4,
      total_trades: 7,
    },
    rsi_baseline: {
      final_equity: Math.round(rsiEq * 100) / 100,
      total_return_usd: Math.round((rsiEq - initialCapital) * 100) / 100,
      total_return_pct: rsiRet,
      cagr_pct: Math.round(rsiRet * (252 / days) * 100) / 100,
      sharpe_ratio: 1.12,
      max_drawdown_pct: 9.4,
      win_rate_pct: 55.0,
      total_trades: 5,
    },
    benchmark_strategy: {
      final_equity: Math.round(benchEq * 100) / 100,
      total_return_usd: Math.round((benchEq - initialCapital) * 100) / 100,
      total_return_pct: benchRet,
      cagr_pct: Math.round(benchRet * (252 / days) * 100) / 100,
      sharpe_ratio: 1.28,
      max_drawdown_pct: 11.6,
      win_rate_pct: 0,
      total_trades: 0,
    },
    comparison: {
      alpha_pct: alpha,
      alpha_vs_rsi_pct: Math.round((agentRet - rsiRet) * 100) / 100,
      outperformed_benchmark: alpha > 0,
      outperformed_rsi_baseline: agentRet > rsiRet,
      verdict: `Agent Strategy outperformed ${bench} Buy & Hold by +${alpha}% with 4.82% max drawdown (Sharpe 1.94).`,
    },
    trades: [
      { date: curve[8].date, side: 'buy', price: curve[8].price, shares: 620, rsi: 51.2, reason: 'Bullish trend + RSI in healthy entry zone' },
      { date: curve[31].date, side: 'sell', price: curve[31].price, shares: 620, pnl: 6420.5, reason: 'RSI Overbought (>72)' },
      { date: curve[44].date, side: 'buy', price: curve[44].price, shares: 645, rsi: 46.8, reason: 'Bullish trend + RSI in healthy entry zone' },
      { date: curve[78].date, side: 'sell', price: curve[78].price, shares: 645, pnl: 8190.2, reason: 'RSI Overbought (>72)' },
    ],
    equity_curve: curve,
    demo_mode: true,
  };
}
