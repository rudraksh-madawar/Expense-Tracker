export type KittenActivity =
  | 'sleep'
  | 'walk'
  | 'play'
  | 'jump'
  | 'hunt'
  | 'stretch'
  | 'groom';

export type KittenIdleActivity = Exclude<KittenActivity, 'walk'>;

export interface LedgeRoamingRange {
  minX: number;
  maxX: number;
}

export interface KittenActivityMeta {
  id: KittenActivity;
  label: string;
  caption: string;
  minDurationMs: number;
  maxDurationMs: number;
  reaction: string;
}

export const KITTEN_IDLE_ACTIVITIES: readonly KittenIdleActivity[] = [
  'sleep',
  'play',
  'jump',
  'hunt',
  'stretch',
  'groom',
] as const;

export const KITTEN_ACTIVITY_META: Record<KittenActivity, KittenActivityMeta> = {
  sleep: {
    id: 'sleep',
    label: 'Sleep',
    caption: 'Taking a cozy nap',
    minDurationMs: 5500,
    maxDurationMs: 9000,
    reaction: 'z',
  },
  walk: {
    id: 'walk',
    label: 'Walk',
    caption: 'Strolling across the ledge',
    minDurationMs: 1400,
    maxDurationMs: 4600,
    reaction: '♪',
  },
  jump: {
    id: 'jump',
    label: 'Jump',
    caption: 'Doing a happy hop',
    minDurationMs: 3600,
    maxDurationMs: 5800,
    reaction: '!',
  },
  play: {
    id: 'play',
    label: 'Play',
    caption: 'Batting a yarn ball',
    minDurationMs: 4800,
    maxDurationMs: 8000,
    reaction: '♪',
  },
  hunt: {
    id: 'hunt',
    label: 'Hunt',
    caption: 'Chasing a butterfly',
    minDurationMs: 4800,
    maxDurationMs: 7600,
    reaction: '✦',
  },
  stretch: {
    id: 'stretch',
    label: 'Stretch',
    caption: 'Big cozy stretch',
    minDurationMs: 3800,
    maxDurationMs: 6200,
    reaction: '♥',
  },
  groom: {
    id: 'groom',
    label: 'Groom',
    caption: 'Cleaning tiny paws',
    minDurationMs: 4500,
    maxDurationMs: 7200,
    reaction: '♥',
  },
};

/**
 * Computes safe horizontal roaming bounds along the top glass border of the Record transaction card.
 */
export function computeLedgeRoamingRange(
  ledgeWidth: number,
  spriteWidth: number
): LedgeRoamingRange {
  const padX = 10;
  const minX = padX;
  const maxX = Math.max(minX, Math.round(ledgeWidth - spriteWidth - padX));
  return { minX, maxX };
}

/**
 * Picks a random horizontal destination along the Record transaction top ledge,
 * ensuring the kitten moves a noticeable distance across the card rim.
 */
export function pickRandomLedgeX(
  range: LedgeRoamingRange,
  currentX: number,
  seed: number = Math.random()
): number {
  const span = Math.max(1, range.maxX - range.minX);
  const s = Math.max(0, Math.min(0.999999, seed));
  let x = range.minX + s * span;
  const minStep = Math.min(140, span * 0.38);

  if (Math.abs(x - currentX) < minStep && span > 30) {
    const mid = range.minX + span / 2;
    x = currentX < mid ? range.maxX - s * (span * 0.28) : range.minX + s * (span * 0.28);
  }

  return Math.round(Math.max(range.minX, Math.min(range.maxX, x)));
}

/**
 * Natural walking duration (~85 px/s) clamped so short and full-card strolls both look smooth.
 */
export function computeWalkDurationMs(fromX: number, toX: number): number {
  const dist = Math.abs(toX - fromX);
  const raw = Math.round((dist / 85) * 1000);
  return Math.max(1100, Math.min(4600, raw));
}

export function pickRandomIdleActivity(
  previous: KittenActivity,
  seed: number = Math.random()
): KittenIdleActivity {
  const candidates = KITTEN_IDLE_ACTIVITIES.filter((a) => a !== previous);
  const clamped = Math.max(0, Math.min(0.999999, seed));
  return candidates[Math.floor(clamped * candidates.length)] ?? 'play';
}

export function computeActivityDurationMs(
  activity: KittenActivity,
  seed: number = Math.random()
): number {
  const meta = KITTEN_ACTIVITY_META[activity];
  const clamped = Math.max(0, Math.min(0.999999, seed));
  return Math.round(meta.minDurationMs + clamped * (meta.maxDurationMs - meta.minDurationMs));
}

/**
 * Our base kitten SVG faces LEFT, so flip horizontally when walking right.
 */
export function shouldFaceRight(fromX: number, toX: number, fallback: boolean): boolean {
  if (Math.abs(toX - fromX) < 6) return fallback;
  return toX > fromX;
}

export function getKittenMeta(activity: KittenActivity): KittenActivityMeta {
  return KITTEN_ACTIVITY_META[activity] ?? KITTEN_ACTIVITY_META.sleep;
}
