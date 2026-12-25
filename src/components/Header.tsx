import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Download,
  Handshake,
  IndianRupee,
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
import { LiquidGlassLensFilter } from './LiquidGlassLens';
import { computeDropletStretch } from '../utils/lensMath';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  openLoansCount: number;
  onQuickAdd: () => void;
  onOpenBalances: () => void;
  menuOpen: boolean;
  onSetMenuOpen: (open: boolean) => void;
}

type DockSlotId = 'overview' | 'balance' | 'analysis' | 'loans' | 'menu';

const DOCK_ITEMS: Array<{ id: DockSlotId; label: string }> = [
  { id: 'overview', label: 'Home' },
  { id: 'balance', label: 'Balance' },
  { id: 'analysis', label: 'Analysis' },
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
        strokeWidth={active ? 1.4 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 10.6 12 3l9 7.6V20a1 1 0 0 1-1 1h-5.2v-6.2a1 1 0 0 0-1-1h-3.6a1 1 0 0 0-1 1V21H4a1 1 0 0 1-1-1v-9.4Z" />
        {active && (
          <path
            d="M10.2 21v-5.6a1.8 1.8 0 0 1 3.6 0V21"
            fill="#F97316"
            stroke="none"
          />
        )}
      </svg>
    );
  }

  if (id === 'balance') {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden="true">
          <circle cx="12" cy="12" r="9.2" fill="currentColor" />
          <path
            d="M8.7 8.4h6.6M8.7 11.1h6.6M11.6 8.4c1.6 0 2.6.9 2.6 2.1s-1 2.2-2.6 2.2H8.8l4.5 4.2"
            fill="none"
            stroke="#F97316"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M9 8.5h6M9 11h6M11.6 8.5c1.5 0 2.4.8 2.4 2s-.9 2-2.4 2H9l4.2 3.9" />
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
        strokeWidth={active ? 2 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" fill={active ? 'currentColor' : 'none'} stroke={active ? 'none' : 'currentColor'} />
        {active ? (
          <>
            <path d="M12 12V3a9 9 0 0 1 9 9h-9Z" fill="#F97316" stroke="none" />
            <path d="M12 12 18.2 18.2" stroke="rgba(255,255,255,0.9)" strokeWidth="1.7" />
          </>
        ) : (
          <>
            <path d="M12 3v9l6.4 6.4" />
            <path d="M12 12H3" />
          </>
        )}
      </svg>
    );
  }

  if (id === 'loans') {
    return (
      <Handshake
        className="h-[22px] w-[22px]"
        strokeWidth={active ? 2.4 : 1.85}
        aria-hidden="true"
      />
    );
  }

  if (menuOpen) {
    return (
      <X
        className="h-[22px] w-[22px] text-[#F97316]"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    );
  }

  if (active) {
    return (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden="true">
        <rect x="3.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="#F97316" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" />
      </svg>
    );
  }

  return (
    <LayoutGrid
      className="h-[21px] w-[21px]"
      strokeWidth={1.85}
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
    : activeTab === 'budgets' || activeTab === 'history' || activeTab === 'backup'
      ? 'menu'
      : activeTab;

  const activeIndex = Math.max(
    0,
    DOCK_ITEMS.findIndex((item) => item.id === activeSlot)
  );

  const navRef = useRef<HTMLElement>(null);
  const lensMeasureRef = useRef<HTMLSpanElement>(null);
  const dragStartRef = useRef<{ id: number; x: number; moved: boolean; lastX: number; lastT: number } | null>(null);
  const suppressClickRef = useRef(false);
  const glideTimerRef = useRef<number | null>(null);
  const velTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const prevIndexRef = useRef(activeIndex);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [dragVelocity, setDragVelocity] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isGliding, setIsGliding] = useState(false);
  const [lensSize, setLensSize] = useState({ width: 84, height: 54 });

  // Measure the exact dock bob dimensions so the SVG displacement map fits 1:1
  useEffect(() => {
    const el = lensMeasureRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 30 && rect.height >= 24) {
        setLensSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Trigger brief lifted crystal-lens glide whenever the active tab changes
  useEffect(() => {
    if (prevIndexRef.current !== activeIndex) {
      const delta = Math.abs(activeIndex - prevIndexRef.current);
      prevIndexRef.current = activeIndex;
      setIsGliding(true);
      setDragVelocity(Math.min(14, 5 + delta * 3));
      if (glideTimerRef.current) window.clearTimeout(glideTimerRef.current);
      glideTimerRef.current = window.setTimeout(() => {
        setIsGliding(false);
        setDragVelocity(0);
      }, 420);
    }
    return () => {
      if (glideTimerRef.current) window.clearTimeout(glideTimerRef.current);
      if (velTimerRef.current) window.clearTimeout(velTimerRef.current);
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, [activeIndex]);

  const computeDragPos = (clientX: number) => {
    const el = navRef.current;
    if (!el) return activeIndex;
    const rect = el.getBoundingClientRect();
    const pad = 6;
    const slotW = (rect.width - pad * 2) / DOCK_ITEMS.length;
    const raw = (clientX - rect.left - pad) / slotW - 0.5;
    return Math.max(0, Math.min(DOCK_ITEMS.length - 1, raw));
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      moved: false,
      lastX: e.clientX,
      lastT: performance.now(),
    };
    suppressClickRef.current = false;
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      if (dragStartRef.current) {
        setIsHolding(true);
      }
    }, 70);
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) > 6) {
      drag.moved = true;
      suppressClickRef.current = true;
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setIsHolding(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
    }
    if (drag.moved) {
      const now = performance.now();
      const dt = Math.max(16, now - drag.lastT);
      const navWidth = navRef.current?.getBoundingClientRect().width ?? 400;
      const slotW = Math.max(40, (navWidth - 12) / DOCK_ITEMS.length);
      const dxSlots = (e.clientX - drag.lastX) / slotW;
      const instVel = Math.abs(dxSlots / (dt / 1000));
      drag.lastX = e.clientX;
      drag.lastT = now;

      setDragPos(computeDragPos(e.clientX));
      setDragVelocity(Math.min(18, instVel));
      if (velTimerRef.current) window.clearTimeout(velTimerRef.current);
      velTimerRef.current = window.setTimeout(() => setDragVelocity(0), 110);
    }
  };

  const handleDockPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const wasMoved = drag.moved;
    dragStartRef.current = null;
    setIsHolding(false);
    if (wasMoved) {
      const targetIndex = Math.round(computeDragPos(e.clientX));
      const target = DOCK_ITEMS[targetIndex];
      setDragPos(null);
      setDragVelocity(0);
      if (target) {
        if (target.id === 'menu') {
          onSetMenuOpen(true);
        } else {
          onSetMenuOpen(false);
          onSelectTab(target.id as NavTab);
        }
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const capsulePos = dragPos !== null ? dragPos : activeIndex;
  const isHeld = isHolding || dragPos !== null;
  const isLensLifted = isHeld || isGliding;
  const stretch = computeDropletStretch(dragVelocity, isLensLifted, isHeld);
  const lensFilterScale = isHeld
    ? Math.round(24 + Math.min(8, dragVelocity * 0.5))
    : isGliding
      ? Math.round(18 + Math.min(6, dragVelocity * 0.45))
      : 7;
  const lensDispersion = isHeld ? 3.2 : isGliding ? 2.2 : 0.8;

  const navigateFromMenu = (tab: NavTab) => {
    onSetMenuOpen(false);
    onSelectTab(tab);
  };

  return (
    <>
      {/* Minimal symmetric frosted top bar */}
      <header
        className="glass-header sticky top-0 z-20"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[auto_1fr_auto] items-center px-3 sm:px-6 md:h-16 lg:px-8">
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
              className="rounded-xl px-2 py-1 font-display text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#1C1917] whitespace-nowrap transition-opacity hover:opacity-80 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
            >
              Kharcha Pani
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

      {/* True optical SVG refraction filter for the floating dock bob */}
      <LiquidGlassLensFilter
        id="liquid-glass-bob"
        width={lensSize.width}
        height={lensSize.height}
        scale={lensFilterScale}
        dispersion={lensDispersion}
      />

      {/* 100% transparent blurred floating pill navigation dock with optical Liquid Glass lens bob */}
      <div
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 flex justify-center px-3 sm:px-4"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <nav
          ref={navRef}
          aria-label="Primary navigation"
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerEnd}
          onPointerCancel={handleDockPointerEnd}
          className="glass-dock pointer-events-auto relative grid w-full max-w-[392px] sm:max-w-[432px] grid-cols-5 items-center rounded-full p-1.5 overflow-visible touch-pan-y select-none"
        >
          {/* Invisible slot measurer so the SVG displacement map matches the exact bob dimensions */}
          <span
            ref={lensMeasureRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1.5 left-1.5 z-0 opacity-0"
            style={{ width: 'calc((100% - 0.75rem) / 5)' }}
          />

          {DOCK_ITEMS.map((item, idx) => {
            const isMenu = item.id === 'menu';
            const active = activeSlot === item.id;
            const distanceFromLens = Math.abs(capsulePos - idx);
            const underLens = isLensLifted && distanceFromLens < 0.65;
            const iconAnimClass = active
              ? item.id === 'overview'
                ? 'dock-icon-home'
                : item.id === 'balance'
                  ? 'dock-icon-balance'
                  : item.id === 'analysis'
                    ? 'dock-icon-analysis'
                    : item.id === 'loans'
                      ? 'dock-icon-loans'
                      : 'dock-icon-menu'
              : '';
            const iconAnimKey = isMenu ? `menu-${menuOpen}` : `${item.id}-${active}`;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (suppressClickRef.current) return;
                  if (isMenu) {
                    onSetMenuOpen(!menuOpen);
                  } else {
                    onSetMenuOpen(false);
                    onSelectTab(item.id as NavTab);
                  }
                }}
                aria-label={isMenu ? (menuOpen ? 'Close menu' : 'Open menu') : item.label}
                title={isMenu ? (menuOpen ? 'Close menu' : 'Menu') : item.label}
                aria-current={!isMenu && active ? 'page' : undefined}
                aria-expanded={isMenu ? menuOpen : undefined}
                className={`group relative z-10 flex h-[54px] items-center justify-center rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  active ? 'text-[#1C1917]' : 'text-[#4C4641] hover:text-[#1C1917]'
                }`}
              >
                <span
                  key={iconAnimKey}
                  className={`relative flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1.2,0.36,1)] ${
                    underLens
                      ? isHeld
                        ? 'scale-[1.28]'
                        : 'scale-[1.16]'
                      : 'group-hover:-translate-y-0.5 group-hover:scale-105'
                  } ${iconAnimClass}`}
                >
                  <DockIcon id={item.id} active={active} menuOpen={menuOpen} />
                  {item.id === 'loans' && openLoansCount > 0 && (
                    <span
                      aria-label={`${openLoansCount} open ${openLoansCount === 1 ? 'loan' : 'loans'}`}
                      className="absolute -right-1.5 -top-0.5 flex h-2 w-2 rounded-full bg-[#F97316] ring-2 ring-white"
                    />
                  )}
                </span>
              </button>
            );
          })}
          {/* Optical refractive Liquid Glass lens floating OVER icons & labels (expands big like reference when held/dragged) */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1.5 left-1.5 z-20 ${
              dragPos !== null
                ? 'transition-none'
                : 'transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1.22,0.36,1)]'
            }`}
            style={{
              width: 'calc((100% - 0.75rem) / 5)',
              transform: `translate3d(${capsulePos * 100}%, 0, 0)`,
            }}
          >
            <span
              className={`glass-capsule glass-capsule-lens block h-full w-full rounded-full ${
                isHeld
                  ? 'glass-capsule--active glass-capsule--held'
                  : isLensLifted
                    ? 'glass-capsule--active'
                    : ''
              }`}
              style={{
                transform: `scale(${stretch.scaleX}, ${stretch.scaleY})`,
              }}
            />
          </span>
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
            className="animate-backdrop absolute inset-0 bg-[#1C1917]/22 backdrop-blur-md"
          />

          <div className="glass-sheet animate-sheet-up relative w-full max-w-[388px] sm:max-w-[420px] rounded-3xl p-5">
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
                  id: 'budgets' as const,
                  title: 'Budgets',
                  subtitle: 'Monthly, daily & category limits',
                  icon: Wallet,
                  accent: 'text-violet-700',
                },
                {
                  id: 'balance' as const,
                  title: 'Balance',
                  subtitle: 'Available cash, bank accounts & net worth',
                  icon: IndianRupee,
                  accent: 'text-orange-600',
                },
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
                className="glass-btn h-11 w-full rounded-2xl text-sm font-medium text-[#1C1917] active:scale-[0.98]"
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
                  className="glass-cta inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#1C1917] text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98]"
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
          className="animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/22 p-4 backdrop-blur-md"
        >
          <div className="glass-sheet animate-view-enter w-full max-w-sm rounded-3xl p-6">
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
              className="glass-cta mt-5 w-full rounded-xl bg-[#1C1917] py-2.5 text-sm font-medium text-white hover:opacity-90"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
