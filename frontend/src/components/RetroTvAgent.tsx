import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';

export type TvAgentState = 'idle' | 'thinking' | 'speaking';

interface RetroTvAgentProps {
  state: TvAgentState;
  muted: boolean;
  onToggleMute: () => void;
  onReplay?: () => void;
  canReplay?: boolean;
}

const WAVE_BAR_PHASES = [0.2, 0.9, 1.5, 0.6, 1.9, 1.1, 0.4];

export function RetroTvAgent({
  state,
  muted,
  onToggleMute,
  onReplay,
  canReplay = false,
}: RetroTvAgentProps) {
  // Subtle resting angle so the 3D walnut top and side panels are immediately visible
  const targetRef = useRef({ x: -0.28, y: -0.18 });
  const currentRef = useRef({ x: -0.28, y: -0.18 });
  const [tilt, setTilt] = useState({ rx: 1.5, ry: -4, eyeX: -2, eyeY: -1 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [scanOffset, setScanOffset] = useState(0);
  const [waveHeights, setWaveHeights] = useState<number[]>(() =>
    WAVE_BAR_PHASES.map(() => 4)
  );

  // Global cursor tracking with smooth lerp interpolation
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      targetRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    };

    const handleMouseLeave = () => {
      targetRef.current = { x: -0.28, y: -0.18 };
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    let rafId = 0;
    const tick = () => {
      const curr = currentRef.current;
      const tgt = targetRef.current;
      const ease = 0.085;
      curr.x += (tgt.x - curr.x) * ease;
      curr.y += (tgt.y - curr.y) * ease;

      setTilt({
        ry: curr.x * 16,
        rx: -curr.y * 10,
        eyeX: curr.x * 8,
        eyeY: curr.y * 5,
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  // Natural blinking every 3-5 seconds
  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout>;
    let openTimeout: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 3000 + Math.random() * 2000;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        openTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 135);
      }, delay);
    };

    scheduleBlink();

    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(openTimeout);
    };
  }, []);

  // Thinking eye scan & speaking waveform animation
  useEffect(() => {
    if (state === 'idle') {
      setScanOffset(0);
      setWaveHeights(WAVE_BAR_PHASES.map(() => 4));
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const animate = (now: number) => {
      const t = (now - start) / 1000;

      if (state === 'thinking') {
        setScanOffset(Math.sin(t * 4.2) * 12);
      } else if (state === 'speaking') {
        setScanOffset(0);
        setWaveHeights(
          WAVE_BAR_PHASES.map((phase, idx) => {
            const centerWeight = idx === 3 ? 1.25 : idx === 2 || idx === 4 ? 1.0 : 0.72;
            const v =
              Math.abs(Math.sin(t * 11 + phase)) * 0.65 +
              Math.abs(Math.cos(t * 7.3 + phase * 1.4)) * 0.35;
            return Math.round((4 + v * 16 * centerWeight) * 10) / 10;
          })
        );
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [state]);

  const effectiveEyeX = state === 'thinking' ? scanOffset : tilt.eyeX;
  const effectiveEyeY = state === 'thinking' ? 0 : tilt.eyeY;

  const woodgrainTexture =
    'repeating-linear-gradient(90deg, #5c3a24 0px, #4b2d1b 4px, #68422a 7px, #3a2112 12px, #52331f 16px)';

  return (
    <div className="relative flex w-full flex-col items-center justify-center select-none py-4">
      {/* Voice & Replay Controls */}
      <div className="absolute right-2 top-0 z-30 flex items-center gap-2">
        {canReplay && onReplay && (
          <button
            type="button"
            onClick={onReplay}
            aria-label="Replay spoken analysis"
            title="Replay voice"
            className="inline-flex h-9 w-9 items-center justify-center whitespace-nowrap rounded-full border border-[#0f3a20]/15 bg-white/80 text-[#0f3a20] shadow-sm backdrop-blur-sm transition hover:bg-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute voice' : 'Mute voice'}
          title={muted ? 'Unmute voice' : 'Mute voice'}
          className="inline-flex h-9 w-9 items-center justify-center whitespace-nowrap rounded-full border border-[#0f3a20]/15 bg-white/80 text-[#0f3a20] shadow-sm backdrop-blur-sm transition hover:bg-white"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Perspective Stage */}
      <div
        className="relative flex flex-col items-center"
        style={{ perspective: '1050px' }}
      >
        {/* 3D TV Head Assembly */}
        <div
          className="relative flex flex-col items-center"
          style={{
            transform: `rotateY(${tilt.ry.toFixed(2)}deg) rotateX(${tilt.rx.toFixed(2)}deg)`,
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          {/* Chrome Rabbit-Ear Antennas */}
          <div
            className="relative z-10 flex h-20 w-48 items-end justify-center"
            style={{
              transform: 'translateZ(-10px)',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Left telescoping chrome rod */}
            <div
              className="relative h-[74px] w-[3.5px] origin-bottom -rotate-[27deg] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, #6b7280 0%, #f9fafb 42%, #d1d5db 68%, #4b5563 100%)',
                boxShadow: '1px 3px 6px rgba(0,0,0,0.25)',
              }}
            >
              <span
                className="absolute -left-[3.5px] -top-2 h-3 w-3 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 32% 32%, #ffffff 0%, #d1d5db 48%, #4b5563 100%)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.25)',
                }}
              />
            </div>

            {/* Domed black antenna base */}
            <div
              className="mx-1 h-4 w-14 rounded-t-full border border-black/40"
              style={{
                background:
                  'radial-gradient(circle at 50% 20%, #4b5563 0%, #27272a 60%, #141416 100%)',
                boxShadow: '0 2px 4px rgba(0,0,0,0.35)',
              }}
            />

            {/* Right telescoping chrome rod */}
            <div
              className="relative h-[74px] w-[3.5px] origin-bottom rotate-[27deg] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, #6b7280 0%, #f9fafb 42%, #d1d5db 68%, #4b5563 100%)',
                boxShadow: '-1px 3px 6px rgba(0,0,0,0.25)',
              }}
            >
              <span
                className="absolute -left-[3.5px] -top-2 h-3 w-3 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 32% 32%, #ffffff 0%, #d1d5db 48%, #4b5563 100%)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.25)',
                }}
              />
            </div>
          </div>

          {/* True 3D TV Cabinet Box */}
          <div
            className="retro-tv-box relative"
            style={{
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Top Walnut Woodgrain Face (rotateX(90deg)) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[3px] right-[3px] rounded-sm border border-[#2a170c]/60"
              style={{
                top: '50%',
                height: 'var(--tv-d)',
                marginTop: 'calc(var(--tv-d) / -2)',
                transform: 'rotateX(90deg) translateZ(calc(var(--tv-h) / 2 - 2px))',
                backgroundImage: `${woodgrainTexture}, linear-gradient(180deg, rgba(255,220,185,0.16) 0%, rgba(0,0,0,0.25) 100%)`,
                backgroundBlendMode: 'overlay, normal',
                boxShadow: 'inset 0 1px 0 rgba(255,230,200,0.22)',
              }}
            />

            {/* Bottom Walnut Woodgrain Face (rotateX(-90deg)) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[3px] right-[3px] rounded-sm border border-[#221208]/70"
              style={{
                top: '50%',
                height: 'var(--tv-d)',
                marginTop: 'calc(var(--tv-d) / -2)',
                transform: 'rotateX(-90deg) translateZ(calc(var(--tv-h) / 2 - 2px))',
                background: '#2b180d',
              }}
            />

            {/* Left Walnut Woodgrain Side Panel (rotateY(-90deg)) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[3px] bottom-[3px] rounded-sm border border-[#2a170c]/60"
              style={{
                left: '50%',
                width: 'var(--tv-d)',
                marginLeft: 'calc(var(--tv-d) / -2)',
                transform: 'rotateY(-90deg) translateZ(calc(var(--tv-w) / 2 - 2px))',
                backgroundImage: `${woodgrainTexture}, linear-gradient(90deg, rgba(0,0,0,0.35) 0%, rgba(255,215,175,0.12) 85%, rgba(255,235,210,0.24) 100%)`,
                backgroundBlendMode: 'overlay, normal',
                boxShadow: 'inset -2px 0 8px rgba(0,0,0,0.35)',
              }}
            />

            {/* Right Walnut Woodgrain Side Panel (rotateY(90deg)) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[3px] bottom-[3px] rounded-sm border border-[#2a170c]/60"
              style={{
                left: '50%',
                width: 'var(--tv-d)',
                marginLeft: 'calc(var(--tv-d) / -2)',
                transform: 'rotateY(90deg) translateZ(calc(var(--tv-w) / 2 - 2px))',
                backgroundImage: `${woodgrainTexture}, linear-gradient(270deg, rgba(0,0,0,0.35) 0%, rgba(255,215,175,0.12) 85%, rgba(255,235,210,0.24) 100%)`,
                backgroundBlendMode: 'overlay, normal',
                boxShadow: 'inset 2px 0 8px rgba(0,0,0,0.35)',
              }}
            />

            {/* Back Cabinet Plate */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[2px] rounded-[20px] bg-[#2a170c]"
              style={{
                transform: 'rotateY(180deg) translateZ(calc(var(--tv-d) / 2))',
              }}
            />

            {/* Front Molded Cream Bezel (#edeae2) */}
            <div
              className="relative flex h-full w-full items-center gap-3.5 rounded-[26px] border border-[#cfc8ba] p-4"
              style={{
                transform: 'translateZ(calc(var(--tv-d) / 2))',
                background:
                  'radial-gradient(circle at 30% 20%, #f7f5ef 0%, #edeae2 52%, #dcd5c8 100%)',
                boxShadow:
                  'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -4px 10px rgba(0,0,0,0.12), 0 18px 34px -14px rgba(15, 58, 32, 0.35)',
              }}
            >
              {/* Inner Molded Bezel Groove */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[6px] rounded-[21px] border border-black/[0.06]"
                style={{
                  boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.75)',
                }}
              />

              {/* Recessed Dark CRT Glass Screen */}
              <div
                className="relative flex h-full flex-1 flex-col items-center justify-center overflow-hidden rounded-[20px] border-[4px] border-[#1f2220]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 44%, #353736 0%, #2a2d2b 62%, #202321 100%)',
                  boxShadow:
                    'inset 0 12px 24px rgba(0,0,0,0.75), inset 0 -6px 14px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.65)',
                }}
              >
                {/* Diagonal CRT Glass Reflection Sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(128deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.03) 34%, transparent 52%)',
                  }}
                />

                {/* Top Curved Specular Highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-4 top-2 h-8 rounded-t-[14px]"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0) 100%)',
                  }}
                />

                {/* Subtle Phosphor Scanlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.42) 2px, rgba(0,0,0,0.42) 4px)',
                  }}
                />

                {/* Glowing Amber Eyes (#f4b254) */}
                <div
                  className="relative z-10 flex items-center gap-8 transition-transform duration-75"
                  style={{
                    transform: `translate(${effectiveEyeX.toFixed(1)}px, ${effectiveEyeY.toFixed(1)}px)`,
                  }}
                >
                  {[0, 1].map((eyeIdx) => (
                    <div
                      key={eyeIdx}
                      className={`w-[24px] rounded-[8px] transition-all duration-100 ${
                        state === 'thinking' ? 'animate-pulse' : ''
                      }`}
                      style={{
                        height: isBlinking ? '4px' : '36px',
                        backgroundColor: '#f4b254',
                        boxShadow:
                          state === 'idle'
                            ? '0 0 12px rgba(244, 178, 84, 0.8), 0 0 26px rgba(244, 178, 84, 0.42), inset 0 1px 2px rgba(255,248,225,0.9)'
                            : '0 0 16px rgba(244, 178, 84, 0.95), 0 0 34px rgba(244, 178, 84, 0.58), inset 0 1px 2px rgba(255,248,225,0.95)',
                      }}
                    />
                  ))}
                </div>

                {/* Speaking Waveform Mouth */}
                {state === 'speaking' && (
                  <div
                    aria-hidden="true"
                    className="relative z-10 mt-5 flex h-7 items-center justify-center gap-1.5"
                  >
                    {waveHeights.map((h, i) => (
                      <span
                        key={i}
                        className="w-1.5 rounded-full"
                        style={{
                          height: `${h}px`,
                          backgroundColor: '#f4b254',
                          boxShadow:
                            '0 0 10px rgba(244, 178, 84, 0.9), 0 0 18px rgba(244, 178, 84, 0.45)',
                        }}
                      />
                    ))}
                  </div>
                )}

                {/* Thinking Scan Progress Bar */}
                {state === 'thinking' && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-5 bottom-3.5 z-10 h-1.5 overflow-hidden rounded-full bg-[#f4b254]/20"
                  >
                    <div
                      className="h-full w-1/2 rounded-full bg-[#f4b254]"
                      style={{
                        boxShadow: '0 0 10px rgba(244, 178, 84, 0.95)',
                        animation: 'crtScanBar 1.05s ease-in-out infinite alternate',
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Right Physical Control Column */}
              <div className="relative z-10 flex h-full w-14 flex-col items-center justify-between py-2">
                {/* Two Extruded Cylindrical Rotary Knobs */}
                <div className="flex flex-col items-center gap-3">
                  {[0, 1].map((dialIdx) => (
                    <div
                      key={dialIdx}
                      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#22130b]"
                      style={{
                        background:
                          'radial-gradient(circle at 32% 28%, #6b4730 0%, #3d2618 60%, #1e110a 100%)',
                        boxShadow:
                          '0 4px 7px rgba(0,0,0,0.34), 0 1px 0 rgba(255,255,255,0.5), inset 0 1px 2px rgba(255,235,215,0.22)',
                        transform: `rotate(${
                          dialIdx === 0 ? (state === 'thinking' ? 42 : -28) : 32
                        }deg)`,
                        transition: 'transform 350ms ease',
                      }}
                    >
                      <span className="h-3.5 w-0.5 -translate-y-2 rounded-full bg-white/90 shadow-sm" />
                    </div>
                  ))}
                </div>

                {/* 6 Recessed Speaker Grille Slats */}
                <div className="flex w-10 flex-col gap-1.5" aria-hidden="true">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-[3.5px] w-full rounded-full bg-[#35312c]"
                      style={{
                        boxShadow:
                          'inset 0 1.5px 2px rgba(0,0,0,0.75), 0 1px 0 rgba(255,255,255,0.65)',
                      }}
                    />
                  ))}
                </div>

                {/* Warm Glowing Amber Power LED */}
                <div className="flex items-center justify-center pt-0.5">
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 rounded-full border border-[#7c4d12]/40 ${
                      state === 'thinking' ? 'animate-ping' : ''
                    }`}
                    style={{
                      backgroundColor: '#f4b254',
                      boxShadow:
                        '0 0 8px rgba(244, 178, 84, 0.95), 0 0 16px rgba(244, 178, 84, 0.55)',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Neck & Ribbed Coral-Terracotta Turtleneck (#c97b58) */}
          <div
            aria-hidden="true"
            className="relative z-[5] -mt-2 h-12 w-40 rounded-b-[22px] border-x border-b border-[#8e4b2f]/45"
            style={{
              transform: 'translateZ(8px)',
              background:
                'repeating-linear-gradient(90deg, #c97b58 0px, #c97b58 5px, #b05f3d 5px, #b05f3d 8px, #d88f6d 8px, #d88f6d 10px)',
              boxShadow:
                'inset 0 10px 14px rgba(32, 16, 8, 0.34), 0 10px 20px -8px rgba(15, 58, 32, 0.32)',
            }}
          />
        </div>

        {/* Hanging Curved Black Braided Cables */}
        <svg
          aria-hidden="true"
          viewBox="0 0 240 80"
          className="-mt-1 h-20 w-56 overflow-visible opacity-95"
          fill="none"
        >
          {/* Left braided cable */}
          <path
            d="M84 2 C76 30, 58 48, 66 78"
            stroke="#161918"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M84 2 C76 30, 58 48, 66 78"
            stroke="#4b524e"
            strokeWidth="1.6"
            strokeDasharray="3.5 3.5"
            strokeLinecap="round"
          />
          {/* Center braided cable */}
          <path
            d="M120 2 C124 32, 136 52, 130 80"
            stroke="#111413"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M120 2 C124 32, 136 52, 130 80"
            stroke="#545b57"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
          {/* Right braided cable */}
          <path
            d="M154 2 C164 28, 180 46, 172 78"
            stroke="#1a1e1c"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M154 2 C164 28, 180 46, 172 78"
            stroke="#464d49"
            strokeWidth="1.4"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <style>{`
        .retro-tv-box {
          --tv-w: 324px;
          --tv-h: 236px;
          --tv-d: 112px;
          width: var(--tv-w);
          height: var(--tv-h);
        }
        @media (min-width: 640px) {
          .retro-tv-box {
            --tv-w: 372px;
            --tv-h: 268px;
            --tv-d: 124px;
          }
        }
        @keyframes crtScanBar {
          0% { transform: translateX(-25%); }
          100% { transform: translateX(125%); }
        }
      `}</style>
    </div>
  );
}
