import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { askAgent, placeOrder } from '../api';
import type { AgentAnalysis } from '../types';
import { RetroTvAgent, type TvAgentState } from './RetroTvAgent';

const PRESET_TICKERS = [
  'NVDA',
  'AAPL',
  'MSFT',
  'GOOGL',
  'TSLA',
  'SPY',
  'INFY:NSE',
];

interface AnalystViewProps {
  initialTicker?: string;
  onOrderPlaced: () => void;
}

export function AnalystView({ initialTicker, onOrderPlaced }: AnalystViewProps) {
  const [ticker, setTicker] = useState(initialTicker || 'NVDA');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [query, setQuery] = useState(
    initialTicker ? `Should I buy ${initialTicker} today?` : 'Should I buy NVDA today?'
  );
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AgentAnalysis | null>(null);
  const [typedRationale, setTypedRationale] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Paper order ticket state
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [shares, setShares] = useState('5');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderStatus, setOrderStatus] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (initialTicker) {
      setTicker(initialTicker);
      setQuery(`Should I buy ${initialTicker} today?`);
    }
  }, [initialTicker]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!analysis?.rationale) {
      setTypedRationale('');
      setIsTyping(false);
      return;
    }

    const fullText = analysis.rationale;
    let index = 0;
    setTypedRationale('');
    setIsTyping(true);

    const interval = setInterval(() => {
      index = Math.min(fullText.length, index + 2);
      setTypedRationale(fullText.slice(0, index));
      if (index >= fullText.length) {
        clearInterval(interval);
        setIsTyping(false);
      }
    }, 18);

    return () => clearInterval(interval);
  }, [analysis]);

  const speakResponse = useCallback((result: AgentAnalysis, forceSpeak = false) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    if (mutedRef.current && !forceSpeak) {
      setIsSpeaking(false);
      return;
    }

    const decisionPrefix = result.decision ? `${result.decision}. ` : '';
    const spokenText = `${decisionPrefix}${result.rationale}`;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 1.02;
    utterance.pitch = 0.98;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }
      return next;
    });
  }, []);

  const handleReplay = useCallback(() => {
    if (!analysis) return;
    if (muted) setMuted(false);
    mutedRef.current = false;
    speakResponse(analysis, true);
  }, [analysis, muted, speakResponse]);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const cleanQuery = query.trim();
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanQuery || loading) return;

    setDropdownOpen(false);
    setOrderStatus(null);
    setLoading(true);
    setIsSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    try {
      const result = await askAgent(cleanQuery, cleanTicker || undefined);
      setAnalysis(result);
      if (result.decision === 'BUY') setOrderSide('buy');
      if (result.decision === 'SELL') setOrderSide('sell');
      speakResponse(result);
    } finally {
      setLoading(false);
    }
  }

  async function handlePlaceOrder(e: FormEvent) {
    e.preventDefault();
    const qty = Number(shares);
    const sym = (analysis?.ticker || ticker).trim().toUpperCase();
    if (!sym || !Number.isFinite(qty) || qty <= 0 || submittingOrder) return;

    setSubmittingOrder(true);
    setOrderStatus(null);
    try {
      const res = await placeOrder({
        ticker: sym,
        side: orderSide,
        quantity: qty,
        notes: analysis ? `Analyst ${analysis.decision ?? 'note'}` : 'Paper trade',
      });
      if (res.ok) {
        setOrderStatus(
          `Filled ${res.trade.side.toUpperCase()} ${res.trade.quantity} ${res.trade.ticker} @ $${res.trade.price.toFixed(2)}`
        );
        onOrderPlaced();
      }
    } finally {
      setSubmittingOrder(false);
    }
  }

  const tvState: TvAgentState = loading
    ? 'thinking'
    : isSpeaking
      ? 'speaking'
      : 'idle';

  const decisionBadgeClass =
    analysis?.decision === 'BUY'
      ? 'bg-[#1f6b3a] text-white border-[#1f6b3a]'
      : analysis?.decision === 'SELL'
        ? 'bg-[#be123c] text-white border-[#be123c]'
        : 'bg-slate-600 text-white border-slate-600';

  const sentimentClass =
    analysis?.news_sentiment === 'Positive'
      ? 'text-[#1f6b3a]'
      : analysis?.news_sentiment === 'Negative'
        ? 'text-[#be123c]'
        : 'text-slate-700';

  return (
    <section
      aria-label="AI Trading Analyst"
      className="smooth-fade relative left-1/2 flex min-h-[calc(100svh-84px)] w-screen -translate-x-1/2 flex-col bg-[#eaf4ec] px-6 pb-8 pt-2 text-[#0f3a20] lg:px-12"
    >
      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col">
        {/* Top Bar */}
        <header className="mb-8 flex items-center justify-between gap-4 border-b border-[#0f3a20]/10 pb-4">
          <h1 className="text-xl font-bold tracking-tight text-[#0f3a20] sm:text-2xl">
            AI Trading Analyst
          </h1>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute voice' : 'Mute voice'}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#0f3a20]/15 bg-white/80 px-4 py-2 text-xs font-semibold text-[#0f3a20] shadow-sm transition hover:bg-white"
          >
            {muted ? (
              <>
                <VolumeX className="h-4 w-4" />
                Voice Off
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-[#1f6b3a]" />
                Voice On
              </>
            )}
          </button>
        </header>

        {/* Full-Screen Two-Column Stage */}
        <div className="grid flex-1 grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Inputs, Airy Typewriter Response, Paper Trade */}
          <div className="flex flex-col justify-center gap-7 lg:col-span-7">
            {/* Two-Box Input Row */}
            <form onSubmit={handleAsk} className="flex flex-col gap-3 sm:flex-row">
              {/* 1. Ticker Dropdown Combobox */}
              <div ref={dropdownRef} className="relative w-full shrink-0 sm:w-40">
                <div className="flex items-center rounded-2xl border border-[#0f3a20]/15 bg-white shadow-sm transition focus-within:border-[#1f6b3a] focus-within:ring-2 focus-within:ring-[#1f6b3a]/25">
                  <input
                    type="text"
                    value={ticker}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setTicker(e.target.value.toUpperCase());
                      setDropdownOpen(true);
                    }}
                    aria-label="Ticker symbol"
                    placeholder="TICKER"
                    className="font-num w-full bg-transparent px-4 py-3 text-sm font-bold tracking-wide text-[#0f3a20] outline-none focus-visible:outline-none placeholder:text-[#0f3a20]/40"
                  />
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((o) => !o)}
                    aria-label="Toggle ticker list"
                    aria-expanded={dropdownOpen}
                    className="flex h-10 w-9 shrink-0 items-center justify-center whitespace-nowrap text-[#0f3a20]/60 hover:text-[#0f3a20]"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        dropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {dropdownOpen && (
                  <ul
                    role="listbox"
                    aria-label="Preset tickers"
                    className="absolute left-0 top-full z-30 mt-2 w-full overflow-hidden rounded-2xl border border-[#0f3a20]/12 bg-white py-1.5 shadow-lg"
                  >
                    {PRESET_TICKERS.map((item) => (
                      <li key={item}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={ticker === item}
                          onClick={() => {
                            setTicker(item);
                            setDropdownOpen(false);
                          }}
                          className={`font-num flex w-full items-center justify-between whitespace-nowrap px-4 py-2 text-left text-xs font-semibold transition ${
                            ticker === item
                              ? 'bg-[#eaf4ec] text-[#0f3a20]'
                              : 'text-[#0f3a20]/75 hover:bg-[#f4faf5]'
                          }`}
                        >
                          {item}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 2. Question Input + Small Ask Button */}
              <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[#0f3a20]/15 bg-white p-1.5 pl-4 shadow-sm transition focus-within:border-[#1f6b3a] focus-within:ring-2 focus-within:ring-[#1f6b3a]/25">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Ask the AI trading analyst"
                  placeholder="Ask about price action, RSI, or sentiment..."
                  className="w-full bg-transparent text-sm text-[#0f3a20] outline-none focus-visible:outline-none placeholder:text-[#0f3a20]/45"
                />
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  aria-label="Ask analyst"
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#1f6b3a] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0f3a20] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask
                </button>
              </div>
            </form>

            {/* Large, Airy Typewriter Response Area */}
            <div aria-live="polite" className="min-h-[190px] py-2">
              {loading ? (
                <div className="flex flex-col gap-3 py-4">
                  <p className="text-lg font-medium text-[#0f3a20]/80">
                    Analyzing price action, RSI(14), and news sentiment
                    <span
                      aria-hidden="true"
                      className="ml-1.5 inline-block h-5 w-2.5 translate-y-0.5 animate-pulse bg-[#1f6b3a]"
                    />
                  </p>
                </div>
              ) : analysis ? (
                <div className="flex flex-col gap-4">
                  {/* Decision & Key Metrics */}
                  <div className="flex flex-wrap items-center gap-3">
                    {analysis.decision && (
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-bold tracking-wider ${decisionBadgeClass}`}
                      >
                        {analysis.decision}
                      </span>
                    )}
                    {analysis.current_price !== null && (
                      <span className="font-num rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-[#0f3a20]">
                        Price ${analysis.current_price.toFixed(2)}
                      </span>
                    )}
                    {analysis.rsi !== null && (
                      <span className="font-num rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-[#0f3a20]/85">
                        RSI(14) {analysis.rsi.toFixed(1)}
                      </span>
                    )}
                    {analysis.news_sentiment && (
                      <span
                        className={`rounded-full bg-white/80 px-3 py-1 text-xs font-semibold ${sentimentClass}`}
                      >
                        News: {analysis.news_sentiment}
                      </span>
                    )}
                  </div>

                  {/* Signal Values & Threshold Cutoffs */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {analysis.rsi !== null && (
                      <div className="rounded-2xl border border-[#0f3a20]/10 bg-white/75 px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#3d6a4b]">
                          <span>RSI(14)</span>
                          <span className="font-num text-[#0f3a20]">
                            {analysis.rsi.toFixed(1)}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-[#0f3a20]">
                          {analysis.rsi_zone ||
                            (analysis.rsi > 70
                              ? 'Overbought (>70)'
                              : analysis.rsi < 30
                                ? 'Oversold (<30)'
                                : 'Normal (30–70)')}
                        </div>
                        <div className="font-num mt-0.5 text-[10px] text-[#5a8266]">
                          Cutoff: &lt;30 Buy · 30–70 Normal · &gt;70 Sell/Hold
                        </div>
                      </div>
                    )}

                    {(analysis.sma_50 != null || analysis.sma_200 != null || analysis.sma_signal) && (
                      <div className="rounded-2xl border border-[#0f3a20]/10 bg-white/75 px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#3d6a4b]">
                          <span>SMA 50 / 200</span>
                          <span className="font-num text-[#0f3a20]">
                            {analysis.sma_50 ? `$${analysis.sma_50.toFixed(0)}` : '—'} /{' '}
                            {analysis.sma_200 ? `$${analysis.sma_200.toFixed(0)}` : '—'}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-[#0f3a20]">
                          {analysis.sma_signal || 'Trend'}
                        </div>
                        <div className="font-num mt-0.5 text-[10px] text-[#5a8266]">
                          Cutoff: 50d &gt; 200d = Golden Cross
                        </div>
                      </div>
                    )}

                    {analysis.news_sentiment && (
                      <div className="rounded-2xl border border-[#0f3a20]/10 bg-white/75 px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#3d6a4b]">
                          <span>News (7d)</span>
                          <span className={`font-bold ${sentimentClass}`}>
                            {analysis.news_sentiment}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-[#0f3a20]">
                          {analysis.news_sentiment === 'Positive'
                            ? 'Supports Entry'
                            : analysis.news_sentiment === 'Negative'
                              ? 'Risk Caution'
                              : 'Neutral Catalyst'}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#5a8266]">
                          Rule: Negative overrides BUY → HOLD/SELL
                        </div>
                      </div>
                    )}
                  </div>

                  {analysis.decision_rule && (
                    <p className="rounded-xl bg-[#d3ead8]/70 px-3.5 py-2 text-xs font-semibold text-[#0f3a20]">
                      {analysis.decision_rule}
                    </p>
                  )}

                  {/* Airy Typewriter Rationale */}
                  <p className="max-w-2xl text-base leading-relaxed text-[#0f3a20] sm:text-lg">
                    {typedRationale}
                    {(isTyping || isSpeaking) && (
                      <span
                        aria-hidden="true"
                        className="ml-1.5 inline-block h-5 w-2.5 translate-y-0.5 animate-pulse bg-[#1f6b3a]"
                      />
                    )}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col justify-center py-6">
                  <p className="max-w-xl text-base leading-relaxed text-[#0f3a20]/70 sm:text-lg">
                    Select a ticker and ask a question for a live technical and sentiment read
                    <span
                      aria-hidden="true"
                      className="ml-1.5 inline-block h-5 w-2.5 translate-y-0.5 animate-pulse bg-[#1f6b3a]/60"
                    />
                  </p>
                </div>
              )}
            </div>

            {/* Execute Paper Trade */}
            <form
              onSubmit={handlePlaceOrder}
              className="flex flex-col gap-3.5 rounded-2xl border border-[#0f3a20]/12 bg-white/85 p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0f3a20]/75">
                  Execute Paper Trade ·{' '}
                  <span className="font-num text-[#0f3a20]">
                    {(analysis?.ticker || ticker || 'NVDA').toUpperCase()}
                  </span>
                </span>

                {orderStatus && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f6b3a]">
                    <CheckCircle2 className="h-4 w-4" />
                    {orderStatus}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* BUY / SELL Toggle */}
                <div
                  role="group"
                  aria-label="Order side"
                  className="inline-flex rounded-xl border border-[#0f3a20]/12 bg-[#eaf4ec] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setOrderSide('buy')}
                    className={`whitespace-nowrap rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                      orderSide === 'buy'
                        ? 'bg-[#1f6b3a] text-white shadow-sm'
                        : 'text-[#0f3a20]/70 hover:text-[#0f3a20]'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderSide('sell')}
                    className={`whitespace-nowrap rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                      orderSide === 'sell'
                        ? 'bg-[#be123c] text-white shadow-sm'
                        : 'text-[#0f3a20]/70 hover:text-[#0f3a20]'
                    }`}
                  >
                    SELL
                  </button>
                </div>

                {/* Shares Input */}
                <label className="flex items-center gap-2 rounded-xl border border-[#0f3a20]/15 bg-white px-3.5 py-2">
                  <span className="text-xs font-medium text-[#0f3a20]/70">Shares</span>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    aria-label="Number of shares"
                    className="font-num w-20 bg-transparent text-sm font-bold text-[#0f3a20] outline-none"
                  />
                </label>

                {/* Place Order Button */}
                <button
                  type="submit"
                  disabled={submittingOrder || Number(shares) <= 0}
                  className="ml-auto inline-flex items-center justify-center whitespace-nowrap rounded-xl bg-[#0f3a20] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1f6b3a] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submittingOrder ? 'Placing...' : 'Place Order'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Large 3D Retro CRT TV Assistant */}
          <div className="flex items-center justify-center lg:col-span-5">
            <div className="w-full max-w-[460px] lg:scale-105">
              <RetroTvAgent
                state={tvState}
                muted={muted}
                onToggleMute={handleToggleMute}
                onReplay={handleReplay}
                canReplay={Boolean(analysis)}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
