import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownLeft, ArrowUpRight, TrendingUp, X } from 'lucide-react';
import type { BudgetSettings, HistoryEntry, LoanRecord } from '../types/ledger';
import { fmt } from '../utils/ledgerLogic';
import { buildKittenReminders } from '../utils/kittenReminders';
import {
  KITTEN_ACTIVITY_META,
  KITTEN_IDLE_ACTIVITIES,
  computeActivityDurationMs,
  computeLedgeRoamingRange,
  computeWalkDurationMs,
  getKittenMeta,
  pickRandomIdleActivity,
  pickRandomLedgeX,
  shouldFaceRight,
  type KittenActivity,
} from '../utils/kittenBehavior';

interface SleepingKittenBuddyProps {
  loans: LoanRecord[];
  history: HistoryEntry[];
  budgets?: BudgetSettings;
  notesOpen: boolean;
  onNotesOpenChange: (open: boolean) => void;
  onOpenLoans?: () => void;
  onOpenAnalysis?: () => void;
}

const TONE_DOT: Record<'danger' | 'warn' | 'tip', string> = {
  danger: 'bg-rose-600',
  warn: 'bg-amber-500',
  tip: 'bg-indigo-600',
};

const ALL_PICKER_ACTIVITIES: readonly KittenActivity[] = [
  'walk',
  ...KITTEN_IDLE_ACTIVITIES,
] as const;

function getSpriteWidth(ledgeWidth: number): number {
  return ledgeWidth < 460 ? 86 : 102;
}

