import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Download,
  Handshake,
  LayoutGrid,
  PieChart,
  Plus,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import type { NavTab } from '../types/ledger';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ScrollProgressBar } from './MotionPrimitives';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  openLoansCount: number;
  onQuickAdd: () => void;
  onOpenBalances: () => void;
  menuOpen: boolean;
  onSetMenuOpen: (open: boolean) => void;
}

type DockSlotId = 'overview' | 'analysis' | 'budgets' | 'loans' | 'menu';

const DOCK_ITEMS: Array<{ id: DockSlotId; label: string }> = [
  { id: 'overview', label: 'Home' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'budgets', label: 'Budgets' },
  { id: 'loans', label: 'Loans' },
  { id: 'menu', label: 'Menu' },
];

const DockIcon: React.FC<{ id: DockSlotId; active: boolean; menuOpen: boolean }> = ({
  id,
  active,
  menuOpen,
}) => {
  if (id === 'overview') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        aria-hidden="true"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={active ? 1.5 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 10.6 12 3l9 7.6V20a1 1 0 0 1-1 1h-5.2v-6.2a1 1 0 0 0-1-1h-3.6a1 1 0 0 0-1 1V21H4a1 1 0 0 1-1-1v-9.4Z" />
      </svg>
    );
  }

  if (id === 'analysis') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" fill={active ? 'currentColor' : 'none'} opacity={active ? 0.2 : 1} />
        <path d="M12 3v9l6.4 6.4" />
        <path d="M12 12H3" opacity={active ? 1 : 0.9} />
        {active && <path d="M12 3a9 9 0 0 1 9 9h-9V3Z" fill="currentColor" stroke="none" />}
      </svg>
    );
  }

  if (id === 'budgets') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 1.9 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect
          x="3"
          y="6"
          width="18"
          height="13.5"
          rx="3"
          fill={active ? 'currentColor' : 'none'}
        />
        <path
          d="M3 9.5h18"
          stroke={active ? '#EAE6DE' : 'currentColor'}
          strokeWidth={active ? 1.8 : 1.6}
        />
        <circle
          cx="16.5"
          cy="14.2"
          r="1.35"
          fill={active ? '#EAE6DE' : 'currentColor'}
          stroke="none"
        />
      </svg>
    );
  }

  if (id === 'loans') {
    return (
      <Handshake
        className="h-[22px] w-[22px]"
        strokeWidth={active ? 2.35 : 1.8}
        aria-hidden="true"
      />
    );
  }

  if (menuOpen) {
    return <X className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden="true" />;
  }

  return (
    <LayoutGrid
      className="h-[21px] w-[21px]"
      strokeWidth={active ? 2.1 : 1.8}
      fill={active ? 'currentColor' : 'none'}
      aria-hidden="true"
    />
  );
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  openLoansCount,
  onQuickAdd,
  onOpenBalances,
  menuOpen,
  onSetMenuOpen,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSetMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, onSetMenuOpen]);

  const activeSlot: DockSlotId = menuOpen
    ? 'menu'
    : activeTab === 'history' || activeTab === 'backup'
      ? 'menu'
      : activeTab;

  const activeIndex = Math.max(
    0,
    DOCK_ITEMS.findIndex((item) => item.id === activeSlot)
  );

  const navigateFromMenu = (tab: NavTab) => {
    onSetMenuOpen(false);
    onSelectTab(tab);
  };

  return (
    <>
      {/* Minimal symmetric frosted top bar */}
      <header
        className="sticky top-0 z-20 border-b border-[#1C1917]/[0.07] bg-[#F7F5F0]/82 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-3 items-center px-3 sm:px-6 md:h-16 lg:px-8">
          {/* Left: Quick Record (+) */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={onQuickAdd}
              aria-label="Record transaction"
              title="Record transaction"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#1C1917]/85 transition-all hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917] active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Plus className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* Center: Clean Wordmark */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="rounded-lg px-2 py-1 font-display text-[22px] font-semibold tracking-tight text-[#1C1917] whitespace-nowrap transition-opacity hover:opacity-80 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
            >
              Ledger
            </button>
          </div>

          {/* Right: History shortcut */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => onSelectTab('history')}
              aria-label="History"
              title="History"
              aria-current={activeTab === 'history' ? 'page' : undefined}
              className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full transition-all hover:bg-[#1C1917]/[0.06] active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                activeTab === 'history' ? 'text-[#1C1917]' : 'text-[#1C1917]/80 hover:text-[#1C1917]'
              }`}
            >
              <Clock
                className="h-[22px] w-[22px]"
                strokeWidth={activeTab === 'history' ? 2.25 : 1.75}
                aria-hidden="true"
              />
              {activeTab === 'history' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 h-1 w-1 rounded-full bg-[#1C1917]"
                />
              )}
            </button>
          </div>
        </div>

        <ScrollProgressBar />
      </header>

      {/* Frosted light glass floating pill navigation dock (mobile & desktop) */}
      <div
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 flex justify-center px-4"
        style={{ paddingBottom: 'calc(0.9rem + env(safe-area-inset-bottom))' }}
      >
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto relative grid w-full max-w-[388px] sm:max-w-[420px] grid-cols-5 items-center rounded-full border border-[#1C1917]/[0.09] bg-white/78 p-1.5 shadow-[0_12px_36px_rgba(28,25,23,0.12),0_2px_8px_rgba(28,25,23,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-2xl"
        >
          {/* Sliding inner active capsule */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-[#1C1917]/[0.085] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: 'calc((100% - 0.75rem) / 5)',
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
          />

          {DOCK_ITEMS.map((item) => {
            const isMenu = item.id === 'menu';
            const active = activeSlot === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isMenu) {
                    onSetMenuOpen(!menuOpen);
                  } else {
                    onSetMenuOpen(false);
                    onSelectTab(item.id as NavTab);
                  }
                }}
                aria-label={isMenu ? (menuOpen ? 'Close menu' : 'Open menu') : item.label}
                aria-current={!isMenu && active ? 'page' : undefined}
                aria-expanded={isMenu ? menuOpen : undefined}
                className={`group relative z-10 flex h-[50px] items-center justify-center rounded-full transition-all duration-200 active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  active ? 'text-[#1C1917]' : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <DockIcon id={item.id} active={active} menuOpen={menuOpen} />
                  {item.id === 'loans' && openLoansCount > 0 && (
                    <span
                      aria-label={`${openLoansCount} open ${openLoansCount === 1 ? 'loan' : 'loans'}`}
                      className="absolute -right-1.5 -top-1 flex h-2 w-2 rounded-full bg-amber-600 ring-2 ring-white"
                    />
                  )}
                </span>

                {/* Subtle desktop hover tooltip */}
                {!(isMenu && menuOpen) && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-10 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-full border border-[#1C1917]/10 bg-[#1C1917] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 md:block md:group-hover:opacity-100 md:group-focus-visible:opacity-100"
                  >
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Frosted Floating Menu Sheet (mobile & desktop) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center px-4"
          role="dialog"
          aria-modal="true"
          aria-label="App menu"
          style={{ paddingBottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            aria-label="Close menu backdrop"
            onClick={() => onSetMenuOpen(false)}
            className="animate-backdrop absolute inset-0 bg-[#1C1917]/28 backdrop-blur-sm"
          />

          <div className="animate-sheet-up relative w-full max-w-[388px] sm:max-w-[420px] rounded-3xl border border-[#1C1917]/[0.09] bg-white/94 p-5 shadow-[0_24px_60px_rgba(28,25,23,0.18),0_4px_16px_rgba(28,25,23,0.06)] backdrop-blur-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1C1917]">Menu</h2>
              <button
                type="button"
                onClick={() => onSetMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
              {[
                {
                  id: 'history' as const,
                  title: 'History',
                  subtitle: 'Search, filter & edit transactions',
                  icon: Clock,
                  accent: 'text-sky-700',
                },
                {
                  id: 'backup' as const,
                  title: 'Data & backup',
                  subtitle: 'Export, import & manage categories',
                  icon: ShieldCheck,
                  accent: 'text-emerald-700',
                },
                {
                  id: 'analysis' as const,
                  title: 'Analysis',
                  subtitle: 'Every expense & spending trends',
                  icon: PieChart,
                  accent: 'text-indigo-700',
                },
                {
                  id: 'budgets' as const,
                  title: 'Budgets',
                  subtitle: 'Monthly, daily & category limits',
                  icon: Wallet,
                  accent: 'text-violet-700',
                },
                {
                  id: 'loans' as const,
                  title: 'Loans',
                  subtitle:
                    openLoansCount > 0
                      ? `${openLoansCount} open ${openLoansCount === 1 ? 'loan' : 'loans'}`
                      : 'Track borrowed & lent money',
                  icon: Handshake,
                  accent: 'text-amber-700',
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateFromMenu(item.id)}
                    style={{ animationDelay: `${idx * 30}ms` }}
                    className="animate-stagger flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl px-1.5 py-2.5 text-left transition-colors hover:bg-[#1C1917]/[0.035] active:scale-[0.99]"
                  >
                    <span className="flex min-w-0 items-center gap-3.5">
                      <Icon className={`h-5 w-5 shrink-0 ${item.accent}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span
                          className={`block text-sm ${
                            active ? 'font-semibold text-[#1C1917]' : 'font-medium text-[#292524]'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-[#78716C]">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#A8A29E]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onSetMenuOpen(false);
                  onOpenBalances();
                }}
                className="h-11 w-full rounded-2xl border border-[#1C1917]/[0.1] bg-[#F1EEE8] text-sm font-medium text-[#1C1917] transition-all hover:bg-[#E7E3DA] active:scale-[0.98]"
              >
                Edit account balances
              </button>

              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={() => {
                    onSetMenuOpen(false);
                    if (isInstallable) {
                      void install();
                    } else {
                      setShowIOSGuide(true);
                    }
                  }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#1C1917] text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Install app
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/35 p-4 backdrop-blur-sm"
        >
          <div className="animate-view-enter w-full max-w-sm rounded-2xl border border-[#1C1917]/10 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h2 id="ios-install-title" className="font-display text-lg font-semibold text-[#1C1917]">
                Install on iPhone or iPad
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
              1. Tap the <strong className="text-[#1C1917]">Share</strong> button in Safari&apos;s toolbar.
              <br />
              2. Scroll down and choose <strong className="text-[#1C1917]">Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#1C1917] py-2.5 text-sm font-medium text-white hover:opacity-90"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
