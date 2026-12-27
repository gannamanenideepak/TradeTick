import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownRight, ArrowUpRight, Award, Play, TrendingUp } from 'lucide-react';
import { runBacktestRequest } from '../api';
import type { BacktestResult } from '../types';
import { SmoothAreaChart } from './Charts';

export function BacktestView() {
  const [ticker, setTicker] = useState('NVDA');
  const [benchmark, setBenchmark] = useState('SPY');
  const [days, setDays] = useState(120);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(null);

  async function executeBacktest(e?: FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const res = await runBacktestRequest({
        ticker: ticker.trim().toUpperCase(),
        benchmark_ticker: benchmark.trim().toUpperCase(),
        days,
        initial_capital: 100000,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    executeBacktest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData =
    result?.equity_curve.map((pt) => ({
      label: pt.date,
      value: pt.agent_equity,
      secondary: pt.benchmark_equity,
    })) ?? [];

  const alphaPositive = (result?.comparison.alpha_pct ?? 0) >= 0;

  return (
    <div className="smooth-fade space-y-6">
      {/* Controls Bar */}
      <form
        onSubmit={executeBacktest}
        className="flex flex-wrap items-end gap-4 rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]"
      >
        <div>
          <label
            htmlFor="bt-ticker"
            className="block text-xs font-semibold text-[#3d6a4b]"
          >
            Ticker
          </label>
          <select
            id="bt-ticker"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            className="font-num mt-1.5 w-32 rounded-2xl border border-[rgba(15,58,32,0.16)] bg-[#eaf4ec] px-3.5 py-2.5 text-sm font-bold text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
          >
            {['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA', 'SPY', 'INFY:NSE'].map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="bt-bench"
            className="block text-xs font-semibold text-[#3d6a4b]"
          >
            Benchmark
          </label>
          <select
            id="bt-bench"
            value={benchmark}
            onChange={(e) => setBenchmark(e.target.value)}
            className="font-num mt-1.5 w-32 rounded-2xl border border-[rgba(15,58,32,0.16)] bg-[#eaf4ec] px-3.5 py-2.5 text-sm font-bold text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
          >
            {['SPY', 'QQQ', 'NVDA', 'AAPL', 'MSFT'].map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="bt-days"
            className="block text-xs font-semibold text-[#3d6a4b]"
          >
            Window
          </label>
          <select
            id="bt-days"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="font-num mt-1.5 rounded-2xl border border-[rgba(15,58,32,0.16)] bg-[#eaf4ec] px-3.5 py-2.5 text-sm font-semibold text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
          >
            <option value={60}>60 days</option>
            <option value={120}>120 days</option>
            <option value={180}>180 days</option>
            <option value={252}>1 year (252d)</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="ml-auto inline-flex items-center gap-2 whitespace-nowrap rounded-2xl bg-gradient-to-br from-[#1f6b3a] to-[#2f8a4c] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(31,107,58,0.45)] transition hover:opacity-95 disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {loading ? 'Running…' : 'Run'}
        </button>
      </form>

      {result && (
        <>
          {/* Verdict Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                  alphaPositive
                    ? 'bg-[#d3ead8] text-[#1f6b3a]'
                    : 'bg-[#fff1f2] text-[#be123c]'
                }`}
              >
                <Award className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0f3a20]">
                  {result.ticker} vs {result.benchmark_ticker}
                </h2>
              </div>
            </div>

            <span
              className={`font-num inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-bold ${
                alphaPositive
                  ? 'bg-[#d3ead8] text-[#1f6b3a]'
                  : 'bg-[#fff1f2] text-[#be123c]'
              }`}
            >
              {alphaPositive ? (
                <ArrowUpRight className="h-4 w-4" />
              ) : (
                <ArrowDownRight className="h-4 w-4" />
              )}
              Alpha: {alphaPositive ? '+' : ''}
              {result.comparison.alpha_pct.toFixed(2)}%
            </span>
          </div>

          {/* 3-Way Strategy Comparison Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                name: 'Agent Strategy',
                m: result.agent_strategy,
                highlight: true,
              },
              {
                name: 'RSI Baseline',
                m: result.rsi_baseline,
                highlight: false,
              },
              {
                name: `${result.benchmark_ticker} Buy & Hold`,
                m: result.benchmark_strategy,
                highlight: false,
              },
            ].map((card) => {
              const isPos = card.m.total_return_pct >= 0;
              return (
                <div
                  key={card.name}
                  className={`rounded-3xl p-6 ${
                    card.highlight
                      ? 'bg-gradient-to-br from-[#16522b] via-[#1f6b3a] to-[#2f8a4c] text-white shadow-[0_18px_36px_-16px_rgba(15,58,32,0.38)]'
                      : 'border border-[rgba(15,58,32,0.12)] bg-white shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-sm font-bold ${
                        card.highlight ? 'text-white' : 'text-[#0f3a20]'
                      }`}
                    >
                      {card.name}
                    </span>
                    {card.highlight && <TrendingUp className="h-4 w-4 text-white/80" />}
                  </div>

                  <div
                    className={`font-num mt-4 inline-flex items-center gap-1 text-3xl font-bold ${
                      card.highlight
                        ? 'text-white'
                        : isPos
                          ? 'text-[#1f6b3a]'
                          : 'text-[#be123c]'
                    }`}
                  >
                    {!card.highlight &&
                      (isPos ? (
                        <ArrowUpRight className="h-6 w-6" />
                      ) : (
                        <ArrowDownRight className="h-6 w-6" />
                      ))}
                    {isPos ? '+' : ''}
                    {card.m.total_return_pct.toFixed(2)}%
                  </div>

                  <div
                    className={`mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-xs ${
                      card.highlight
                        ? 'border-white/15 text-white/85'
                        : 'border-[rgba(15,58,32,0.12)] text-[#3d6a4b]'
                    }`}
                  >
                    <div>
                      <span>Sharpe</span>
                      <p className="font-num font-bold">{card.m.sharpe_ratio}</p>
                    </div>
                    <div>
                      <span>Max DD</span>
                      <p className="font-num font-bold">-{card.m.max_drawdown_pct}%</p>
                    </div>
                    <div>
                      <span>Win Rate</span>
                      <p className="font-num font-bold">{card.m.win_rate_pct}%</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Equity Comparison Chart */}
          <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0f3a20]">
                Return Curve ($100k)
              </h3>
              <span className="font-num text-xs text-[#5a8266]">
                {result.period.start} → {result.period.end} ({result.days}d)
              </span>
            </div>
            <SmoothAreaChart
              data={chartData}
              height={240}
              primaryLabel="Agent Strategy"
              secondaryLabel={`${result.benchmark_ticker} Buy & Hold`}
            />
          </div>
        </>
      )}
    </div>
  );
}