const KittenDefs: React.FC<{ idPrefix: string }> = ({ idPrefix }) => (
  <defs>
    <radialGradient id={`${idPrefix}-fur`} cx="42%" cy="30%" r="72%">
      <stop offset="0%" stopColor="#FFF1DD" />
      <stop offset="58%" stopColor="#F6C991" />
      <stop offset="100%" stopColor="#E19B58" />
    </radialGradient>
    <linearGradient id={`${idPrefix}-tail`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#F4C082" />
      <stop offset="100%" stopColor="#D98B48" />
    </linearGradient>
    <radialGradient id={`${idPrefix}-cheek`} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#F29DA8" stopOpacity="0.72" />
      <stop offset="100%" stopColor="#F29DA8" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${idPrefix}-yarn`} cx="35%" cy="32%" r="68%">
      <stop offset="0%" stopColor="#FBCFE0" />
      <stop offset="62%" stopColor="#E889AA" />
      <stop offset="100%" stopColor="#C95E84" />
    </radialGradient>
  </defs>
);

const KittenFaceFeatures: React.FC<{
  cx: number;
  cy: number;
  mood: 'sleep' | 'happy' | 'focused' | 'blink';
}> = ({ cx, cy, mood }) => (
  <g>
    <ellipse cx={cx} cy={cy + 5.2} rx="9.8" ry="5.8" fill="#FFF9F1" fillOpacity="0.92" />
    <path
      d={`M${cx - 2.6} ${cy - 13.5} L${cx - 2.1} ${cy - 9.4} M${cx + 1.2} ${cy - 13.8} L${cx + 1} ${cy - 9.6} M${cx + 4.8} ${cy - 12.6} L${cx + 3.8} ${cy - 8.8}`}
      stroke="#C5773A"
      strokeWidth="2"
      strokeLinecap="round"
      opacity="0.5"
    />
    {mood === 'sleep' && (
      <g stroke="#4A3326" strokeWidth="1.85" strokeLinecap="round" fill="none">
        <path d={`M${cx - 10.8} ${cy - 0.3} Q${cx - 7.4} ${cy + 2.7} ${cx - 4} ${cy - 0.3}`} />
        <path d={`M${cx + 4} ${cy - 0.3} Q${cx + 7.4} ${cy + 2.7} ${cx + 10.8} ${cy - 0.3}`} />
      </g>
    )}
    {mood === 'happy' && (
      <g stroke="#4A3326" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d={`M${cx - 10.6} ${cy + 1.2} Q${cx - 7.3} ${cy - 2.6} ${cx - 4} ${cy + 1.2}`} />
        <path d={`M${cx + 4} ${cy + 1.2} Q${cx + 7.3} ${cy - 2.6} ${cx + 10.6} ${cy + 1.2}`} />
      </g>
    )}
    {mood === 'focused' && (
      <g>
        <circle cx={cx - 7.2} cy={cy - 0.4} r="2.9" fill="#3B261C" />
        <circle cx={cx - 8.1} cy={cy - 1.3} r="1" fill="#FFFFFF" />
        <circle cx={cx + 7.2} cy={cy - 0.4} r="2.9" fill="#3B261C" />
        <circle cx={cx + 6.3} cy={cy - 1.3} r="1" fill="#FFFFFF" />
      </g>
    )}
    {mood === 'blink' && (
      <g>
        <circle cx={cx - 7} cy={cy - 0.5} r="2.5" fill="#3B261C" />
        <circle cx={cx - 7.8} cy={cy - 1.4} r="0.9" fill="#FFFFFF" />
        <circle cx={cx + 7} cy={cy - 0.5} r="2.5" fill="#3B261C" />
        <circle cx={cx + 6.2} cy={cy - 1.4} r="0.9" fill="#FFFFFF" />
      </g>
    )}
    <path
      d={`M${cx - 1.7} ${cy + 3.2} C${cx - 0.8} ${cy + 2.4}, ${cx + 0.8} ${cy + 2.4}, ${cx + 1.7} ${cy + 3.2} C${cx + 2.1} ${cy + 3.9}, ${cx + 0.9} ${cy + 5.1}, ${cx} ${cy + 5.2} C${cx - 0.9} ${cy + 5.1}, ${cx - 2.1} ${cy + 3.9}, ${cx - 1.7} ${cy + 3.2} Z`}
      fill="#E98695"
    />
    <path
      d={
        mood === 'sleep'
          ? `M${cx - 2.4} ${cy + 6.8} Q${cx - 1.2} ${cy + 7.9} ${cx} ${cy + 6.5} Q${cx + 1.2} ${cy + 7.9} ${cx + 2.4} ${cy + 6.8}`
          : `M${cx - 3.2} ${cy + 6.6} Q${cx - 1.5} ${cy + 8.6} ${cx} ${cy + 6.4} Q${cx + 1.5} ${cy + 8.6} ${cx + 3.2} ${cy + 6.6}`
      }
      stroke="#4A3326"
      strokeWidth="1.5"
      strokeLinecap="round"
      fill="none"
    />
    <g stroke="#4A3326" strokeWidth="1.15" strokeLinecap="round" opacity="0.56">
      <path d={`M${cx - 17.5} ${cy + 2.8} L${cx - 23.2} ${cy + 1.6}`} />
      <path d={`M${cx - 17.2} ${cy + 5.5} L${cx - 22.8} ${cy + 7}`} />
      <path d={`M${cx + 17.5} ${cy + 2.8} L${cx + 23.2} ${cy + 1.6}`} />
      <path d={`M${cx + 17.2} ${cy + 5.5} L${cx + 22.8} ${cy + 7}`} />
    </g>
  </g>
);

export const KittenIllustration: React.FC<{
  activity: KittenActivity | 'awake';
  idPrefix: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ activity, idPrefix, className = '', style }) => {
  const fur = `url(#${idPrefix}-fur)`;
  const tail = `url(#${idPrefix}-tail)`;
  const cheek = `url(#${idPrefix}-cheek)`;
  const yarn = `url(#${idPrefix}-yarn)`;

  return (
    <svg
      viewBox="0 0 132 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`overflow-visible ${className}`}
      style={style}
      aria-hidden="true"
    >
      <KittenDefs idPrefix={idPrefix} />

      {/* Ground contact shadow */}
      <ellipse
        cx={activity === 'hunt' ? 72 : activity === 'play' ? 76 : 68}
        cy="64.5"
        rx={activity === 'jump' ? 25 : 38}
        ry={activity === 'jump' ? 3.8 : 4.8}
        fill="#1C1917"
        fillOpacity={activity === 'jump' ? 0.08 : 0.12}
        className={activity === 'jump' ? 'kitten-shadow-jump' : undefined}
      />

      {/* WALK (marching cheerfully across the screen!) */}
      {activity === 'walk' && (
        <g className="kitten-walk-body">
          {/* Happy upright swaying tail */}
          <g className="kitten-tail-awake">
            <path
              d="M94 45 C106 42, 113 28, 108 18 C105 13, 99 16, 101 21 C102 26, 101 35, 91 39"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={tail}
            />
          </g>
          {/* Back alternating marching paws */}
          <g className="kitten-walk-legs-b">
            <rect x="82" y="51" width="9" height="13.5" rx="4.5" fill="#F2C088" stroke="#4A3326" strokeWidth="2" />
            <rect x="52" y="51" width="9" height="13.5" rx="4.5" fill="#F2C088" stroke="#4A3326" strokeWidth="2" />
          </g>
          {/* Torso */}
          <path
            d="M42 46 C42 33, 56 29, 75 30 C92 31, 99 38, 97 49 C95 56, 51 57, 42 46 Z"
            fill={fur}
            stroke="#4A3326"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M66 30.5 C68 34, 67 38, 65 41 M76 31.2 C78 34.8, 77 38.8, 75 42 M86 33.5 C88 36.8, 87 40.5, 85 43"
            stroke="#C5773A"
            strokeWidth="2.8"
            strokeLinecap="round"
            opacity="0.45"
          />
          {/* Front alternating marching paws */}
          <g className="kitten-walk-legs-a">
            <rect x="74" y="51" width="9" height="14" rx="4.5" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
            <rect x="44" y="51" width="9" height="14" rx="4.5" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          </g>
          {/* Curious forward-facing head */}
          <g>
            <path d="M32 28 L28 13 C27.8 11.2, 30 10.4, 31.6 11.6 L41 20" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M32.5 24 L31.6 15.8 L38 20.5 Z" fill="#F4AAB4" opacity="0.88" />
            <path d="M55 20.5 L61 11.6 C62.4 10.2, 64.6 11, 64.6 13 L63.5 28" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M57.5 21.5 L61.6 15.8 L61.5 23.2 Z" fill="#F4AAB4" opacity="0.88" />
            <ellipse cx="47.5" cy="34.5" rx="19.5" ry="15.8" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="35.5" cy="38" rx="4.2" ry="2.6" fill={cheek} />
            <ellipse cx="59.5" cy="38" rx="4.2" ry="2.6" fill={cheek} />
            <KittenFaceFeatures cx={47.5} cy={34.5} mood="blink" />
          </g>
        </g>
      )}

      {/* SLEEP */}
      {(activity === 'sleep' || activity === 'awake') && (
        <g>
          {activity === 'sleep' && (
            <g fill="#6B5A4E" fontFamily="Outfit, sans-serif" fontWeight="600">
              <text x="90" y="25" fontSize="11.5" opacity="0.82" className="kitten-z1">
                z
              </text>
              <text x="100" y="16" fontSize="9" opacity="0.62" className="kitten-z2">
                z
              </text>
              <text x="108" y="9" fontSize="7" opacity="0.44" className="kitten-z3">
                z
              </text>
            </g>
          )}
          <g className={activity === 'awake' ? 'kitten-tail-awake' : 'kitten-tail'}>
            <path
              d="M90 54 C104 55, 114 47, 111 39 C109 34, 102 34, 100 39 C99 42, 101 46, 94 48"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={tail}
            />
            <path
              d="M107.5 36.6 C109.2 36.2, 110.8 37.8, 110.2 40.4"
              stroke="#FFF8EE"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.85"
            />
          </g>
          <g className={activity === 'awake' ? 'kitten-body-awake' : 'kitten-breathe'}>
            <path
              d="M35 57 C33 42, 48 30, 70 31 C91 32, 100 43, 98 57 C97 62, 91 64, 80 64 L45 64 C38 64, 35 61, 35 57 Z"
              fill={fur}
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path d="M54 61 C58 52, 78 52, 86 61" fill="#FFF9F0" fillOpacity="0.68" />
            <path
              d="M64 32.5 C66 36, 65 40, 62.5 43 M73 32.5 C75 37, 74 41.5, 71 44.5 M82 35 C84 39, 83 43, 80.5 45.5"
              stroke="#C5773A"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.44"
            />
          </g>
          <g className={activity === 'awake' ? 'kitten-head-awake' : 'kitten-head-sleep'}>
            <path d="M33 38 L30 22 C29.8 20.2, 32 19.3, 33.5 20.5 L43 28.5" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M33.5 33 L32.8 24.6 L39.2 29.4 Z" fill="#F4AAB4" opacity="0.88" />
            <path d="M56 29.5 L62 20.5 C63.2 19, 65.5 19.7, 65.6 21.6 L65 36" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M58.5 30.2 L62.6 24.5 L62.6 32.2 Z" fill="#F4AAB4" opacity="0.88" />
            <ellipse cx="48.5" cy="44.5" rx="20.5" ry="17.2" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="36" cy="48.2" rx="4.5" ry="2.8" fill={cheek} />
            <ellipse cx="61" cy="48.2" rx="4.5" ry="2.8" fill={cheek} />
            <KittenFaceFeatures cx={48.5} cy={44.5} mood={activity === 'awake' ? 'blink' : 'sleep'} />
          </g>
          <g>
            <ellipse cx="39.5" cy="63.5" rx="6.2" ry="4.4" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
            <ellipse cx="58.5" cy="63.5" rx="6.2" ry="4.4" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          </g>
        </g>
      )}

      {/* JUMP */}
      {activity === 'jump' && (
        <g className="kitten-jump-arc">
          <g className="kitten-tail-awake">
            <path
              d="M88 42 C104 38, 114 25, 108 16 C105 12, 99 15, 101 21 C102 25, 98 33, 86 35"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={tail}
            />
          </g>
          <ellipse cx="86" cy="52" rx="6.5" ry="4.2" transform="rotate(34 86 52)" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <ellipse cx="77" cy="55" rx="6" ry="3.8" transform="rotate(24 77 55)" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <path
            d="M42 44 C41 29, 57 22, 76 26 C92 29, 96 41, 88 49 C80 56, 52 55, 42 44 Z"
            fill={fur}
            stroke="#4A3326"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M66 26.5 C68 30, 67 34, 65 37 M76 28.5 C77 32, 76 36, 74 39"
            stroke="#C5773A"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.45"
          />
          <ellipse cx="36" cy="48" rx="5.8" ry="3.8" transform="rotate(-32 36 48)" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <ellipse cx="52" cy="52" rx="5.8" ry="3.8" transform="rotate(-14 52 52)" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <g>
            <path d="M36 25 L31 9 C30.8 7, 33.4 6.2, 35 7.8 L44 17" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M35.5 21 L34 11.4 L41 17 Z" fill="#F4AAB4" opacity="0.9" />
            <path d="M58 17.5 L64 8.5 C65.4 6.8, 67.8 7.8, 67.8 9.8 L66.5 25" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M60.5 18.6 L64.8 12.2 L64.5 20.5 Z" fill="#F4AAB4" opacity="0.9" />
            <ellipse cx="51" cy="31.5" rx="19.5" ry="16.2" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="39" cy="35" rx="4.2" ry="2.6" fill={cheek} />
            <ellipse cx="63" cy="35" rx="4.2" ry="2.6" fill={cheek} />
            <KittenFaceFeatures cx={51} cy={31.5} mood="happy" />
          </g>
        </g>
      )}

      {/* PLAY */}
      {activity === 'play' && (
        <g>
          <path
            d="M36 62 C44 66, 51 58, 60 64"
            stroke="#C95E84"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
            opacity="0.72"
          />
          <g className="kitten-yarn-roll">
            <circle cx="24" cy="54.5" r="9.5" fill={yarn} stroke="#4A3326" strokeWidth="1.9" />
            <path
              d="M16.5 52 C21 49, 28 50, 32 54 M17.5 58 C22 55, 29 56, 32.5 59 M22 45.5 C26 50, 27 57, 23 63.5"
              stroke="#FFF1F6"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.82"
              fill="none"
            />
          </g>
          <g className="kitten-tail-awake">
            <path
              d="M96 52 C110 50, 120 39, 117 29 C115 24, 108 24, 107 30 C106 34, 106 43, 96 46"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={tail}
            />
          </g>
          <path
            d="M52 57 C50 40, 66 28, 84 31 C100 34, 104 47, 99 61 C97 64, 91 64, 82 64 L59 64 C54 64, 52 61, 52 57 Z"
            fill={fur}
            stroke="#4A3326"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M78 32 C79 36, 78 40, 76 43 M87 35 C88 39, 87 43, 85 46"
            stroke="#C5773A"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.45"
          />
          <g className="kitten-bat-paw">
            <path
              d="M53 50 L36 53 C32 54, 31 58.5, 36 59.5 L54 58"
              fill="#FFFBF5"
              stroke="#4A3326"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>
          <ellipse cx="64" cy="63.5" rx="6" ry="4.2" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <g className="kitten-head-play">
            <path d="M44 33 L41 18 C40.8 16.2, 43 15.3, 44.5 16.6 L53.5 24.5" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M44.5 28.5 L44 20.5 L50 25 Z" fill="#F4AAB4" opacity="0.88" />
            <path d="M67 25 L73 16.5 C74.3 15, 76.5 15.8, 76.6 17.8 L75.6 32" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M69.2 26 L73.5 20.4 L73.2 28 Z" fill="#F4AAB4" opacity="0.88" />
            <ellipse cx="59.5" cy="40" rx="19.5" ry="16.4" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="47.5" cy="43.5" rx="4.2" ry="2.6" fill={cheek} />
            <ellipse cx="71.5" cy="43.5" rx="4.2" ry="2.6" fill={cheek} />
            <KittenFaceFeatures cx={59.5} cy={40} mood="blink" />
          </g>
        </g>
      )}

      {/* HUNT */}
      {activity === 'hunt' && (
        <g>
          <g className="kitten-butterfly">
            <ellipse cx="17" cy="24" rx="5.2" ry="3.8" transform="rotate(-24 17 24)" fill="#7DD3FC" stroke="#0369A1" strokeWidth="1.2" />
            <ellipse cx="25" cy="23.5" rx="4.5" ry="3.4" transform="rotate(28 25 23.5)" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
            <ellipse cx="21" cy="26.2" rx="1.6" ry="3.4" fill="#4A3326" />
          </g>
          <g className="kitten-tail-hunt">
            <path
              d="M102 47 C114 43, 120 33, 114 25 C111 21, 106 23, 108 28 C109 32, 106 38, 99 41"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={tail}
            />
          </g>
          <g className="kitten-hunt-crouch">
            <path
              d="M42 60 C42 46, 56 38, 76 39 C95 40, 106 47, 104 59 C103 63, 96 64, 86 64 L49 64 C44 64, 42 62, 42 60 Z"
              fill={fur}
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M68 40 C70 43.5, 69 47, 67 50 M78 40 C80 44, 79 47.5, 77 50.5 M88 42 C90 45.5, 89 48.5, 87 51"
              stroke="#C5773A"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.45"
            />
            <ellipse cx="42" cy="63.5" rx="6.4" ry="3.8" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
            <ellipse cx="62" cy="63.5" rx="6" ry="3.8" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
            <path d="M36 39 L30 27 C29.5 25.4, 31.8 24.4, 33.4 25.5 L44 32" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M36 35 L33.5 28.5 L40.5 32.5 Z" fill="#F4AAB4" opacity="0.88" />
            <path d="M58 32.5 L66 25.5 C67.6 24.2, 69.8 25.4, 69.2 27.2 L65.5 39" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M60.6 33.4 L65.8 29 L64 35.8 Z" fill="#F4AAB4" opacity="0.88" />
            <ellipse cx="50" cy="46.5" rx="19.5" ry="15.5" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="38" cy="49.5" rx="4" ry="2.4" fill={cheek} />
            <ellipse cx="62" cy="49.5" rx="4" ry="2.4" fill={cheek} />
            <KittenFaceFeatures cx={50} cy={46.5} mood="focused" />
          </g>
        </g>
      )}

      {/* STRETCH */}
      {activity === 'stretch' && (
        <g className="kitten-stretch-bow">
          <path
            d="M101 38 C110 27, 114 14, 106 10 C101 8, 97 13, 101 18 C104 22, 101 29, 95 34"
            stroke="#4A3326"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill={tail}
          />
          <path
            d="M42 58 C56 54, 72 34, 88 34 C101 34, 107 43, 103 61 C102 64, 96 64, 92 64 C88 64, 88 55, 84 52 C74 52, 64 62, 50 64 L32 64 C26 64, 24 58.5, 31 58 Z"
            fill={fur}
            stroke="#4A3326"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M78 36 C80 40, 80 44, 78 47 M88 35.5 C90 40, 90 44.5, 88 47.5"
            stroke="#C5773A"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.45"
          />
          <ellipse cx="29" cy="63" rx="7.2" ry="3.8" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <ellipse cx="97" cy="63" rx="6.2" ry="4" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <path d="M35 38 L31 24 C30.8 22.4, 33 21.4, 34.6 22.5 L43 29.5" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M35.5 34 L34.4 26.2 L40.5 30 Z" fill="#F4AAB4" opacity="0.88" />
          <path d="M55 29.5 L62 22 C63.4 20.6, 65.6 21.5, 65.5 23.4 L63 38" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M57.6 30.8 L62 25.5 L61.5 32.8 Z" fill="#F4AAB4" opacity="0.88" />
          <ellipse cx="48" cy="44" rx="18.2" ry="15" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
          <ellipse cx="37" cy="47.2" rx="3.8" ry="2.3" fill={cheek} />
          <ellipse cx="59" cy="47.2" rx="3.8" ry="2.3" fill={cheek} />
          <KittenFaceFeatures cx={48} cy={44} mood="happy" />
        </g>
      )}

      {/* GROOM */}
      {activity === 'groom' && (
        <g>
          <g className="kitten-tail">
            <path
              d="M84 61 C100 62, 108 55, 106 47 C104 42, 97 43, 96 48 C95 52, 94 56, 84 56"
              stroke="#4A3326"
              strokeWidth="2.1"
              strokeLinecap="round"
              fill={tail}
            />
          </g>
          <path
            d="M48 61 C47 45, 55 34, 68 34 C81 34, 90 45, 89 61 C88 64, 82 64, 74 64 L57 64 C51 64, 48 63, 48 61 Z"
            fill={fur}
            stroke="#4A3326"
            strokeWidth="2.1"
          />
          <ellipse cx="68" cy="54" rx="11" ry="9" fill="#FFF9F0" fillOpacity="0.82" />
          <g>
            <path d="M52 24 L49 9 C48.8 7.2, 51 6.4, 52.6 7.8 L61 15.5" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M52.5 20.5 L51.8 12 L58 16.5 Z" fill="#F4AAB4" opacity="0.88" />
            <path d="M74 15.5 L80.5 7.8 C82 6.4, 84.2 7.2, 84 9.2 L82.5 24" fill={fur} stroke="#4A3326" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M76.5 16.6 L80.8 11.4 L80.5 19.2 Z" fill="#F4AAB4" opacity="0.88" />
            <ellipse cx="67.5" cy="29.5" rx="18.8" ry="15.8" fill={fur} stroke="#4A3326" strokeWidth="2.1" />
            <ellipse cx="56" cy="32.8" rx="4" ry="2.4" fill={cheek} />
            <ellipse cx="79" cy="32.8" rx="4" ry="2.4" fill={cheek} />
            <KittenFaceFeatures cx={67.5} cy={29.5} mood="happy" />
          </g>
          <ellipse cx="77" cy="63.5" rx="6" ry="4" fill="#FFFBF5" stroke="#4A3326" strokeWidth="2" />
          <g className="kitten-groom-paw">
            <path
              d="M54 52 C51 45, 53 38, 59 38 C63 38, 63 44, 59 49 L58 63 L52 63 Z"
              fill="#FFFBF5"
              stroke="#4A3326"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="57.5" cy="40.5" r="2.2" fill="#F4AAB4" opacity="0.9" />
          </g>
        </g>
      )}
    </svg>
  );
};

export const SleepingKittenBuddy: React.FC<SleepingKittenBuddyProps> = ({
  loans,
  history,
  budgets,
  notesOpen,
  onNotesOpenChange,
  onOpenLoans,
  onOpenAnalysis,
}) => {
  const [activity, setActivity] = useState<KittenActivity>('play');
  const [ledgeWidth, setLedgeWidth] = useState(520);
  const [x, setX] = useState(390);
  const [ready, setReady] = useState(false);
  const [facingRight, setFacingRight] = useState(false);
  const [walkDurationMs, setWalkDurationMs] = useState(2200);
  const [reactionTick, setReactionTick] = useState(0);
  const [lastReaction, setLastReaction] = useState<string | null>(null);
  const [bopping, setBopping] = useState(false);

  const ledgeRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const xRef = useRef(x);
  const ledgeWidthRef = useRef(ledgeWidth);
  const facingRef = useRef(facingRight);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const holdTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);
  const wanderTimerRef = useRef<number | null>(null);

  useEffect(() => {
    xRef.current = x;
  }, [x]);

  useEffect(() => {
    ledgeWidthRef.current = ledgeWidth;
  }, [ledgeWidth]);

  useEffect(() => {
    facingRef.current = facingRight;
  }, [facingRight]);

  const reminders = useMemo(
    () => buildKittenReminders(loans, history, budgets),
    [loans, history, budgets]
  );

  const meta = getKittenMeta(activity);

  const clearWanderTimer = useCallback(() => {
    if (wanderTimerRef.current !== null) {
      window.clearTimeout(wanderTimerRef.current);
      wanderTimerRef.current = null;
    }
  }, []);

  // Measure the Record transaction card width and keep the kitten strictly inside its top ledge
  useEffect(() => {
    const el = ledgeRef.current;
    if (!el) return;

    const applyWidth = (w: number) => {
      if (w <= 0) return;
      const spriteW = getSpriteWidth(w);
      const range = computeLedgeRoamingRange(w, spriteW);
      setLedgeWidth(w);
      setX((prev) => {
        if (!initializedRef.current) {
          initializedRef.current = true;
          return Math.round(Math.max(range.minX, range.maxX - 8));
        }
        return Math.round(Math.max(range.minX, Math.min(range.maxX, prev)));
      });
      setReady(true);
    };

    applyWidth(el.clientWidth);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === 'number') applyWidth(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const startRandomWalk = useCallback(() => {
    const width = ledgeWidthRef.current;
    const spriteW = getSpriteWidth(width);
    const range = computeLedgeRoamingRange(width, spriteW);
    const currentX = xRef.current;
    const nextX = pickRandomLedgeX(range, currentX);
    const duration = computeWalkDurationMs(currentX, nextX);
    setFacingRight(shouldFaceRight(currentX, nextX, facingRef.current));
    setWalkDurationMs(duration);
    setActivity('walk');
    setX(nextX);
  }, []);

  // Autonomous ledge roaming loop: walk along top of Record transaction -> random activity -> walk again
  useEffect(() => {
    if (notesOpen || !ready) return;
    clearWanderTimer();

    if (activity === 'walk') {
      wanderTimerRef.current = window.setTimeout(() => {
        setActivity(pickRandomIdleActivity('walk'));
      }, walkDurationMs + 80);
    } else {
      const stayMs = computeActivityDurationMs(activity);
      wanderTimerRef.current = window.setTimeout(() => {
        if (Math.random() < 0.72) {
          startRandomWalk();
        } else {
          setActivity((prev) => pickRandomIdleActivity(prev));
        }
      }, stayMs);
    }

    return clearWanderTimer;
  }, [activity, walkDurationMs, notesOpen, ready, startRandomWalk, clearWanderTimer]);

  // Clear floating reaction puff
  useEffect(() => {
    if (!lastReaction) return;
    const t = window.setTimeout(() => setLastReaction(null), 1100);
    return () => window.clearTimeout(t);
  }, [lastReaction, reactionTick]);

  // Clear tap spring bounce
  useEffect(() => {
    if (!bopping) return;
    const t = window.setTimeout(() => setBopping(false), 320);
    return () => window.clearTimeout(t);
  }, [bopping]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      clearWanderTimer();
    };
  }, [clearWanderTimer]);

  useEffect(() => {
    if (!notesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onNotesOpenChange(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notesOpen, onNotesOpenChange]);

  const showReaction = (act: KittenActivity) => {
    setLastReaction(getKittenMeta(act).reaction);
    setReactionTick((t) => t + 1);
    setBopping(true);
  };

  const triggerManualActivity = (act: KittenActivity) => {
    clearWanderTimer();
    if (act === 'walk') {
      showReaction('walk');
      startRandomWalk();
      return;
    }
    setActivity(act);
    showReaction(act);
  };

  const handlePointerDown = () => {
    didLongPressRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onNotesOpenChange(true);
    }, 520);
  };

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleTap = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    clearWanderTimer();
    if (Math.random() < 0.48) {
      showReaction('walk');
      startRandomWalk();
    } else {
      const next = pickRandomIdleActivity(activity);
      setActivity(next);
      showReaction(next);
    }
  };

  const handleGoLoans = () => {
    onNotesOpenChange(false);
    onOpenLoans?.();
  };

  const handleGoAnalysis = () => {
    onNotesOpenChange(false);
    onOpenAnalysis?.();
  };

  const spriteWidth = getSpriteWidth(ledgeWidth);

  return (
    <>
      {/* Strictly scoped horizontal ledge directly along the top edge of Record transaction */}
      <div
        ref={ledgeRef}
        className="pointer-events-none relative h-[52px] w-full overflow-visible sm:h-[60px]"
        aria-live="off"
      >
        <div
          className="pointer-events-auto absolute bottom-[-9px] left-0 z-20 will-change-transform sm:bottom-[-10px]"
          style={{
            transform: `translate3d(${x}px, 0, 0)`,
            transition:
              activity === 'walk'
                ? `transform ${walkDurationMs}ms linear`
                : 'transform 260ms cubic-bezier(0.22, 1.2, 0.36, 1)',
            opacity: ready ? 1 : 0,
          }}
        >
          <button
            ref={triggerRef}
            type="button"
            onPointerDown={handlePointerDown}
            onPointerUp={clearHold}
            onPointerLeave={clearHold}
            onPointerCancel={clearHold}
            onClick={handleTap}
            onDoubleClick={() => onNotesOpenChange(true)}
            aria-label={`Kitten is ${meta.caption.toLowerCase()}. Tap to play, hold for reminders.`}
            title={`${meta.caption} · Tap to play, hold for reminders`}
            data-activity={activity}
            data-x={x}
            className="group relative flex min-h-[44px] min-w-[44px] cursor-pointer items-end justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {lastReaction && (
              <span
                key={reactionTick}
                aria-hidden="true"
                className="kitten-reaction-pop pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 font-display text-sm font-bold text-rose-500"
              >
                {lastReaction}
              </span>
            )}

            <div
              className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1.2,0.36,1)] ${
                bopping ? 'scale-110' : 'scale-100'
              }`}
              style={{ transform: facingRight ? 'scaleX(-1)' : 'scaleX(1)' }}
            >
              <KittenIllustration
                activity={activity}
                idPrefix="ledge-roam-cat"
                style={{ width: `${spriteWidth}px` }}
                className="h-auto drop-shadow-[0_6px_12px_rgba(28,25,23,0.12)]"
              />
            </div>
          </button>
        </div>
      </div>

      {notesOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:items-start sm:justify-center sm:pt-20"
            role="dialog"
            aria-modal="true"
            aria-label="Kitten money reminders"
          >
            <div
              className="animate-backdrop fixed inset-0 bg-[#1C1917]/28 backdrop-blur-[3px]"
              onClick={() => onNotesOpenChange(false)}
              aria-hidden="true"
            />
            <div className="infographic-popup-enter glass-sheet relative z-10 flex max-h-[84vh] w-full max-w-md flex-col overflow-hidden rounded-3xl">
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[#1C1917]/[0.07] px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => triggerManualActivity(pickRandomIdleActivity(activity))}
                    aria-label="Play with kitten"
                    className="shrink-0 rounded-xl transition-transform active:scale-95"
                  >
                    <KittenIllustration
                      activity={activity === 'sleep' ? 'awake' : activity}
                      idPrefix="modal-cat"
                      className="h-10 w-[68px]"
                    />
                  </button>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold leading-tight text-[#1C1917]">
                      Kitten&apos;s notes
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[#57534E]">{meta.caption}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNotesOpenChange(false)}
                  aria-label="Close kitten reminders"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#1C1917]/[0.08] bg-white/80 text-[#57534E] transition-colors hover:bg-white hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Interactive activity picker */}
              <div className="flex flex-wrap gap-1.5 border-b border-[#1C1917]/[0.07] bg-white/35 px-5 py-2.5">
                {ALL_PICKER_ACTIVITIES.map((act) => {
                  const active = activity === act;
                  return (
                    <button
                      key={act}
                      type="button"
                      aria-pressed={active}
                      onClick={() => triggerManualActivity(act)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-all whitespace-nowrap active:scale-95 ${
                        active
                          ? 'border-amber-300/90 bg-amber-50/90 text-amber-900 shadow-[0_2px_6px_rgba(217,119,6,0.12)]'
                          : 'border-white/75 bg-white/60 text-[#57534E] hover:bg-white hover:text-[#1C1917]'
                      }`}
                    >
                      {KITTEN_ACTIVITY_META[act].label}
                    </button>
                  );
                })}
              </div>

              {/* Reminders body */}
              <div className="flex-1 divide-y divide-[#1C1917]/[0.07] overflow-y-auto px-5 py-2">
                {!reminders.hasAnyActivity ? (
                  <p className="py-8 text-center text-sm leading-relaxed text-[#57534E]">
                    All caught up. No open loans to ask for or pay back, and no spending logged
                    yet this month.
                  </p>
                ) : (
                  <>
                    <section aria-label="Ask from borrowers" className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
                          <ArrowDownLeft
                            className="h-3.5 w-3.5 text-emerald-700"
                            aria-hidden="true"
                          />
                          <span>Ask from borrowers</span>
                        </div>
                        {reminders.totalToCollect > 0 && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                            ₹{fmt(reminders.totalToCollect)}
                          </span>
                        )}
                      </div>
                      {reminders.collectFromBorrowers.length === 0 ? (
                        <p className="mt-1.5 text-xs text-[#78716C]">
                          Nobody owes you money right now.
                        </p>
                      ) : (
                        <ul className="mt-2 divide-y divide-[#1C1917]/[0.05]">
                          {reminders.collectFromBorrowers.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#1C1917]">
                                  Ask {item.person}
                                </p>
                                <p className="truncate text-[11px] text-[#78716C]">
                                  {item.note ? `${item.note} · ` : ''}
                                  {item.ageLabel} · from {item.bucketLabel}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-emerald-700">
                                ₹{fmt(item.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section aria-label="Pay back loans" className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
                          <ArrowUpRight
                            className="h-3.5 w-3.5 text-rose-700"
                            aria-hidden="true"
                          />
                          <span>Give money back</span>
                        </div>
                        {reminders.totalToPayBack > 0 && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-rose-700">
                            ₹{fmt(reminders.totalToPayBack)}
                          </span>
                        )}
                      </div>
                      {reminders.payBackToLenders.length === 0 ? (
                        <p className="mt-1.5 text-xs text-[#78716C]">
                          You don&apos;t owe anyone money right now.
                        </p>
                      ) : (
                        <ul className="mt-2 divide-y divide-[#1C1917]/[0.05]">
                          {reminders.payBackToLenders.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#1C1917]">
                                  Return to {item.person}
                                </p>
                                <p className="truncate text-[11px] text-[#78716C]">
                                  {item.note ? `${item.note} · ` : ''}
                                  {item.ageLabel} · into {item.bucketLabel}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-rose-700">
                                ₹{fmt(item.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section aria-label="Where you spend more" className="py-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
                        <TrendingUp className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                        <span>Where you spend more</span>
                      </div>
                      {reminders.spendingAlerts.length === 0 ? (
                        <p className="mt-1.5 text-xs text-[#78716C]">
                          No expenses logged yet this month.
                        </p>
                      ) : (
                        <ul className="mt-2 space-y-2.5">
                          {reminders.spendingAlerts.map((alert) => (
                            <li key={alert.id} className="flex items-start gap-2.5">
                              <span
                                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_DOT[alert.tone]}`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium leading-snug text-[#1C1917]">
                                  {alert.title}
                                </p>
                                <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
                                  {alert.detail}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </>
                )}
              </div>

              {(onOpenLoans || onOpenAnalysis) && (
                <div className="grid grid-cols-2 gap-2 border-t border-[#1C1917]/[0.07] bg-white/40 px-5 py-3">
                  {onOpenLoans && (
                    <button
                      type="button"
                      onClick={handleGoLoans}
                      className="glass-btn h-10 rounded-xl text-xs font-semibold text-[#1C1917] whitespace-nowrap active:scale-[0.98]"
                    >
                      Open Loans
                    </button>
                  )}
                  {onOpenAnalysis && (
                    <button
                      type="button"
                      onClick={handleGoAnalysis}
                      className="glass-btn h-10 rounded-xl text-xs font-semibold text-[#1C1917] whitespace-nowrap active:scale-[0.98]"
                    >
                      Open Analysis
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
