import React, { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { BucketKey } from '../types/ledger';
import { BUCKETS, BUCKET_KEYS, fmt, totalBalance } from '../utils/ledgerLogic';
import { AnimatedCurrency } from './MotionPrimitives';

interface BalancesBannerProps {
  balances: Record<BucketKey, number>;
  owedToYou: number;
  youOwe: number;
  onEditBalances: () => void;
  layout?: 'hero' | 'strip';
}

export const BalancesBanner: React.FC<BalancesBannerProps> = ({
  balances,
  owedToYou,
  youOwe,
  onEditBalances,
  layout = 'hero',
}) => {
  const cashAssets = totalBalance(balances);
  const netWorth = cashAssets + owedToYou - youOwe;
  const prevCashRef = useRef(cashAssets);
  const [flashKey, setFlashKey] = useState(0);

  useEffect(() => {
    if (Math.abs(cashAssets - prevCashRef.current) > 0.005) {
      prevCashRef.current = cashAssets;
      setFlashKey((k) => k + 1);
    }
  }, [cashAssets]);

  if (layout === 'strip') {
    return (
      <section
        aria-label="Account balances"
        className="surface-card rounded-2xl overflow-hidden"
      >
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <p className="text-xs font-medium text-[#57534E]">Total balance</p>
            <h1
              key={flashKey}
              className={`mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums ${
                flashKey > 0 ? 'animate-balance-flash' : ''
              } ${cashAssets < 0 ? 'text-rose-700' : 'text-[#1C1917]'}`}
            >
              <AnimatedCurrency value={cashAssets} testId="total-balance" />
            </h1>
          </div>
          <button
            type="button"
            onClick={onEditBalances}
            className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-[#1C1917]/[0.1] bg-[#F7F5F0] px-3.5 text-xs font-medium text-[#44403C] transition-all hover:bg-[#EFECE5] hover:text-[#1C1917] active:scale-[0.97] sm:h-9"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit balances
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Account balances"
      className="surface-card rounded-2xl overflow-hidden"
    >
      <div className="px-6 py-6 sm:px-7 sm:py-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#57534E]">Available balance</p>
            <h1
              key={flashKey}
              className={`mt-2 origin-left font-display text-[clamp(2.25rem,4.5vw,3.4rem)] leading-none font-semibold tracking-tight tabular-nums ${
                flashKey > 0 ? 'animate-balance-flash' : ''
              } ${cashAssets < 0 ? 'text-rose-700' : 'text-[#1C1917]'}`}
            >
              <AnimatedCurrency value={cashAssets} testId="total-balance" />
            </h1>
          </div>

          <button
            type="button"
            onClick={onEditBalances}
            aria-label="Edit balances"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#1C1917]/[0.1] bg-[#F7F5F0] px-3 text-xs font-medium text-[#44403C] transition-all hover:border-[#1C1917]/20 hover:bg-[#EFECE5] hover:text-[#1C1917] active:scale-[0.96] sm:h-9 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E] tabular-nums">
          <span>Net incl. loans ₹{fmt(netWorth)}</span>
          {(owedToYou > 0 || youOwe > 0) && (
            <>
              <span aria-hidden="true" className="text-[#A8A29E]">·</span>
              <span className="font-medium text-emerald-700">Owed ₹{fmt(owedToYou)}</span>
              <span aria-hidden="true" className="text-[#A8A29E]">·</span>
              <span className="font-medium text-rose-700">Owe ₹{fmt(youOwe)}</span>
            </>
          )}
        </div>
      </div>

      {/* Minimal hairline-divided account list with staggered entrance */}
      <ul className="divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
        {BUCKET_KEYS.map((key, idx) => {
          const meta = BUCKETS[key];
          const val = balances[key] ?? 0;
          return (
            <li
              key={key}
              data-testid={`balance-${key}`}
              style={{ animationDelay: `${60 + idx * 45}ms` }}
              className="animate-stagger interactive-row flex items-center justify-between gap-4 px-6 py-3.5 sm:px-7"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.dot }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-[#1C1917]">{meta.label}</span>
                  <span className="block text-[11px] text-[#78716C]">{meta.description}</span>
                </div>
              </div>

              <span
                className={`shrink-0 font-mono text-[15px] font-semibold tabular-nums ${
                  val < 0 ? 'text-rose-700' : 'text-[#1C1917]'
                }`}
              >
                <AnimatedCurrency value={val} durationMs={480} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
