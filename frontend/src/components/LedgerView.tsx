import { ArrowDownRight, ArrowUpRight, Clock } from 'lucide-react';
import type { PortfolioOverview, TradeRecord } from '../types';

function formatStamp(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function LedgerView({
  portfolio,
  trades,
}: {
  portfolio: PortfolioOverview;
  trades: TradeRecord[];
}) {
  const { trade_analytics } = portfolio;

  return (
    <div className="smooth-fade space-y-6">
      {/* Analytics Summary Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
          <span className="text-xs font-medium text-[#5a8266]">Executions</span>
          <p className="font-num mt-2 text-2xl font-bold text-[#0f3a20]">
            {trade_analytics.total_trades}
          </p>
          <span className="font-num mt-1 block text-xs text-[#3d6a4b]">
            {trade_analytics.buy_trades}B · {trade_analytics.sell_trades}S
          </span>
        </div>

        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-[#d3ead8] p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
          <span className="text-xs font-medium text-[#3d6a4b]">Profit Factor</span>
          <p className="font-num mt-2 text-2xl font-bold text-[#0f3a20]">
            {trade_analytics.profit_factor.toFixed(2)}
          </p>
        </div>

        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
          <span className="text-xs font-medium text-[#5a8266]">Best Trade</span>
          <p className="font-num mt-2 flex items-center gap-1 text-2xl font-bold text-[#1f6b3a]">
            <ArrowUpRight className="h-5 w-5" />
            {trade_analytics.best_trade
              ? `+$${trade_analytics.best_trade.realized_pl.toFixed(2)}`
              : '—'}
          </p>
          <span className="mt-1 block text-xs text-[#3d6a4b]">
            {trade_analytics.best_trade?.ticker || '—'}
          </span>
        </div>

        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
          <span className="text-xs font-medium text-[#5a8266]">Worst Trade</span>
          <p className="font-num mt-2 flex items-center gap-1 text-2xl font-bold text-[#be123c]">
            <ArrowDownRight className="h-5 w-5" />
            {trade_analytics.worst_trade
              ? `$${trade_analytics.worst_trade.realized_pl.toFixed(2)}`
              : '—'}
          </p>
          <span className="mt-1 block text-xs text-[#3d6a4b]">
            {trade_analytics.worst_trade?.ticker || '—'}
          </span>
        </div>
      </div>

      {/* Closed Trades Performance with Timings */}
      {trade_analytics.closed_trades.length > 0 && (
        <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
          <h2 className="mb-4 text-base font-bold text-[#0f3a20]">
            Closed Trades
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[rgba(15,58,32,0.12)] text-xs text-[#5a8266]">
                  <th className="pb-3 font-medium">Ticker</th>
                  <th className="pb-3 font-medium">Qty</th>
                  <th className="pb-3 font-medium">Entry → Exit</th>
                  <th className="pb-3 font-medium">Hold Time</th>
                  <th className="pb-3 text-right font-medium">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(15,58,32,0.12)]">
                {trade_analytics.closed_trades.map((c, idx) => {
                  const win = c.realized_pl >= 0;
                  return (
                    <tr key={idx}>
                      <td className="py-3 font-bold text-[#0f3a20]">{c.ticker}</td>
                      <td className="font-num py-3 text-[#3d6a4b]">{c.quantity}</td>
                      <td className="font-num py-3 text-[#3d6a4b]">
                        ${c.entry_price.toFixed(2)} → ${c.exit_price.toFixed(2)}
                      </td>
                      <td className="font-num py-3 text-[#5a8266]">
                        <Clock className="mr-1 inline h-3.5 w-3.5" />
                        {c.holding_hours}h
                      </td>
                      <td
                        className={`font-num py-3 text-right font-bold ${
                          win ? 'text-[#1f6b3a]' : 'text-[#be123c]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {win ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {win ? '+' : ''}${c.realized_pl.toFixed(2)} ({win ? '+' : ''}
                          {c.return_pct.toFixed(2)}%)
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Execution Log */}
      <div className="rounded-3xl border border-[rgba(15,58,32,0.12)] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,58,32,0.12)]">
        <h2 className="mb-4 text-base font-bold text-[#0f3a20]">
          Execution History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[rgba(15,58,32,0.12)] text-xs text-[#5a8266]">
                <th className="pb-3 font-medium">Timestamp</th>
                <th className="pb-3 font-medium">Side</th>
                <th className="pb-3 font-medium">Ticker</th>
                <th className="pb-3 font-medium">Shares</th>
                <th className="pb-3 font-medium">Price</th>
                <th className="pb-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(15,58,32,0.12)]">
              {trades.map((t) => {
                const isBuy = t.side === 'buy';
                return (
                  <tr key={t.id}>
                    <td className="font-num py-3 text-xs text-[#5a8266]">
                      {formatStamp(t.executed_at)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          isBuy
                            ? 'bg-[#d3ead8] text-[#1f6b3a]'
                            : 'bg-[#fff1f2] text-[#be123c]'
                        }`}
                      >
                        {t.side.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-[#0f3a20]">{t.ticker}</td>
                    <td className="font-num py-3 text-[#3d6a4b]">{t.quantity}</td>
                    <td className="font-num py-3 text-[#3d6a4b]">
                      ${t.price.toFixed(2)}
                    </td>
                    <td className="font-num py-3 text-right font-semibold text-[#0f3a20]">
                      ${t.total_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
