import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { fetchPortfolio, fetchTrades } from './api';
import { AnalystView } from './components/AnalystView';
import { BacktestView } from './components/BacktestView';
import FintechAppCashHeaderLiberty from './components/FintechAppCashHeaderLiberty';
import { FloatingDock, type NavTab } from './components/FloatingDock';
import { LedgerView } from './components/LedgerView';
import { PortfolioView } from './components/PortfolioView';
import type { PortfolioOverview, TradeRecord } from './types';

export function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [tab, setTab] = useState<NavTab>('portfolio');
  const [selectedTicker, setSelectedTicker] = useState<string | undefined>(undefined);
  const [portfolio, setPortfolio] = useState<PortfolioOverview | null>(null);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [isLandingScrolling, setIsLandingScrolling] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);

  const refreshData = useCallback(async () => {
    const [p, t] = await Promise.all([fetchPortfolio(), fetchTrades()]);
    setPortfolio(p);
    setTrades(t);
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Smooth GSAP GPU-composited entrance whenever view changes
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        showLanding ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.52,
          ease: 'expo.out',
          clearProps: 'transform,opacity',
        }
      );
    }, stageRef);
    return () => ctx.revert();
  }, [showLanding, tab]);

  const handleScrollStateChange = useCallback((scrolling: boolean) => {
    setIsLandingScrolling(scrolling);
  }, []);

  useEffect(() => {
    if (!showLanding) {
      setIsLandingScrolling(false);
      return;
    }
    const markScrolling = () => {
      setIsLandingScrolling(true);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        setIsLandingScrolling(false);
      }, 320);
    };
    window.addEventListener('wheel', markScrolling, { passive: true });
    window.addEventListener('touchmove', markScrolling, { passive: true });
    return () => {
      window.removeEventListener('wheel', markScrolling);
      window.removeEventListener('touchmove', markScrolling);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, [showLanding]);

  const switchView = useCallback(
    (applyChange: () => void) => {
      const el = stageRef.current;
      if (!el) {
        applyChange();
        return;
      }
      gsap.to(el, {
        opacity: 0,
        y: -10,
        scale: 0.985,
        duration: 0.2,
        ease: 'power2.in',
        onComplete: applyChange,
      });
    },
    []
  );

  const handleQuickAnalyze = (ticker: string) => {
    setSelectedTicker(ticker);
    switchView(() => {
      setTab('analyst');
      setShowLanding(false);
    });
  };

  return (
    <div className="min-h-svh bg-[#eaf4ec]">
      <FloatingDock
        showLanding={showLanding}
        activeTab={tab}
        visible={!showLanding || !isLandingScrolling}
        onGoHome={() => {
          if (!showLanding) switchView(() => setShowLanding(true));
        }}
        onNavigate={(nextTab) => {
          if (showLanding || tab !== nextTab) {
            switchView(() => {
              setTab(nextTab);
              setShowLanding(false);
            });
          }
        }}
      />

      <div ref={stageRef} style={{ isolation: 'isolate' }}>
        {showLanding ? (
          <div className="relative min-h-svh">
            <FintechAppCashHeaderLiberty
              onScrollStateChange={handleScrollStateChange}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-[1] opacity-30"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(31, 107, 58, 0.22) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />
          </div>
        ) : (
          <div className="min-h-svh">
            <main
              className={
                tab === 'analyst'
                  ? 'w-full px-4 pt-20 pb-28 sm:px-6'
                  : 'mx-auto max-w-6xl px-4 pt-20 pb-28 sm:px-6'
              }
            >
              {!portfolio ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" role="status" aria-busy="true">
                  <div className="h-64 animate-pulse rounded-3xl bg-white lg:col-span-5" />
                  <div className="h-64 animate-pulse rounded-3xl bg-white lg:col-span-7" />
                </div>
              ) : (
                <>
                  {tab === 'portfolio' && (
                    <PortfolioView
                      portfolio={portfolio}
                      trades={trades}
                      onQuickAnalyze={handleQuickAnalyze}
                    />
                  )}
                  {tab === 'analyst' && (
                    <AnalystView
                      initialTicker={selectedTicker}
                      onOrderPlaced={refreshData}
                    />
                  )}
                  {tab === 'backtest' && <BacktestView />}
                  {tab === 'ledger' && <LedgerView portfolio={portfolio} trades={trades} />}
                </>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
