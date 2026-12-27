import { useState } from 'react';
import { BarChart3, Bot, LayoutDashboard, ReceiptText } from 'lucide-react';

export type NavTab = 'portfolio' | 'analyst' | 'backtest' | 'ledger';

interface DockItem {
  key: NavTab;
  label: string;
  title: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}

const DOCK_ITEMS: DockItem[] = [
  {
    key: 'portfolio',
    label: 'Portfolio',
    title: 'YOUR WEALTH',
    subtitle: 'Holdings & live P&L',
    icon: LayoutDashboard,
  },
  {
    key: 'analyst',
    label: 'AI Agent',
    title: 'ASK THE TV',
    subtitle: 'Voice market signals',
    icon: Bot,
  },
  {
    key: 'backtest',
    label: 'Backtest',
    title: 'BEAT MARKET',
    subtitle: 'Alpha & Sharpe proof',
    icon: BarChart3,
  },
  {
    key: 'ledger',
    label: 'Ledger',
    title: 'EVERY TRADE',
    subtitle: 'FIFO timings & stats',
    icon: ReceiptText,
  },
];

export interface FloatingDockProps {
  showLanding: boolean;
  activeTab: NavTab;
  visible: boolean;
  onGoHome: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function FloatingDock({
  showLanding,
  activeTab,
  visible,
  onGoHome,
  onNavigate,
}: FloatingDockProps) {
  const [hoveredTab, setHoveredTab] = useState<NavTab | null>(null);

  return (
    <>
      {/* Standalone permanently pinned brand pill */}
      <button
        type="button"
        onClick={() => {
          setHoveredTab(null);
          onGoHome();
        }}
        aria-label="TradeTick Home"
        className="fixed left-5 top-4 z-40 inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-[rgba(15,58,32,0.12)] bg-[rgba(234,244,236,0.88)] py-2 pl-3 pr-4 text-sm font-semibold text-[#0f3a20] shadow-[0_4px_20px_rgba(15,58,32,0.1)] backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f6b3a]"
      >
        <span
          className="font-display grid h-7 w-7 place-items-center rounded-full bg-[#1f6b3a] text-[15px] text-white"
          aria-hidden="true"
        >
          $
        </span>
        <span>TradeTick</span>
      </button>

      {/* iPhone-style 4-button Floating Dock */}
      <nav
        aria-label="Primary Dock"
        className={`fixed bottom-5 left-1/2 z-40 -translate-x-1/2 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-8 opacity-0'
        }`}
      >
        <div className="flex items-center gap-2 rounded-full border border-[rgba(15,58,32,0.14)] bg-[rgba(234,244,236,0.88)] p-2 shadow-[0_14px_40px_rgba(15,58,32,0.18)] backdrop-blur-xl">
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !showLanding && activeTab === item.key;
            const isHovered = hoveredTab === item.key;

            return (
              <div
                key={item.key}
                className="relative"
                onMouseEnter={() => setHoveredTab(item.key)}
                onMouseLeave={() => setHoveredTab((prev) => (prev === item.key ? null : prev))}
              >
                {/* Single active hover card — never overlaps neighbors */}
                <div
                  role="tooltip"
                  aria-hidden={!isHovered}
                  style={{ isolation: 'isolate' }}
                  className={`pointer-events-none absolute bottom-full left-1/2 mb-3.5 w-max min-w-[152px] -translate-x-1/2 rounded-2xl border border-[rgba(15,58,32,0.14)] bg-[#0f3a20] px-4 py-2.5 text-center shadow-[0_16px_32px_rgba(15,58,32,0.28)] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isHovered
                      ? 'translate-y-0 scale-100 opacity-100'
                      : 'translate-y-2 scale-95 opacity-0'
                  }`}
                >
                  <div className="font-display text-lg leading-none tracking-wide text-[#eaf4ec]">
                    {item.title}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#cbe5d2]">
                    {item.subtitle}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setHoveredTab(null);
                    onNavigate(item.key);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-semibold transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f6b3a] sm:text-sm ${
                    isActive
                      ? 'bg-[#1f6b3a] text-white shadow-[0_6px_16px_rgba(31,107,58,0.28)]'
                      : 'bg-white/75 text-[#0f3a20] hover:bg-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      </nav>
    </>
  );
}
