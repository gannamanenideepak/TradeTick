import { useState } from 'react';
import type { Holding } from '../types';

interface CurvePoint {
  label: string;
  value: number;
  secondary?: number;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function SmoothAreaChart({
  data,
  height = 220,
  primaryLabel = 'Portfolio',
  secondaryLabel,
}: {
  data: CurvePoint[];
  height?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number>(Math.max(data.length - 1, 0));
  const width = 680;
  const padX = 24;
  const padTop = 34;
  const padBot = 28;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBot;

  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-[#5a8266]">
        No equity data yet
      </div>
    );
  }

  const allVals = data.flatMap((d) =>
    d.secondary !== undefined ? [d.value, d.secondary] : [d.value]
  );
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(maxVal - minVal, 1);

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => ({
      x: padX + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW),
      y: padTop + innerH - ((v - minVal) / span) * innerH,
    }));

  const primaryPts = toCoords(data.map((d) => d.value));
  const secondaryPts =
    data[0].secondary !== undefined
      ? toCoords(data.map((d) => d.secondary ?? d.value))
      : null;

  const linePath = buildSmoothPath(primaryPts);
  const areaPath = `${linePath} L ${primaryPts[primaryPts.length - 1].x.toFixed(1)} ${(
    padTop + innerH
  ).toFixed(1)} L ${primaryPts[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

  const safeIdx = Math.min(activeIdx, data.length - 1);
  const activePt = primaryPts[safeIdx];
  const activeData = data[safeIdx];

  return (
    <div className="w-full select-none">
      <div className="mb-2 flex items-center justify-between text-xs text-[#3d6a4b]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0f3a20]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1f6b3a]" />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5a8266]" />
              {secondaryLabel}
            </span>
          )}
        </div>
        <span className="font-num text-[#5a8266]">{activeData.label}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={`${primaryLabel} performance chart`}
      >
        <defs>
          <linearGradient id="veloceAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2f8a4c" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#2f8a4c" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {secondaryPts && (
          <path
            d={buildSmoothPath(secondaryPts)}
            fill="none"
            stroke="#5a8266"
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
        )}

        <path d={areaPath} fill="url(#veloceAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#1f6b3a"
          strokeWidth="2.75"
          strokeLinecap="round"
        />

        {/* Vertical pin line */}
        <line
          x1={activePt.x}
          y1={activePt.y}
          x2={activePt.x}
          y2={padTop + innerH}
          stroke="#1f6b3a"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />

        {/* Active point */}
        <circle cx={activePt.x} cy={activePt.y} r="7" fill="#1f6b3a" fillOpacity="0.16" />
        <circle
          cx={activePt.x}
          cy={activePt.y}
          r="4.5"
          fill="#ffffff"
          stroke="#1f6b3a"
          strokeWidth="2.5"
        />

        {/* Floating value pill */}
        <g transform={`translate(${Math.min(Math.max(activePt.x, 54), width - 54)}, ${Math.max(activePt.y - 16, 16)})`}>
          <rect
            x="-46"
            y="-14"
            width="92"
            height="22"
            rx="11"
            fill="#ffffff"
            stroke="rgba(15, 58, 32, 0.22)"
          />
          <text
            x="0"
            y="1"
            textAnchor="middle"
            className="font-num fill-[#0f3a20] text-[11px] font-semibold"
          >
            ${activeData.value.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </text>
        </g>

        {/* Interactive hover hit zones */}
        {primaryPts.map((pt, i) => (
          <rect
            key={i}
            x={pt.x - innerW / Math.max(data.length * 2, 2)}
            y={0}
            width={innerW / Math.max(data.length, 1)}
            height={height}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setActiveIdx(i)}
            onClick={() => setActiveIdx(i)}
          />
        ))}
      </svg>
    </div>
  );
}

const DONUT_COLORS = ['#1f6b3a', '#2f8a4c', '#66b57e', '#be123c', '#d97706'];

export function AllocationDonut({ holdings }: { holdings: Holding[] }) {
  if (holdings.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-[#5a8266]">
        No active positions
      </div>
    );
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#eaf4ec"
            strokeWidth="22"
          />
          {holdings.map((h, i) => {
            const pct = Math.max(h.allocation_pct, 2);
            const dash = (pct / 100) * circumference;
            const seg = (
              <circle
                key={h.ticker}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                strokeWidth="22"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
              />
            );
            offset += dash;
            return seg;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-[#5a8266]">Holdings</span>
          <span className="font-num text-lg font-bold text-[#0f3a20]">
            {holdings.length}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2.5">
        {holdings.map((h, i) => (
          <li key={h.ticker} className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
              />
              <span className="font-semibold text-[#0f3a20]">{h.ticker}</span>
            </div>
            <span className="font-num font-medium text-[#3d6a4b]">
              {h.allocation_pct.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
