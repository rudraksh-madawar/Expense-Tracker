import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type {
  AnalysisView,
  BudgetSettings,
  HistoryEntry,
  LoanChartMode,
  LoanRecord,
  MonthlyTotals,
  RadialSegment,
} from '../types/ledger';
import { SpendingAnalysisSection } from './SpendingAnalysisSection';
import { ScrollReveal } from './MotionPrimitives';
import { EMPTY_BUDGETS, computeSpendingInsights } from '../utils/spendingInsights';
import {
  buildIndividualSegments,
  buildLoanSegments,
  categoryColor,
  computeLoanSummary,
  computeMonthlySummary,
  fmt,
  fmtCompact,
  formatPct,
  groupEntriesByCategoryOrDesc,
  monthKey,
  monthLabelFromKey,
  round2,
  shiftMonthKey,
} from '../utils/ledgerLogic';

interface AnalysisPanelProps {
  history: HistoryEntry[];
  loans: LoanRecord[];
  monthlyArchive: Record<string, MonthlyTotals>;
  budgets?: BudgetSettings;
  expenseCategories?: string[];
  onUpdateBudgets: (next: BudgetSettings) => void;
}

type BreakdownMode = 'each' | 'category';

function formatSubEntryMeta(h: Extract<HistoryEntry, { type: 'in' | 'out' }>): string {
  const dateStr = new Date(h.ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  if (h.paidBy) return `${dateStr} · Paid by ${h.paidBy}`;
  if (h.breakdown.length === 1) return `${dateStr} · ${h.breakdown[0].label}`;
  if (h.breakdown.length > 1) return `${dateStr} · ${h.breakdown.length} modes`;
  return dateStr;
}

const INFOGRAPHIC_PALETTE = [
  { arc: '#089DA3', text: '#0B7D82', soft: 'rgba(8, 157, 163, 0.14)', letter: 'A' },
  { arc: '#A6B92E', text: '#6B7A14', soft: 'rgba(166, 185, 46, 0.16)', letter: 'B' },
  { arc: '#F7AC00', text: '#B57400', soft: 'rgba(247, 172, 0, 0.16)', letter: 'C' },
  { arc: '#EA580C', text: '#C2410C', soft: 'rgba(234, 88, 12, 0.14)', letter: 'D' },
  { arc: '#4F46E5', text: '#4338CA', soft: 'rgba(79, 70, 229, 0.14)', letter: 'E' },
  { arc: '#E11D48', text: '#BE123C', soft: 'rgba(225, 29, 72, 0.14)', letter: 'F' },
  { arc: '#7C3AED', text: '#6D28D9', soft: 'rgba(124, 58, 237, 0.14)', letter: 'G' },
  { arc: '#0284C7', text: '#0369A1', soft: 'rgba(2, 132, 199, 0.14)', letter: 'H' },
];

function getBadgeLabel(idx: number): string {
  if (idx < 26) return String.fromCharCode(65 + idx);
  return String(idx + 1);
}

function getInfographicPalette(idx: number, fallbackColor?: string) {
  if (idx < INFOGRAPHIC_PALETTE.length) return INFOGRAPHIC_PALETTE[idx];
  const color = fallbackColor || '#57534E';
  return {
    arc: color,
    text: color,
    soft: 'rgba(28, 25, 23, 0.1)',
    letter: getBadgeLabel(idx),
  };
}

const REFERENCE_RING_SPECS = [
  {
    r: 119,
    discR: 136,
    stroke: 22,
    anchorAngleDeg: 180, // 9 o'clock (left)
    badgeX: 221,
    badgeY: 192,
    lineToX: 158,
    lineToY: 84,
    cardStyle: { left: '0%', top: '0%', width: '30.5%' },
  },
  {
    r: 92,
    discR: 107,
    stroke: 22,
    anchorAngleDeg: 90, // 6 o'clock (bottom)
    badgeX: 350,
    badgeY: 294,
    lineToX: 468,
    lineToY: 364,
    cardStyle: { right: '0%', bottom: '0%', width: '33%' },
  },
  {
    r: 65,
    discR: 79,
    stroke: 22,
    anchorAngleDeg: 0, // 3 o'clock (right)
    badgeX: 425,
    badgeY: 192,
    lineToX: 540,
    lineToY: 84,
    cardStyle: { right: '0%', top: '0%', width: '30.5%' },
  },
];

// Spread extra badges around the circle so they never collide with A (180°), B (90°), C (0°)
const EXTRA_BADGE_ANGLES = [270, 135, 45, 315, 225, 112, 22, 292, 202, 158, 68, 338, 248];

interface ComputedRingSpec {
  r: number;
  discR: number;
  stroke: number;
  badgeR: number;
  anchorAngleDeg: number;
  badgeX: number;
  badgeY: number;
  lineToX?: number;
  lineToY?: number;
  cardStyle?: React.CSSProperties;
}

function buildRingSpecs(count: number, cx: number, cy: number): {
  specs: ComputedRingSpec[];
  hubR: number;
  outerDiscR: number;
} {
  if (count <= 3) {
    return {
      specs: REFERENCE_RING_SPECS.slice(0, count).map((s) => ({ ...s, badgeR: 14.5 })),
      hubR: 51,
      outerDiscR: 136,
    };
  }

  // Fit every expense as a distinct concentric stepped ring with clear visual separation
  const hubR = count <= 6 ? 48 : 44;
  const maxStep = count <= 5 ? 21 : count <= 7 ? 18 : 15;
  const minStep = count <= 10 ? 13 : 11;
  const available = 136 - (hubR + 12);
  const step = Math.max(minStep, Math.min(maxStep, available / count));
  const stroke = Math.max(8, Math.min(18, step * 0.78));
  const innerR = hubR + 8 + stroke / 2;
  const outerR = innerR + (count - 1) * step;
  const outerDiscR = outerR + stroke / 2 + 5;
  const badgeR = count <= 5 ? 12.5 : count <= 8 ? 10.5 : 9;

  // Order rings outermost (idx 0 = biggest expense A) to innermost (idx n-1)
  const specs: ComputedRingSpec[] = Array.from({ length: count }, (_, idx) => {
    const r = outerR - idx * step;
    const discR = r + stroke / 2 + 4;
    const anchorAngleDeg =
      idx === 0
        ? 180
        : idx === 1
          ? 90
          : idx === 2
            ? 0
            : EXTRA_BADGE_ANGLES[(idx - 3) % EXTRA_BADGE_ANGLES.length];
    const rad = (anchorAngleDeg * Math.PI) / 180;
    const badgeX = cx + Math.cos(rad) * r;
    const badgeY = cy + Math.sin(rad) * r;

    if (idx < 3) {
      const ref = REFERENCE_RING_SPECS[idx];
      return {
        r,
        discR,
        stroke,
        badgeR,
        anchorAngleDeg,
        badgeX,
        badgeY,
        lineToX: ref.lineToX,
        lineToY: ref.lineToY,
        cardStyle: ref.cardStyle,
      };
    }

    return {
      r,
      discR,
      stroke,
      badgeR,
      anchorAngleDeg,
      badgeX,
      badgeY,
    };
  });

  return { specs, hubR, outerDiscR };
}

const RadialGauge: React.FC<{
  segments: RadialSegment[];
  centerLabel: string;
  centerValue: number;
  expanded: boolean;
  onToggleExpand: () => void;
  allowCategoryDrilldown?: boolean;
  breakdownLabel?: string;
  fallbackEntryLabel?: string;
}> = ({
  segments,
  centerLabel,
  centerValue,
  expanded,
  onToggleExpand,
  allowCategoryDrilldown = false,
  breakdownLabel = 'breakdown',
  fallbackEntryLabel = 'Expense',
}) => {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);

  const toggleCategory = (key: string) => {
    setOpenCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Show EVERY segment (expense or category) directly on the concentric radial graph
  const cx = 350;
  const cy = 192;
  const { specs: ringSpecs, hubR, outerDiscR } = useMemo(
    () => buildRingSpecs(segments.length, cx, cy),
    [segments.length]
  );
  const topCallouts = segments.slice(0, 3);
  const extraCallouts = segments.slice(3);

  const chartKey = `${centerLabel}-${Math.round(centerValue)}-${segments
    .map((s) => `${s.key ?? s.name}:${Math.round(s.amt)}`)
    .join('|')}`;

  const focusedIdx = selectedIdx ?? hoveredIdx;
  const focusedSeg = focusedIdx !== null ? segments[focusedIdx] ?? null : null;
  const focusedPalette =
    focusedIdx !== null ? getInfographicPalette(focusedIdx, focusedSeg?.color) : null;

  useEffect(() => {
    setSelectedIdx(null);
    setHoveredIdx(null);
    setPopupOpen(false);
  }, [chartKey]);

  useEffect(() => {
    if (!popupOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popupOpen]);

  // Scale mobile SVG viewBox smoothly if many expenses expand outerDiscR past 142
  const mobileHalf = Math.max(156, Math.ceil(outerDiscR + 20));
  const mobileViewBox = `${cx - mobileHalf} ${cy - mobileHalf} ${mobileHalf * 2} ${mobileHalf * 2}`;
  const desktopPad = Math.max(0, Math.ceil(outerDiscR - 144));
  const desktopViewBox = `${-desktopPad} ${-desktopPad} ${700 + desktopPad * 2} ${410 + desktopPad * 2}`;

  const renderRingsSVG = (isMobile: boolean) => (
    <svg
      key={`${chartKey}-${isMobile ? 'm' : 'd'}`}
      viewBox={isMobile ? mobileViewBox : desktopViewBox}
      className={
        isMobile
          ? 'mx-auto block h-auto w-full max-w-[300px] overflow-visible'
          : 'block h-auto w-full overflow-visible'
      }
      role="img"
      aria-label={`${centerLabel} concentric radial chart showing all ${segments.length} items totaling ₹${fmt(centerValue)}`}
    >
      <defs>
        <filter id={`disc-shadow-${isMobile ? 'm' : 'd'}`} x="-25%" y="-25%" width="150%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#1C1917" floodOpacity="0.11" />
        </filter>
        <filter id={`hub-shadow-${isMobile ? 'm' : 'd'}`} x="-35%" y="-35%" width="170%" height="180%">
          <feDropShadow dx="0" dy="7" stdDeviation="8" floodColor="#1C1917" floodOpacity="0.14" />
        </filter>
        <filter id={`badge-shadow-${isMobile ? 'm' : 'd'}`} x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#1C1917" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* Dynamic stepped concentric white discs + colored arcs for EVERY segment */}
      {segments.map((seg, idx) => {
        const spec = ringSpecs[idx];
        const pal = getInfographicPalette(idx, seg.color);
        const circ = 2 * Math.PI * spec.r;
        const pctClamped = Math.min(100, Math.max(6, seg.pct));
        const arcLen = circ * (pctClamped / 100);
        const startAngleDeg = spec.anchorAngleDeg - (pctClamped * 3.6) / 2;
        const dimmed = focusedIdx !== null && focusedIdx !== idx;
        const delayBase = Math.min(idx * 65, 520);

        return (
          <React.Fragment key={`ring-${seg.key ?? seg.name}`}>
            <circle
              cx={cx}
              cy={cy}
              r={spec.discR}
              fill={idx === 0 ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.97)'}
              stroke="rgba(28,25,23,0.045)"
              strokeWidth="1"
              filter={`url(#disc-shadow-${isMobile ? 'm' : 'd'})`}
              className="infographic-disc"
              style={{ animationDelay: `${Math.min(idx * 45, 320)}ms` }}
            />
            <g
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              className="cursor-pointer"
            >
              <circle
                cx={cx}
                cy={cy}
                r={spec.r}
                fill="none"
                stroke="rgba(28,25,23,0.045)"
                strokeWidth={spec.stroke}
              />
              <g transform={`rotate(${startAngleDeg} ${cx} ${cy})`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={spec.r}
                  fill="none"
                  stroke={pal.arc}
                  strokeWidth={spec.stroke}
                  strokeLinecap="butt"
                  className="infographic-arc"
                  style={
                    {
                      '--arc-len': `${arcLen.toFixed(2)}px`,
                      '--arc-circ': `${circ.toFixed(2)}px`,
                      animationDelay: `${60 + delayBase}ms`,
                      opacity: dimmed ? 0.25 : 1,
                      filter: focusedIdx === idx ? `drop-shadow(0 0 8px ${pal.soft})` : 'none',
                    } as React.CSSProperties
                  }
                />
              </g>
            </g>
          </React.Fragment>
        );
      })}

      {/* Raised floating white center hub — click to pop open full expense info */}
      {!popupOpen && (
        <circle
          cx={cx}
          cy={cy}
          r={hubR + 1}
          fill="none"
          stroke={focusedPalette ? focusedPalette.arc : '#089DA3'}
          strokeWidth="1.6"
          className="infographic-hint-ring pointer-events-none"
        />
      )}
      <g
        role="button"
        tabIndex={0}
        aria-label={`View ${centerLabel} details popup`}
        aria-expanded={popupOpen}
        onClick={() => setPopupOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setPopupOpen(true);
          }
        }}
        className="infographic-hub cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
        style={{ outline: 'none', animationDelay: '180ms' }}
      >
        <circle
          cx={cx}
          cy={cy}
          r={hubR}
          fill="#FFFFFF"
          stroke={focusedPalette ? focusedPalette.arc : 'rgba(28,25,23,0.06)'}
          strokeWidth={focusedPalette ? 1.8 : 1}
          filter={`url(#hub-shadow-${isMobile ? 'm' : 'd'})`}
        />
        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill={focusedPalette ? focusedPalette.text : '#78716C'}
        >
          {focusedSeg
            ? focusedSeg.name.length > 11
              ? `${focusedSeg.name.slice(0, 10)}…`
              : focusedSeg.name
            : centerLabel}
        </text>
        <text
          x={cx}
          y={cy + 11}
          textAnchor="middle"
          fontSize={hubR < 46 ? '15' : '17'}
          fontWeight="700"
          fill="#1C1917"
          className="font-mono"
        >
          ₹{fmtCompact(focusedSeg ? focusedSeg.amt : centerValue)}
        </text>
        <text
          x={cx}
          y={cy + 26}
          textAnchor="middle"
          fontSize="9"
          fontWeight="600"
          fill={focusedPalette ? focusedPalette.text : '#78716C'}
          className={focusedSeg ? 'font-mono' : ''}
        >
          {focusedSeg ? formatPct(focusedSeg.pct) : 'Tap for info'}
        </text>
      </g>

      {/* Desktop thin gray connector lines & white-ringed colored anchor dots for A / B / C */}
      {!isMobile &&
        topCallouts.map((seg, idx) => {
          const spec = ringSpecs[idx];
          if (spec.lineToX === undefined || spec.lineToY === undefined) return null;
          const pal = getInfographicPalette(idx, seg.color);
          const isFocused = focusedIdx === idx;
          const dimmed = focusedIdx !== null && !isFocused;
          return (
            <g
              key={`line-${seg.key ?? seg.name}`}
              style={{ opacity: dimmed ? 0.25 : 1, transition: 'opacity 220ms ease' }}
              className="pointer-events-none"
            >
              <line
                x1={spec.badgeX}
                y1={spec.badgeY}
                x2={spec.lineToX}
                y2={spec.lineToY}
                pathLength={1}
                stroke={isFocused ? pal.arc : '#B8BEC4'}
                strokeWidth={isFocused ? 1.8 : 1.35}
                strokeLinecap="round"
                className="infographic-line"
                style={{ animationDelay: `${360 + idx * 110}ms` }}
              />
              <circle
                cx={spec.lineToX}
                cy={spec.lineToY}
                r={isFocused ? 6 : 5}
                fill={pal.arc}
                stroke="#FFFFFF"
                strokeWidth="2.2"
                className="infographic-badge"
                style={{ animationDelay: `${480 + idx * 110}ms` }}
              />
            </g>
          );
        })}

      {/* Floating circular white letter badges for EVERY segment (A, B, C, D, E, ...) */}
      {segments.map((seg, idx) => {
        const spec = ringSpecs[idx];
        const pal = getInfographicPalette(idx, seg.color);
        const dimmed = focusedIdx !== null && focusedIdx !== idx;
        const isFocused = focusedIdx === idx;
        const fontSize = spec.badgeR >= 14 ? 14 : spec.badgeR >= 12 ? 12 : spec.badgeR >= 10 ? 10 : 8.5;
        return (
          <g
            key={`badge-${seg.key ?? seg.name}`}
            role="button"
            tabIndex={0}
            aria-label={`Highlight ${seg.name}`}
            aria-pressed={selectedIdx === idx}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedIdx((prev) => (prev === idx ? null : idx));
              }
            }}
            className="infographic-badge cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
            style={{
              outline: 'none',
              animationDelay: `${Math.min(280 + idx * 75, 760)}ms`,
              opacity: dimmed ? 0.32 : 1,
              transform: isFocused ? 'scale(1.18)' : 'scale(1)',
            }}
          >
            <circle
              cx={spec.badgeX}
              cy={spec.badgeY}
              r={spec.badgeR}
              fill="#FFFFFF"
              stroke={isFocused ? pal.arc : 'rgba(28,25,23,0.1)'}
              strokeWidth={isFocused ? 2.1 : 1}
              filter={`url(#badge-shadow-${isMobile ? 'm' : 'd'})`}
            />
            <text
              x={spec.badgeX}
              y={spec.badgeY + fontSize * 0.35}
              textAnchor="middle"
              fontSize={fontSize}
              fontWeight="800"
              fill={pal.text}
            >
              {pal.letter}
            </text>
          </g>
        );
      })}
    </svg>
  );

  return (
    <div className="flex flex-col items-center">
      {/* Desktop / Tablet: reference infographic layout for A/B/C + interactive grid showing ALL remaining items */}
      <div className="hidden w-full max-w-[700px] sm:block">
        <div
          className="relative w-full"
          style={{ aspectRatio: '700 / 410' }}
        >
          {renderRingsSVG(false)}

          {topCallouts.map((seg, idx) => {
            const spec = ringSpecs[idx];
            const pal = getInfographicPalette(idx, seg.color);
            const isFocused = focusedIdx === idx;
            const dimmed = focusedIdx !== null && !isFocused;

            return (
              <button
                key={`card-${seg.key ?? seg.name}`}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                aria-pressed={selectedIdx === idx}
                className="infographic-card absolute rounded-2xl border bg-white/85 px-3.5 py-2.5 text-left backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                style={{
                  ...spec.cardStyle,
                  animationDelay: `${440 + idx * 110}ms`,
                  borderColor: isFocused ? pal.arc : 'rgba(255,255,255,0.9)',
                  boxShadow: isFocused
                    ? `0 12px 26px -6px ${pal.soft}, 0 2px 6px rgba(28,25,23,0.06)`
                    : '0 8px 22px -8px rgba(28,25,23,0.12), inset 0 1px 0 rgba(255,255,255,0.95)',
                  opacity: dimmed ? 0.45 : 1,
                  transform: isFocused ? 'translateY(-2px) scale(1.02)' : 'none',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="truncate text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: pal.text }}
                  >
                    {pal.letter} · {seg.name}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-sm font-bold text-[#1C1917]">₹{fmt(seg.amt)}</span>
                  <span className="text-[11px] font-semibold text-[#57534E]">
                    {formatPct(seg.pct)}
                  </span>
                </div>
                {seg.subtitle && (
                  <span className="mt-0.5 block truncate text-[10px] text-[#78716C]">
                    {seg.subtitle}
                  </span>
                )}
                {!seg.subtitle && seg.items && seg.items.length > 1 && (
                  <span className="mt-0.5 block text-[10px] text-[#78716C]">
                    {seg.items.length} entries
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* All additional expenses (D, E, F, ...) linked interactively to their concentric rings above */}
        {extraCallouts.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="px-1 text-[11px] font-medium text-[#78716C]">
              All {segments.length} items shown in chart
            </p>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
              {extraCallouts.map((seg, offsetIdx) => {
                const idx = offsetIdx + 3;
                const pal = getInfographicPalette(idx, seg.color);
                const isFocused = focusedIdx === idx;
                const dimmed = focusedIdx !== null && !isFocused;

                return (
                  <button
                    key={`card-extra-${seg.key ?? seg.name}`}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                    aria-pressed={selectedIdx === idx}
                    className="infographic-card flex flex-col rounded-2xl border bg-white/82 px-3.5 py-2.5 text-left backdrop-blur-md transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                    style={{
                      animationDelay: `${Math.min(540 + offsetIdx * 60, 880)}ms`,
                      borderColor: isFocused ? pal.arc : 'rgba(255,255,255,0.88)',
                      boxShadow: isFocused
                        ? `0 10px 22px -6px ${pal.soft}, 0 2px 6px rgba(28,25,23,0.05)`
                        : '0 6px 18px -8px rgba(28,25,23,0.1), inset 0 1px 0 rgba(255,255,255,0.92)',
                      opacity: dimmed ? 0.45 : 1,
                      transform: isFocused ? 'translateY(-1.5px) scale(1.015)' : 'none',
                    }}
                  >
                    <span
                      className="truncate text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: pal.text }}
                    >
                      {pal.letter} · {seg.name}
                    </span>
                    <div className="mt-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-sm font-bold text-[#1C1917]">₹{fmt(seg.amt)}</span>
                      <span className="text-[11px] font-semibold text-[#57534E]">
                        {formatPct(seg.pct)}
                      </span>
                    </div>
                    {(seg.subtitle || (seg.items && seg.items.length > 1)) && (
                      <span className="mt-0.5 block truncate text-[10px] text-[#78716C]">
                        {seg.subtitle ? seg.subtitle : `${seg.items!.length} entries`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Mobile: concentric 3D chart + stacked cards for EVERY expense */}
      <div className="w-full sm:hidden">
        {renderRingsSVG(true)}

        <div className="mt-4 space-y-2">
          {segments.map((seg, idx) => {
            const pal = getInfographicPalette(idx, seg.color);
            const isFocused = focusedIdx === idx;
            const dimmed = focusedIdx !== null && !isFocused;

            return (
              <button
                key={`mcard-${seg.key ?? seg.name}`}
                type="button"
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                aria-pressed={selectedIdx === idx}
                className="infographic-card flex w-full items-center justify-between gap-3 rounded-2xl border bg-white/82 px-3.5 py-2.5 text-left backdrop-blur-md"
                style={{
                  animationDelay: `${Math.min(360 + idx * 55, 760)}ms`,
                  borderColor: isFocused ? pal.arc : 'rgba(255,255,255,0.88)',
                  boxShadow: isFocused
                    ? `0 8px 20px -6px ${pal.soft}`
                    : '0 4px 14px -6px rgba(28,25,23,0.1)',
                  opacity: dimmed ? 0.55 : 1,
                }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold shadow-sm ring-1 ring-black/5"
                    style={{ color: pal.text }}
                  >
                    {pal.letter}
                  </span>
                  <span className="min-w-0">
                    <span
                      className="block truncate text-xs font-bold uppercase tracking-wide"
                      style={{ color: pal.text }}
                    >
                      {seg.name}
                    </span>
                    <span className="block truncate text-[11px] text-[#78716C]">
                      {seg.subtitle
                        ? seg.subtitle
                        : seg.items && seg.items.length > 1
                          ? `${seg.items.length} entries`
                          : `${formatPct(seg.pct)} of ${centerLabel.toLowerCase()}`}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right font-mono tabular-nums">
                  <span className="block text-xs font-bold text-[#1C1917]">₹{fmt(seg.amt)}</span>
                  <span className="block text-[10px] font-medium text-[#57534E]">
                    {formatPct(seg.pct)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Expense Info Pop-up triggered by clicking the center hub (portaled to body to escape card stacking context) */}
      {popupOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${centerLabel} details popup`}
          >
            <div
              className="animate-backdrop fixed inset-0 bg-[#1C1917]/35 backdrop-blur-sm"
              onClick={() => setPopupOpen(false)}
              aria-hidden="true"
            />
            <div className="infographic-popup-enter relative z-10 flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/85 bg-[#FAF8F5]/95 shadow-[0_28px_60px_-14px_rgba(28,25,23,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl">
              <div className="flex items-start justify-between gap-3 border-b border-[#1C1917]/[0.07] px-5 py-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                    {centerLabel} breakdown
                  </p>
                  <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
                    ₹{fmt(centerValue)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    {segments.length} {segments.length === 1 ? 'item' : 'items'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  aria-label="Close expense info popup"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#1C1917]/[0.08] bg-white/80 text-[#57534E] transition-colors hover:bg-white hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="flex-1 divide-y divide-[#1C1917]/[0.06] overflow-y-auto px-5 py-2 pb-4">
                {segments.map((seg, idx) => {
                  const pal = getInfographicPalette(idx, seg.color);
                  const dotColor = pal.arc;
                  const pctWidth = Math.max(3, Math.min(100, Math.round(seg.pct)));
                  return (
                    <li key={`pop-${seg.key ?? seg.name}`} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold shadow-sm"
                            style={{
                              color: pal.text,
                              boxShadow: `0 0 0 1.5px ${pal.arc}`,
                            }}
                          >
                            {pal.letter}
                          </span>
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[#1C1917]">
                              {seg.name}
                            </span>
                            <span className="block truncate text-[11px] text-[#78716C]">
                              {seg.subtitle
                                ? seg.subtitle
                                : seg.items && seg.items.length > 1
                                  ? `${seg.items.length} entries`
                                  : `${formatPct(seg.pct)} of total`}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <span className="block text-sm font-bold text-[#1C1917]">
                            ₹{fmt(seg.amt)}
                          </span>
                          <span
                            className="block text-[11px] font-semibold"
                            style={{ color: pal.text }}
                          >
                            {formatPct(seg.pct)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.06]">
                        <div
                          className="bar-fill h-full rounded-full"
                          style={{
                            width: `${pctWidth}%`,
                            backgroundColor: dotColor,
                            animationDelay: `${60 + Math.min(idx, 5) * 45}ms`,
                          }}
                        />
                      </div>

                      {allowCategoryDrilldown && seg.items && seg.items.length > 1 && (
                        <ul className="mt-2 ml-2 space-y-1 border-l border-[#1C1917]/[0.09] pl-3">
                          {seg.items.map((item) => {
                            const label =
                              item.desc?.trim() || item.category?.trim() || fallbackEntryLabel;
                            return (
                              <li
                                key={`pop-sub-${item.id}`}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="truncate text-[#57534E]">
                                  {label} · {formatSubEntryMeta(item)}
                                </span>
                                <span className="shrink-0 font-mono tabular-nums text-[#1C1917]">
                                  ₹{fmt(item.total)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>,
          document.body
        )}

      {/* Expandable full breakdown list (keeps every entry/category accessible) */}
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        aria-label={expanded ? `Hide ${breakdownLabel}` : `Show ${breakdownLabel}`}
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] transition-colors hover:text-[#1C1917]"
      >
        <span>
          {expanded ? 'Hide full breakdown' : 'Show full breakdown'} ({segments.length})
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <ul className="mt-4 w-full divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
          {segments.map((seg, idx) => {
            const segKey = seg.key ?? seg.name;
            const dotColor = getInfographicPalette(idx, seg.color).arc;
            const canDrill = allowCategoryDrilldown && !!seg.items && seg.items.length > 0;
            const isOpen = !!openCategories[segKey];

            if (canDrill) {
              return (
                <li key={segKey} className="py-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleCategory(segKey)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left text-sm transition-colors hover:bg-[#1C1917]/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[#1C1917]">{seg.name}</span>
                        {seg.items && seg.items.length > 1 && (
                          <span className="block text-[11px] text-[#78716C]">
                            {seg.items.length} entries
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums text-[#57534E]">
                      <span>
                        ₹{fmt(seg.amt)} · {formatPct(seg.pct)}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-[#78716C] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  {isOpen && seg.items && (
                    <ul className="mt-1.5 ml-2 space-y-1.5 border-l border-[#1C1917]/[0.1] pl-3.5">
                      {seg.items.map((item) => {
                        const itemPct = centerValue > 0 ? (item.total / centerValue) * 100 : 0;
                        const label =
                          item.desc?.trim() || item.category?.trim() || fallbackEntryLabel;
                        return (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-3 py-1 text-xs"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-[#44403C]">{label}</span>
                              <span className="block text-[11px] text-[#78716C]">
                                {formatSubEntryMeta(item)}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-[#57534E]">
                              ₹{fmt(item.total)} · {formatPct(itemPct)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }

            return (
              <li
                key={segKey}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[#1C1917]">{seg.name}</span>
                    {seg.subtitle && (
                      <span className="block truncate text-[11px] text-[#78716C]">
                        {seg.subtitle}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#57534E]">
                  ₹{fmt(seg.amt)} · {formatPct(seg.pct)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({
  history,
  loans,
  monthlyArchive,
  budgets,
  expenseCategories = [],
  onUpdateBudgets,
}) => {
  const currentMonthKey = monthKey(Date.now());
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [view, setView] = useState<AnalysisView>('spent');
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('each');
  const [loanMode, setLoanMode] = useState<LoanChartMode>('net');
  const [expanded, setExpanded] = useState(true);

  const outEntries = useMemo(
    () =>
      history.filter(
        (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
          h.type === 'out' && monthKey(h.ts) === selectedMonth
      ),
    [history, selectedMonth]
  );
  const inEntries = useMemo(
    () =>
      history.filter(
        (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
          h.type === 'in' && monthKey(h.ts) === selectedMonth
      ),
    [history, selectedMonth]
  );

  const totalOut = useMemo(
    () => round2(outEntries.reduce((sum, h) => sum + h.total, 0)),
    [outEntries]
  );
  const totalIn = useMemo(
    () => round2(inEntries.reduce((sum, h) => sum + h.total, 0)),
    [inEntries]
  );
  const loanSummary = useMemo(() => computeLoanSummary(loans), [loans]);

  const spentCategorySegments = useMemo<RadialSegment[]>(() => {
    const groups = groupEntriesByCategoryOrDesc(outEntries);
    return groups.map((g, i) => ({
      key: g.name,
      name: g.name,
      amt: g.total,
      color: categoryColor(i),
      pct: totalOut > 0 ? (g.total / totalOut) * 100 : 0,
      items: g.items,
    }));
  }, [outEntries, totalOut]);

  const spentEachSegments = useMemo(
    () => buildIndividualSegments(outEntries, 'Expense'),
    [outEntries]
  );

  const incomeCategorySegments = useMemo<RadialSegment[]>(() => {
    const groups = groupEntriesByCategoryOrDesc(inEntries);
    return groups.map((g, i) => ({
      key: g.name,
      name: g.name,
      amt: g.total,
      color: categoryColor(i),
      pct: totalIn > 0 ? (g.total / totalIn) * 100 : 0,
      items: g.items,
    }));
  }, [inEntries, totalIn]);

  const incomeEachSegments = useMemo(
    () => buildIndividualSegments(inEntries, 'Income'),
    [inEntries]
  );

  const spentSegments =
    breakdownMode === 'each' ? spentEachSegments : spentCategorySegments;
  const incomeSegments =
    breakdownMode === 'each' ? incomeEachSegments : incomeCategorySegments;

  const loanChart = useMemo(
    () => buildLoanSegments(loanSummary, loanMode),
    [loanSummary, loanMode]
  );

  const monthlySummary = useMemo(
    () => computeMonthlySummary(history, monthlyArchive),
    [history, monthlyArchive]
  );
  const maxMonthVal = useMemo(
    () => Math.max(1, ...monthlySummary.map((m) => Math.max(m.out, m.in))),
    [monthlySummary]
  );

  const resolvedBudgets = budgets ?? EMPTY_BUDGETS;
  const insights = useMemo(
    () => computeSpendingInsights(history, selectedMonth, resolvedBudgets),
    [history, selectedMonth, resolvedBudgets]
  );

  const isFutureBlocked = selectedMonth >= currentMonthKey;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Analysis
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {view === 'loan' ? 'Current open loans' : `${monthLabelFromKey(selectedMonth)} breakdown & trends`}
          </p>
        </div>

        {view !== 'loan' && (
          <div className="glass-pill-control flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setSelectedMonth((k) => shiftMonthKey(k, -1))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[116px] px-2 text-center text-xs font-medium text-[#1C1917] whitespace-nowrap">
              {monthLabelFromKey(selectedMonth)}
            </span>
            <button
              type="button"
              aria-label="Next month"
              disabled={isFutureBlocked}
              onClick={() => setSelectedMonth((k) => shiftMonthKey(k, 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917] disabled:opacity-30 disabled:hover:bg-transparent active:scale-95"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ScrollReveal>
        <section
          aria-label="Spending and loan analysis"
          className="surface-card rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1C1917]">Breakdown</h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                {view === 'loan' ? 'Open loan balances' : monthLabelFromKey(selectedMonth)}
              </p>
            </div>
          </div>

        {/* Selectable metric switcher */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={view === 'spent'}
            onClick={() => setView('spent')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'spent'
                ? 'border-rose-200/85 bg-rose-50/72 shadow-[0_4px_14px_rgba(225,29,72,0.1),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Spent</span>
            <span
              title={`₹${fmt(totalOut)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-rose-700 sm:text-base"
            >
              ₹{fmtCompact(totalOut)}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={view === 'received'}
            onClick={() => setView('received')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'received'
                ? 'border-emerald-200/85 bg-emerald-50/72 shadow-[0_4px_14px_rgba(5,150,105,0.1),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Received</span>
            <span
              title={`₹${fmt(totalIn)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-emerald-700 sm:text-base"
            >
              ₹{fmtCompact(totalIn)}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={view === 'loan'}
            onClick={() => setView('loan')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'loan'
                ? 'border-amber-200/85 bg-amber-50/75 shadow-[0_4px_14px_rgba(217,119,6,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Net loans</span>
            <span
              title={`Net ₹${fmt(loanSummary.netPosition)} · Owed ₹${fmt(loanSummary.owedToYou)} · You owe ₹${fmt(loanSummary.youOwe)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-amber-700 sm:text-base"
            >
              {loanSummary.netPosition < 0 ? '-' : ''}₹{fmtCompact(Math.abs(loanSummary.netPosition))}
            </span>
          </button>
        </div>

        {/* Loan reconciliation toggle eliminates gross-vs-net confusion */}
        {view === 'loan' && (
          <div className="mt-4 space-y-3 border-t border-[#1C1917]/[0.07] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] tabular-nums">
              <span>
                Owed to you <strong className="font-mono text-emerald-700">₹{fmt(loanSummary.owedToYou)}</strong>
              </span>
              <span aria-hidden="true" className="text-[#A8A29E]">·</span>
              <span>
                You owe <strong className="font-mono text-rose-700">₹{fmt(loanSummary.youOwe)}</strong>
              </span>
            </div>
            <div className="glass-segment grid grid-cols-3 gap-1 rounded-xl p-1">
              {(
                [
                  { id: 'net', label: 'Net position' },
                  { id: 'owed', label: 'Owed to you' },
                  { id: 'owe', label: 'You owe' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={loanMode === m.id}
                  onClick={() => setLoanMode(m.id)}
                  className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 ${
                    loanMode === m.id
                      ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Switch between every individual entry and grouped categories (never lumping small items into Other) */}
        {view !== 'loan' && (
          <div className="glass-segment mt-4 grid grid-cols-2 gap-1 rounded-xl p-1">
            <button
              type="button"
              aria-pressed={breakdownMode === 'each'}
              onClick={() => setBreakdownMode('each')}
              className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                breakdownMode === 'each'
                  ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {view === 'spent' ? 'Every expense' : 'Every entry'}
            </button>
            <button
              type="button"
              aria-pressed={breakdownMode === 'category'}
              onClick={() => setBreakdownMode('category')}
              className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                breakdownMode === 'category'
                  ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              By category
            </button>
          </div>
        )}

        <div className="mt-6">
          {view === 'spent' &&
            (spentSegments.length > 0 ? (
              <RadialGauge
                segments={spentSegments}
                centerLabel="Spent"
                centerValue={totalOut}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                allowCategoryDrilldown={breakdownMode === 'category'}
                breakdownLabel={
                  breakdownMode === 'each' ? 'expense breakdown' : 'category breakdown'
                }
                fallbackEntryLabel="Expense"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                No expenses logged in {monthLabelFromKey(selectedMonth)}.
              </p>
            ))}

          {view === 'received' &&
            (incomeSegments.length > 0 ? (
              <RadialGauge
                segments={incomeSegments}
                centerLabel="Received"
                centerValue={totalIn}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                allowCategoryDrilldown={breakdownMode === 'category'}
                breakdownLabel={
                  breakdownMode === 'each' ? 'income breakdown' : 'category breakdown'
                }
                fallbackEntryLabel="Income"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                No income logged in {monthLabelFromKey(selectedMonth)}.
              </p>
            ))}

          {view === 'loan' &&
            (loanChart.segments.length > 0 ? (
              <RadialGauge
                segments={loanChart.segments}
                centerLabel={loanChart.centerLabel}
                centerValue={loanChart.centerValue}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                breakdownLabel="loan breakdown"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                {loanSummary.grossTotal > 0 && loanMode === 'net'
                  ? 'All open loans offset to ₹0.00 net. Switch to Owed to you or You owe to inspect.'
                  : 'No open loans in this view.'}
              </p>
            ))}
        </div>
      </section>
      </ScrollReveal>

      <ScrollReveal delayMs={70}>
        <SpendingAnalysisSection
          selectedMonth={selectedMonth}
          budgets={resolvedBudgets}
          insights={insights}
          onUpdateBudgets={onUpdateBudgets}
        />
      </ScrollReveal>

      {/* Monthly comparison section */}
      <ScrollReveal delayMs={110}>
        <section
          aria-label="Monthly cash flow"
          className="surface-card rounded-2xl p-5 sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#1C1917]">Monthly cash flow</h2>
            <span className="text-xs text-[#78716C]">All recorded months</span>
          </div>

          {monthlySummary.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#78716C]">
              Monthly totals appear once you record income or expenses.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#1C1917]/[0.07]">
              {monthlySummary.slice(0, 6).map((m) => {
                const outPct = m.out > 0 ? Math.max(3, Math.round((m.out / maxMonthVal) * 100)) : 0;
                const inPct = m.in > 0 ? Math.max(3, Math.round((m.in / maxMonthVal) * 100)) : 0;
                const net = m.in - m.out;
                return (
                  <div key={m.key} className="space-y-2.5 py-4 first:pt-1 last:pb-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-[#1C1917]">{m.label}</span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        Net {net >= 0 ? '+' : '-'}₹{fmt(Math.abs(net))}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[#57534E]">Spent</span>
                          <span className="font-mono tabular-nums text-[#44403C]">₹{fmt(m.out)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                          <div
                            className="bar-fill h-full rounded-full bg-rose-600"
                            style={{ width: `${outPct}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[#57534E]">Received</span>
                          <span className="font-mono tabular-nums text-[#44403C]">₹{fmt(m.in)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                          <div
                            className="bar-fill h-full rounded-full bg-emerald-600"
                            style={{ width: `${inPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </ScrollReveal>
    </div>
  );
};
