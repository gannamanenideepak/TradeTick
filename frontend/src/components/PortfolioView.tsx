import { ArrowDownRight, ArrowUpRight, Clock, Sparkles } from 'lucide-react';
import type { PortfolioOverview, TradeRecord } from '../types';
import { AllocationDonut, SmoothAreaChart } from './Charts';

function formatMoney(v: number): string {
  const abs = Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return v < 0 ? `-$${abs}` : `$${abs}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PortfolioView({
  portfolio,
  trades,
  onQuickAnalyze,
}: {
  portfolio: PortfolioOverview;
  trades: TradeRecord[];
  onQuickAnalyze: (ticker: string) => void;
}) {
  const { summary, holdings, pending_orders = [], trade_analytics, equity_curve } = portfolio;
  const totalProfit = summary.total_pl >= 0;
  const dayProfit = summary.day_pl >= 0;

  const chartData = equity_curve.map((pt) => ({
    label: new Date(pt.recorded_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    value: pt.equity,
  }));

  return (
    <div className="smooth-fade space-y-6">
      {/* Top Row: Hero Balance Card + 2x2 Summary Tiles */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#16522b] via-[#1f6b3a] to-[#2f8a4c] p-7 text-white shadow-[0_20px_44px_-16px_rgba(15,58,32,0.35)] lg:col-span-5">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-16 right-8 h-36 w-36 rounded-full bg-white/10" />

          <div className="relative flex items-center justify-between">
            <span className="text-sm font-medium text-white/80">Portfolio Value</span>
          </div>

          <div className="font-num relative mt-3 text-4xl font-bold tracking-tight">
            {formatMoney(summary.equity)}
          </div>

          <div className="relative mt-3 flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                dayProfit ? 'bg-[#d3ead8] text-[#0f3a20]' : 'bg-[#fff1f2] text-[#be123c]'
              }`}
            >
              {dayProfit ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              <span className="font-num">
                {dayProfit ? '+' : ''}
                {formatMoney(summary.day_pl)}
              </span>
              <span>Today</span>
            </span>

            <span className="text-xs text-white/80">
              Cash: <strong className="font-num text-white">{formatMoney(summary.cash)}</strong>
            </span>
          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 text-xs">
            <div>
              <span className="text-white/75">Buying Power</span>
              <p className="font-num mt-0.5 text-base font-semibold">
                {formatMoney(summary.buying_power)}
              </p>
            </div>
            <div>
              <span className="text-white/75">Total P&amp;L</span>
              <p className="font-num mt-0.5 inline-flex items-center gap-1 text-base font-semibold">
                {totalProfit ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <ArrowDownRight className="h-4 w-4" />
                )}
                {totalProfit ? '+' : ''}
                {formatMoney(summary.total_pl)}
              </p>
            </div>
          </div>
        </div>

        {/* 4 Clean Metric Cards */}
        <div className="grid grid-cols-2 gap-4 lg:col-span-7">
          <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-[#d3ead8] p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
            <span className="text-xs font-medium text-[#3d6a4b]">Invested Capital</span>
            <p className="font-num mt-2 text-2xl font-bold text-[#0f3a20] sm:text-3xl">
              {formatMoney(summary.invested_value)}
            </p>
            <span className="mt-2 inline-block text-xs text-[#3d6a4b]">
              {holdings.length} active positions
            </span>
          </div>

          <div
            className={`${
              summary.unrealized_pl >= 0
                ? 'bg-gradient-to-br from-[#1f6b3a] to-[#2f8a4c] shadow-[0_14px_30px_-14px_rgba(31,107,58,0.42)]'
                : 'bg-gradient-to-br from-[#be123c] to-[#e11d48] shadow-[0_14px_30px_-14px_rgba(190,18,60,0.42)]'
            } rounded-3xl p-5 text-white`}
          >
            <span className="text-xs font-medium text-white/85">Unrealized P&amp;L</span>
            <p className="font-num mt-2 text-2xl font-bold sm:text-3xl">
              {summary.unrealized_pl >= 0 ? '+' : ''}
              {formatMoney(summary.unrealized_pl)}
            </p>
            <span className="font-num mt-2 inline-flex items-center gap-1 text-xs font-medium text-white/90">
              {summary.unrealized_pl >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {summary.unrealized_pl_pct >= 0 ? '+' : ''}
              {summary.unrealized_pl_pct.toFixed(2)}%
            </span>
          </div>

          <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
            <span className="text-xs font-medium text-[#3d6a4b]">Win Rate</span>
            <p className="font-num mt-2 text-2xl font-bold text-[#0f3a20] sm:text-3xl">
              {trade_analytics.win_rate_pct.toFixed(1)}%
            </p>
            <span className="mt-2 inline-block text-xs text-[#5a8266]">
              {trade_analytics.winning_trades}W / {trade_analytics.losing_trades}L closed
            </span>
          </div>

          <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
            <span className="text-xs font-medium text-[#3d6a4b]">
              Avg Hold &amp; Realized
            </span>
            <p
              className={`font-num mt-2 inline-flex items-center gap-1 text-2xl font-bold sm:text-3xl ${
                trade_analytics.total_realized_pl >= 0 ? 'text-[#1f6b3a]' : 'text-[#be123c]'
              }`}
            >
              {trade_analytics.total_realized_pl >= 0 ? (
                <ArrowUpRight className="h-5 w-5" />
              ) : (
                <ArrowDownRight className="h-5 w-5" />
              )}
              {trade_analytics.total_realized_pl >= 0 ? '+' : ''}
              {formatMoney(trade_analytics.total_realized_pl)}
            </p>
            <span className="mt-2 flex items-center gap-1 text-xs text-[#5a8266]">
              <Clock className="h-3.5 w-3.5" />
              <span className="font-num">{trade_analytics.avg_holding_hours}h</span> avg hold
            </span>
          </div>
        </div>
      </div>

      {/* Middle Row: Equity Curve + Allocation Donut */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)] lg:col-span-8">
          <h2 className="mb-4 text-base font-bold text-[#0f3a20]">Equity Curve</h2>
          <SmoothAreaChart data={chartData} primaryLabel="Account Equity" />
        </div>

        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)] lg:col-span-4">
          <h2 className="mb-5 text-base font-bold text-[#0f3a20]">Allocation</h2>
          <AllocationDonut holdings={holdings} />
        </div>
      </div>

      {/* Bottom Row: Holdings + Recent Executions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)] lg:col-span-7">
          <h2 className="mb-4 text-base font-bold text-[#0f3a20]">Holdings</h2>

          {holdings.length === 0 && pending_orders.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#5a8266]">
              No open positions.
            </p>
          ) : (
            <div className="divide-y divide-[rgba(15,58,32,0.12)]">
              {pending_orders.map((o) => (
                <div
                  key={o.order_id}
                  className="flex items-center justify-between gap-3 py-3.5 first:pt-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eaf4ec] text-xs font-bold text-[#1f6b3a]">
                      {o.ticker.slice(0, 4)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0f3a20]">{o.ticker}</span>
                        <span className="font-num text-xs text-[#5a8266]">
                          {o.side.toUpperCase()} {o.quantity} sh
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[#3d6a4b]">
                        {o.status === 'accepted' ? 'Accepted · Queued for Market Open' : o.status}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickAnalyze(o.ticker)}
                    className="whitespace-nowrap rounded-xl bg-[#d3ead8] px-3 py-1.5 text-xs font-semibold text-[#1f6b3a] transition hover:bg-[#c1e3c8]"
                  >
                    <Sparkles className="mr-1 inline h-3 w-3" />
                    Ask AI
                  </button>
                </div>
              ))}
              {holdings.map((h) => {
                const isUp = h.unrealized_pl >= 0;
                return (
                  <div
                    key={h.ticker}
                    className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d3ead8] text-xs font-bold text-[#1f6b3a]">
                        {h.ticker.slice(0, 4)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0f3a20]">{h.ticker}</span>
                          <span className="font-num text-xs text-[#5a8266]">
                            {h.quantity} sh · Avg ${h.avg_buy_price.toFixed(2)}
                          </span>
                        </div>
                        <span className="font-num text-xs text-[#3d6a4b]">
                          Mkt ${h.market_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div
                          className={`font-num inline-flex items-center gap-0.5 text-sm font-bold ${
                            isUp ? 'text-[#1f6b3a]' : 'text-[#be123c]'
                          }`}
                        >
                          {isUp ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {isUp ? '+' : ''}
                          {formatMoney(h.unrealized_pl)}
                        </div>
                        <div
                          className={`font-num text-xs ${
                            isUp ? 'text-[#1f6b3a]' : 'text-[#be123c]'
                          }`}
                        >
                          {isUp ? '+' : ''}
                          {h.unrealized_pl_pct.toFixed(2)}%
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onQuickAnalyze(h.ticker)}
                        className="whitespace-nowrap rounded-xl bg-[#eaf4ec] px-3 py-1.5 text-xs font-semibold text-[#1f6b3a] transition hover:bg-[#d3ead8]"
                      >
                        <Sparkles className="mr-1 inline h-3 w-3" />
                        Ask AI
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)] lg:col-span-5">
          <h2 className="mb-4 text-base font-bold text-[#0f3a20]">Recent Trades</h2>
          <div className="divide-y divide-[rgba(15,58,32,0.12)]">
            {trades.slice(0, 6).map((t) => {
              const isBuy = t.side === 'buy';
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${
                        isBuy
                          ? 'bg-[#d3ead8] text-[#1f6b3a]'
                          : 'bg-[#fff1f2] text-[#be123c]'
                      }`}
                    >
                      {isBuy ? 'B' : 'S'}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#0f3a20]">
                        {t.side.toUpperCase()} {t.ticker}
                      </p>
                      <p className="font-num text-[11px] text-[#5a8266]">
                        {formatTime(t.executed_at)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-num text-sm font-semibold text-[#0f3a20]">
                      ${t.total_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                    <p className="font-num text-[11px] text-[#5a8266]">
                      {t.quantity} @ ${t.price.toFixed(2)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
