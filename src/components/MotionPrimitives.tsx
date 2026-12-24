import React, { useEffect, useRef, useState } from 'react';
import { fmt } from '../utils/ledgerLogic';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Smooth IntersectionObserver scroll reveal (compositor-only transform/opacity/blur).
 * Elements already inside the viewport on mount reveal on the next frame so nothing lags.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delayMs = 0,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setVisible(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`scroll-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

interface AnimatedCurrencyProps {
  value: number;
  prefix?: string;
  durationMs?: number;
  className?: string;
  testId?: string;
}

/**
 * Smooth GPU-friendly currency roll animation whenever balance or metric totals change.
 */
export const AnimatedCurrency: React.FC<AnimatedCurrencyProps> = ({
  value,
  prefix = '₹',
  durationMs = 560,
  className = '',
  testId,
}) => {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }

    const startVal = fromRef.current;
    const delta = value - startVal;
    if (Math.abs(delta) < 0.005) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Ease-out quintic for crisp, tactile fintech settle
      const eased = 1 - Math.pow(1 - t, 4);
      const current = startVal + delta * eased;
      setDisplay(current);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
        setDisplay(value);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, durationMs]);

  return (
    <span data-testid={testId} className={className}>
      {prefix}
      {fmt(display)}
    </span>
  );
};

/**
 * Scroll-driven hairline progress indicator pinned inside the header.
 */
export const ScrollProgressBar: React.FC = () => {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const doc = document.documentElement;
      const max = Math.max(0, doc.scrollHeight - window.innerHeight);
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
        barRef.current.style.opacity = progress > 0.005 ? '1' : '0';
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-indigo-600 via-sky-600 to-emerald-600 opacity-0 transition-opacity duration-200"
      style={{ transform: 'scaleX(0)' }}
    />
  );
};

/**
 * Soft luminous caustic light field that drifts gently behind Liquid Glass surfaces.
 * Uses GPU-only transforms and respects prefers-reduced-motion.
 */
export const AmbientBackdrop: React.FC = () => {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(() => {
          ticking = false;
          const y = Math.min(180, window.scrollY * 0.12);
          if (layerRef.current) {
            layerRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
          }
        });
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div ref={layerRef} className="absolute inset-0 will-change-transform">
        {/* Top-left cool azure-periwinkle caustic pool */}
        <div
          className="animate-orb-a absolute -left-[110px] -top-[130px] h-[580px] w-[660px] rounded-full opacity-[0.82] blur-[90px]"
          style={{
            background:
              'radial-gradient(circle at 42% 45%, rgba(132, 180, 255, 0.78) 0%, rgba(186, 198, 255, 0.5) 45%, transparent 74%)',
          }}
        />
        {/* Top-right warm apricot-rose pearl pool */}
        <div
          className="animate-orb-b absolute -right-[130px] top-[30px] h-[540px] w-[620px] rounded-full opacity-[0.76] blur-[95px]"
          style={{
            background:
              'radial-gradient(circle at 55% 42%, rgba(254, 194, 170, 0.82) 0%, rgba(249, 212, 232, 0.52) 48%, transparent 75%)',
          }}
        />
        {/* Lower-left fresh sea-sage mist pool */}
        <div
          className="animate-orb-b absolute -bottom-[130px] left-[4%] h-[520px] w-[580px] rounded-full opacity-[0.72] blur-[98px]"
          style={{
            background:
              'radial-gradient(circle at 48% 52%, rgba(134, 234, 196, 0.66) 0%, rgba(165, 218, 252, 0.42) 50%, transparent 76%)',
          }}
        />
        {/* Center-right warm champagne glass reflection pool */}
        <div
          className="animate-orb-a absolute bottom-[10%] right-[10%] h-[440px] w-[520px] rounded-full opacity-[0.66] blur-[92px]"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(252, 216, 152, 0.72) 0%, rgba(210, 219, 255, 0.36) 52%, transparent 76%)',
          }}
        />
      </div>
    </div>
  );
};
