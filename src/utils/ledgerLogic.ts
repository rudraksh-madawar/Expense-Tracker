import type {
  BreakdownItem,
  BucketKey,
  BucketMeta,
  CustomCategories,
  HistoryEntry,
  LedgerState,
  LoanChartMode,
  LoanRecord,
  LoanSubtype,
  ModeKey,
  MonthlyTotals,
  RadialSegment,
  TransferTag,
} from '../types/ledger';

export const BUCKETS: Record<BucketKey, BucketMeta> = {
  sbi: { key: 'sbi', label: 'SBI', dot: '#4f46e5', description: 'Primary bank' },
  bom: { key: 'bom', label: 'BOM', dot: '#059669', description: 'Secondary bank' },
  cash: { key: 'cash', label: 'Cash', dot: '#d97706', description: 'Physical wallet' },
  coins: { key: 'coins', label: 'Coins', dot: '#ea580c', description: 'Loose change' },
  savings: { key: 'savings', label: 'Savings', dot: '#7c3aed', description: 'Reserve fund' },
};

export const BUCKET_KEYS: BucketKey[] = ['sbi', 'bom', 'cash', 'coins', 'savings'];

export const MODE_TO_BUCKET: Record<Exclude<ModeKey, 'other'>, BucketKey> = {
  sbi_upi: 'sbi',
  sbi_atm: 'sbi',
  bom_upi: 'bom',
  bom_atm: 'bom',
  cash: 'cash',
  coins: 'coins',
  savings: 'savings',
};

export const MODE_LABEL: Record<ModeKey, string> = {
  sbi_upi: 'SBI UPI',
  sbi_atm: 'SBI ATM',
  bom_upi: 'BOM UPI',
  bom_atm: 'BOM ATM',
  cash: 'Cash',
  coins: 'Coins',
  savings: 'Savings',
  other: 'Other',
};

export const MODES_IN: ModeKey[] = ['sbi_upi', 'bom_upi', 'cash', 'coins', 'savings', 'other'];
export const MODES_OUT: ModeKey[] = [
  'sbi_upi',
  'bom_upi',
  'sbi_atm',
  'bom_atm',
  'cash',
  'coins',
  'savings',
  'other',
];

export const DEFAULT_CATEGORIES: CustomCategories = {
  out: ['Diet Coke', 'Clothes', 'Skincare', 'Food', 'Snacks', 'Travel', 'Mummy', 'Papa'],
  in: ['Mummy', 'Papa', 'Miscellaneous'],
};

export const PAIDBY_QUICK = ['Papa', 'Mummy'];

export const TRANSFER_TAGS: TransferTag[] = [
  { label: 'ATM Withdrawal', from: 'sbi', to: 'cash' },
  { label: 'Paid UPI, Got Cash', from: 'sbi', to: 'cash' },
  { label: 'Gave Cash, Got UPI', from: 'cash', to: 'sbi' },
  { label: 'Deposit', from: 'cash', to: 'sbi' },
];

export const CAT_PALETTE = [
  '#e11d48',
  '#ea580c',
  '#d97706',
  '#7c3aed',
  '#4f46e5',
  '#059669',
  '#0284c7',
  '#db2777',
];

export const DEFAULT_BALANCES: Record<BucketKey, number> = {
  sbi: 2109.32,
  bom: 875,
  cash: 510,
  coins: 20,
  savings: 13500,
};

export const ZERO_BALANCES: Record<BucketKey, number> = {
  sbi: 0,
  bom: 0,
  cash: 0,
  coins: 0,
  savings: 0,
};

export function createInitialState(): LedgerState {
  return {
    balances: { ...DEFAULT_BALANCES },
    history: [],
    loans: [],
    monthlyArchive: {},
    categories: {
      out: [...DEFAULT_CATEGORIES.out],
      in: [...DEFAULT_CATEGORIES.in],
    },
    budgets: {
      monthlyLimit: null,
      dailyLimit: null,
      categories: {},
    },
  };
}

/** Round to 2 decimal places (paise) and prevent -0. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) || Math.abs(rounded) < 0.005 ? 0 : rounded;
}

export function isBucketKey(value: unknown): value is BucketKey {
  return typeof value === 'string' && value in BUCKETS;
}

export function isModeKey(value: unknown): value is ModeKey {
  return typeof value === 'string' && value in MODE_LABEL;
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Standard Indian currency formatting without symbol. */
export function fmt(n: number): string {
  const safe = round2(n);
  const sign = safe < 0 ? '-' : '';
  return (
    sign +
    Math.abs(safe).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function trimZero(n: number): string {
  return n
    .toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)
    .replace(/\.0+$/, '')
    .replace(/(\.\d*[1-9])0+$/, '$1');
}

/** Compact Indian formatting (K / L / Cr) for tight metric badges & ring centers. */
export function fmtCompact(n: number): string {
  const safe = round2(n);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 1e7) return sign + trimZero(abs / 1e7) + 'Cr';
  if (abs >= 1e5) return sign + trimZero(abs / 1e5) + 'L';
  if (abs >= 1e3) return sign + trimZero(abs / 1e3) + 'K';
  return sign + trimZero(abs);
}

export function totalBalance(balances: Record<BucketKey, number>): number {
  return round2(BUCKET_KEYS.reduce((sum, key) => sum + (balances[key] ?? 0), 0));
}

export function toDateKey(ts: number): string {
  const d = new Date(ts);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

export function dayInfo(ts: number, nowTs: number = Date.now()): {
  key: string;
  label: string;
  isToday: boolean;
} {
  const key = toDateKey(ts);
  const todayKey = toDateKey(nowTs);
  const yestDate = new Date(nowTs);
  yestDate.setDate(yestDate.getDate() - 1);
  const yestKey = toDateKey(yestDate.getTime());

  if (key === todayKey) return { key, label: 'Today', isToday: true };
  if (key === yestKey) return { key, label: 'Yesterday', isToday: false };
  const label = new Date(ts).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: new Date(ts).getFullYear() !== new Date(nowTs).getFullYear() ? 'numeric' : undefined,
  });
  return { key, label, isToday: false };
}

export function monthKey(ts: number): string {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function monthLabelFromKey(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function shiftMonthKey(key: string, deltaMonths: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return monthKey(d.getTime());
}

/** Mutates a cloned balance map by applying the effect of a single history entry. */
export function applyEntryEffects(
  balances: Record<BucketKey, number>,
  item: HistoryEntry
): Record<BucketKey, number> {
  const next = { ...balances };
  if (item.type === 'transfer') {
    next[item.from] = round2((next[item.from] ?? 0) - item.total);
    next[item.to] = round2((next[item.to] ?? 0) + item.total);
  } else if (item.type === 'loan') {
    if (!item.noCash && item.bucket) {
      const delta = item.subtype === 'borrow' ? item.total : -item.total;
      next[item.bucket] = round2((next[item.bucket] ?? 0) + delta);
    }
  } else if (item.type === 'loan_repay') {
    if (item.bucket) {
      const delta = item.subtype === 'borrow' ? -item.total : item.total;
      next[item.bucket] = round2((next[item.bucket] ?? 0) + delta);
    }
  } else {
    (item.breakdown || []).forEach((b) => {
      const delta = item.type === 'in' ? b.amount : -b.amount;
      next[b.bucket] = round2((next[b.bucket] ?? 0) + delta);
    });
  }
  return next;
}

/** Returns a new balance map with the effect of a single history entry reversed. */
export function reverseEntryEffects(
  balances: Record<BucketKey, number>,
  item: HistoryEntry
): Record<BucketKey, number> {
  const next = { ...balances };
  if (item.type === 'transfer') {
    next[item.from] = round2((next[item.from] ?? 0) + item.total);
    next[item.to] = round2((next[item.to] ?? 0) - item.total);
  } else if (item.type === 'loan') {
    if (!item.noCash && item.bucket) {
      const delta = item.subtype === 'borrow' ? -item.total : item.total;
      next[item.bucket] = round2((next[item.bucket] ?? 0) + delta);
    }
  } else if (item.type === 'loan_repay') {
    if (item.bucket) {
      const delta = item.subtype === 'borrow' ? item.total : -item.total;
      next[item.bucket] = round2((next[item.bucket] ?? 0) + delta);
    }
  } else {
    (item.breakdown || []).forEach((b) => {
      const delta = item.type === 'in' ? -b.amount : b.amount;
      next[b.bucket] = round2((next[b.bucket] ?? 0) + delta);
    });
  }
  return next;
}

/** Reconstructs per-bucket balances as of end-of-day for a YYYY-MM-DD dateKey. */
export function balancesAsOf(
  currentBalances: Record<BucketKey, number>,
  history: HistoryEntry[],
  dateKey: string
): Record<BucketKey, number> {
  const endOfDay = new Date(dateKey + 'T23:59:59.999').getTime();
  return history
    .filter((item) => item.ts > endOfDay)
    .reduce((acc, item) => reverseEntryEffects(acc, item), { ...currentBalances });
}

export function mergeBreakdown(items: BreakdownItem[]): BreakdownItem[] {
  const merged = new Map<string, BreakdownItem>();
  for (const b of items) {
    const amt = round2(b.amount);
    if (amt <= 0) continue;
    const key = b.mode === 'other' ? `other:${b.label.trim() || 'Other'}:${b.bucket}` : b.mode;
    const existing = merged.get(key);
    if (existing) {
      existing.amount = round2(existing.amount + amt);
    } else {
      merged.set(key, {
        mode: b.mode,
        bucket: b.bucket,
        label: b.label.trim() || MODE_LABEL[b.mode],
        amount: amt,
      });
    }
  }
  return [...merged.values()];
}

/**
 * Helper to compute how much has already been repaid for a given loan id
 * using either the loan record itself or matching loan_repay history entries.
 */
function getAlreadyRepaidForLoan(
  state: LedgerState,
  loanId: string,
  oldLoan?: LoanRecord
): number {
  const linkedRepays = state.history.filter(
    (h): h is Extract<HistoryEntry, { type: 'loan_repay' }> =>
      h.type === 'loan_repay' && h.loanId === loanId
  );
  if (linkedRepays.length > 0) {
    return round2(linkedRepays.reduce((sum, r) => sum + r.total, 0));
  }
  if (oldLoan) {
    return round2(Math.max(0, oldLoan.amount - oldLoan.remaining));
  }
  return 0;
}

/**
 * Atomically inserts a new entry or replaces an existing entry (non-destructive edit).
 * Preserves repayments made against a loan when the original loan entry is edited.
 */
export function commitEntry(
  state: LedgerState,
  newEntry: HistoryEntry,
  editingId: string | null
): LedgerState {
  let balances = { ...state.balances };
  let history = [...state.history];
  let loans = [...state.loans];

  if (editingId) {
    const idx = history.findIndex((h) => h.id === editingId);
    if (idx !== -1) {
      const oldEntry = history[idx];
      balances = reverseEntryEffects(balances, oldEntry);
      history.splice(idx, 1);

      if (oldEntry.type === 'loan') {
        const oldLoanId = oldEntry.id.replace(/h$/, '');
        const oldLoanIdx = loans.findIndex((l) => l.id === oldLoanId);
        const oldLoan = oldLoanIdx !== -1 ? loans[oldLoanIdx] : undefined;
        if (oldLoanIdx !== -1) loans.splice(oldLoanIdx, 1);

        if (newEntry.type === 'loan') {
          const alreadyRepaid = getAlreadyRepaidForLoan(state, oldLoanId, oldLoan);
          const nextRemaining = round2(Math.max(0, newEntry.total - alreadyRepaid));
          const updatedLoanId = newEntry.id.replace(/h$/, '');

          // Keep loan in active list only if balance remains unpaid
          if (nextRemaining > 0.004) {
            loans.push({
              id: updatedLoanId,
              type: newEntry.subtype,
              person: newEntry.person,
              note: newEntry.note,
              bucket: newEntry.bucket,
              amount: round2(newEntry.total),
              remaining: nextRemaining,
              ts: newEntry.ts,
              noCash: newEntry.noCash,
            });
          }

          // Keep linked repayment records aligned with updated person/subtype
          history = history.map((h) =>
            h.type === 'loan_repay' && h.loanId === oldLoanId
              ? { ...h, loanId: updatedLoanId, person: newEntry.person, subtype: newEntry.subtype }
              : h
          );
        }
      } else if (newEntry.type === 'loan') {
        const loanId = newEntry.id.replace(/h$/, '');
        loans.push({
          id: loanId,
          type: newEntry.subtype,
          person: newEntry.person,
          note: newEntry.note,
          bucket: newEntry.bucket,
          amount: round2(newEntry.total),
          remaining: round2(newEntry.total),
          ts: newEntry.ts,
          noCash: newEntry.noCash,
        });
      }
    }
  } else if (newEntry.type === 'loan') {
    const loanId = newEntry.id.replace(/h$/, '');
    loans.push({
      id: loanId,
      type: newEntry.subtype,
      person: newEntry.person,
      note: newEntry.note,
      bucket: newEntry.bucket,
      amount: round2(newEntry.total),
      remaining: round2(newEntry.total),
      ts: newEntry.ts,
      noCash: newEntry.noCash,
    });
  }

  balances = applyEntryEffects(balances, newEntry);
  history.push(newEntry);
  // Keep chronological order by timestamp
  history.sort((a, b) => a.ts - b.ts);

  return {
    ...state,
    balances,
    history,
    loans,
  };
}

/**
 * Deletes an entry and cleanly reverses its financial effects.
 * If deleting a loan_repay entry, restores the parent loan's remaining balance.
 */
export function deleteEntry(state: LedgerState, id: string): LedgerState {
  const idx = state.history.findIndex((h) => h.id === id);
  if (idx === -1) return state;

  const item = state.history[idx];
  const balances = reverseEntryEffects(state.balances, item);
  const history = state.history.filter((_, i) => i !== idx);
  let loans = [...state.loans];

  if (item.type === 'loan') {
    const loanId = item.id.replace(/h$/, '');
    loans = loans.filter((l) => l.id !== loanId);
  } else if (item.type === 'loan_repay' && item.loanId) {
    const parentIdx = loans.findIndex((l) => l.id === item.loanId);
    if (parentIdx !== -1) {
      const parent = loans[parentIdx];
      loans[parentIdx] = {
        ...parent,
        remaining: round2(Math.min(parent.amount, parent.remaining + item.total)),
      };
    } else {
      // Reopen loan record if it had been fully settled and removed
      const originEntry = history.find(
        (h): h is Extract<HistoryEntry, { type: 'loan' }> =>
          h.type === 'loan' && h.id.replace(/h$/, '') === item.loanId
      );
      if (originEntry) {
        loans.push({
          id: item.loanId,
          type: originEntry.subtype,
          person: originEntry.person,
          note: originEntry.note,
          bucket: originEntry.bucket,
          amount: round2(originEntry.total),
          remaining: round2(Math.min(originEntry.total, item.total)),
          ts: originEntry.ts,
          noCash: originEntry.noCash,
        });
      }
    }
  } else if (item.type === 'out' && item.paidBy) {
    // Legacy compatibility: remove linked loan records created by older versions
    const linkedLoanId = item.id + 'L';
    loans = loans.filter((l) => l.id !== linkedLoanId);
    const cleanedHistory = history.filter((h) => h.id !== linkedLoanId + 'h');
    return { ...state, balances, history: cleanedHistory, loans };
  }

  return { ...state, balances, history, loans };
}

export function settleLoan(
  state: LedgerState,
  loanId: string,
  rawAmount: number,
  bucket: BucketKey,
  ts: number = Date.now()
): { state: LedgerState; settledAmount: number } {
  const loanIndex = state.loans.findIndex((l) => l.id === loanId);
  if (loanIndex === -1) return { state, settledAmount: 0 };

  const loan = state.loans[loanIndex];
  const amt = round2(Math.min(Math.max(0, rawAmount), loan.remaining));
  if (amt <= 0) return { state, settledAmount: 0 };

  const repayEntry: HistoryEntry = {
    id: generateId(),
    type: 'loan_repay',
    subtype: loan.type,
    person: loan.person,
    bucket,
    loanId: loan.id,
    total: amt,
    ts,
  };

  const balances = applyEntryEffects(state.balances, repayEntry);
  const nextRemaining = round2(Math.max(0, loan.remaining - amt));
  const loans = [...state.loans];

  if (nextRemaining <= 0.004) {
    loans.splice(loanIndex, 1);
  } else {
    loans[loanIndex] = { ...loan, remaining: nextRemaining };
  }

  const history = [...state.history, repayEntry].sort((a, b) => a.ts - b.ts);

  return {
    state: { ...state, balances, history, loans },
    settledAmount: amt,
  };
}

export interface LoanSummary {
  youOwe: number;
  owedToYou: number;
  grossTotal: number;
  netPosition: number;
  activeLoans: LoanRecord[];
  netByPerson: Array<[string, number]>;
  owedByPerson: Array<[string, number]>;
  oweByPerson: Array<[string, number]>;
}

export function computeLoanSummary(loans: LoanRecord[]): LoanSummary {
  const activeLoans = loans.filter((l) => l.remaining > 0.004);
  const youOwe = round2(
    activeLoans.filter((l) => l.type === 'borrow').reduce((s, l) => s + l.remaining, 0)
  );
  const owedToYou = round2(
    activeLoans.filter((l) => l.type === 'lend').reduce((s, l) => s + l.remaining, 0)
  );
  const netMap: Record<string, number> = {};
  const owedMap: Record<string, number> = {};
  const oweMap: Record<string, number> = {};

  activeLoans.forEach((l) => {
    const key = l.person.trim() || 'Unknown';
    netMap[key] = round2((netMap[key] ?? 0) + (l.type === 'lend' ? l.remaining : -l.remaining));
    if (l.type === 'lend') {
      owedMap[key] = round2((owedMap[key] ?? 0) + l.remaining);
    } else {
      oweMap[key] = round2((oweMap[key] ?? 0) + l.remaining);
    }
  });

  const netByPerson = Object.entries(netMap)
    .filter(([, v]) => Math.abs(v) > 0.004)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

  const owedByPerson = Object.entries(owedMap).sort((a, b) => b[1] - a[1]);
  const oweByPerson = Object.entries(oweMap).sort((a, b) => b[1] - a[1]);

  return {
    youOwe,
    owedToYou,
    grossTotal: round2(youOwe + owedToYou),
    netPosition: round2(owedToYou - youOwe),
    activeLoans,
    netByPerson,
    owedByPerson,
    oweByPerson,
  };
}

export function buildLoanSegments(
  summary: LoanSummary,
  mode: LoanChartMode
): { segments: RadialSegment[]; centerLabel: string; centerValue: number } {
  if (mode === 'owed') {
    return {
      segments: buildSegments(summary.owedByPerson, () => '#059669'),
      centerLabel: 'Owed',
      centerValue: summary.owedToYou,
    };
  }
  if (mode === 'owe') {
    return {
      segments: buildSegments(summary.oweByPerson, () => '#e11d48'),
      centerLabel: 'You owe',
      centerValue: summary.youOwe,
    };
  }
  const absPairs: Array<[string, number]> = summary.netByPerson.map(([name, val]) => [
    name,
    Math.abs(val),
  ]);
  const signMap = new Map(summary.netByPerson);
  return {
    segments: buildSegments(absPairs, (_, name) =>
      (signMap.get(name) ?? 0) > 0 ? '#059669' : '#e11d48'
    ),
    centerLabel: summary.netPosition >= 0 ? 'Net +' : 'Net -',
    centerValue: Math.abs(summary.netPosition),
  };
}

export function categoryColor(i: number): string {
  if (i < CAT_PALETTE.length) return CAT_PALETTE[i];
  const hue = Math.round(((i - CAT_PALETTE.length) * 47 + 20) % 360);
  return `hsl(${hue}, 64%, 44%)`;
}

export function formatPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  if (pct < 1) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

/**
 * Computes SVG stroke-dasharray lengths and offsets for a segmented ring.
 * Ensures even tiny non-zero expenses remain visibly drawn instead of shrinking to 0px,
 * while borrowing proportionally from larger segments so the ring never overflows.
 */
export function computeRingArcs(
  segments: RadialSegment[],
  circumference: number,
  gap: number = 1.5,
  minArc: number = 2.5
): Array<{ dash: number; offset: number }> {
  if (segments.length === 0 || circumference <= 0) return [];
  const count = segments.length;
  const effectiveGap = count > 1 ? Math.min(gap, circumference / (count * 2.5)) : 0;
  const usable = Math.max(0, circumference - effectiveGap * count);
  const raw = segments.map((s) => Math.max(0, (s.pct / 100) * usable));
  const effectiveMin = count > 0 ? Math.min(minArc, usable / count) : 0;

  // Allocate guaranteed minimum arc to tiny positive segments and reclaim from larger ones
  const arcs = [...raw];
  let deficit = 0;
  let surplusTotal = 0;
  for (let i = 0; i < count; i += 1) {
    if (segments[i].amt > 0 && arcs[i] < effectiveMin) {
      deficit += effectiveMin - arcs[i];
      arcs[i] = effectiveMin;
    } else if (arcs[i] > effectiveMin) {
      surplusTotal += arcs[i] - effectiveMin;
    }
  }
  if (deficit > 0 && surplusTotal > 0) {
    const scale = Math.min(1, deficit / surplusTotal);
    for (let i = 0; i < count; i += 1) {
      if (arcs[i] > effectiveMin) {
        arcs[i] -= (arcs[i] - effectiveMin) * scale;
      }
    }
  }

  let cursor = 0;
  return arcs.map((dash) => {
    const offset = cursor;
    cursor += dash + effectiveGap;
    return {
      dash: Math.max(0, dash),
      offset,
    };
  });
}

export interface CategoryGroup {
  name: string;
  total: number;
  items: Array<Extract<HistoryEntry, { type: 'in' | 'out' }>>;
}

export function groupEntriesByCategoryOrDesc(
  entries: Array<Extract<HistoryEntry, { type: 'in' | 'out' }>>
): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  entries.forEach((h) => {
    const name = (h.category && h.category.trim()) || (h.desc && h.desc.trim()) || 'Uncategorized';
    const existing = groups.get(name);
    if (existing) {
      existing.total = round2(existing.total + h.total);
      existing.items.push(h);
    } else {
      groups.set(name, { name, total: round2(h.total), items: [h] });
    }
  });
  return [...groups.values()]
    .map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => b.total - a.total || b.ts - a.ts),
    }))
    .sort((a, b) => b.total - a.total);
}

export function groupByCategoryOrDesc(
  entries: Array<Extract<HistoryEntry, { type: 'in' | 'out' }>>
): Array<[string, number]> {
  return groupEntriesByCategoryOrDesc(entries).map((g) => [g.name, g.total]);
}

function entrySubtitle(h: Extract<HistoryEntry, { type: 'in' | 'out' }>): string {
  const dateStr = new Date(h.ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  if (h.paidBy) return `${dateStr} · Paid by ${h.paidBy}`;
  if (h.breakdown.length === 1) return `${dateStr} · ${h.breakdown[0].label}`;
  if (h.breakdown.length > 1) return `${dateStr} · ${h.breakdown.length} modes`;
  return dateStr;
}

export function buildIndividualSegments(
  entries: Array<Extract<HistoryEntry, { type: 'in' | 'out' }>>,
  fallbackLabel: string = 'Expense'
): RadialSegment[] {
  const sorted = [...entries].sort((a, b) => b.total - a.total || b.ts - a.ts);
  const grandTotal = round2(sorted.reduce((s, h) => s + h.total, 0));
  return sorted.map((h, i) => {
    const desc = h.desc?.trim();
    const cat = h.category?.trim();
    const name = desc || cat || fallbackLabel;
    const baseSub = entrySubtitle(h);
    const subtitle =
      cat && desc && cat.toLowerCase() !== desc.toLowerCase() ? `${cat} · ${baseSub}` : baseSub;
    return {
      key: h.id,
      name,
      subtitle,
      amt: round2(h.total),
      color: categoryColor(i),
      pct: grandTotal > 0 ? (h.total / grandTotal) * 100 : 0,
      items: [h],
    };
  });
}

export function buildSegments(
  pairs: Array<[string, number]>,
  colorFn: (index: number, name: string, amount: number) => string
): RadialSegment[] {
  const grandTotal = round2(pairs.reduce((s, [, v]) => s + v, 0));
  return pairs.map(([name, amt], i) => ({
    key: name,
    name,
    amt: round2(amt),
    color: colorFn(i, name, amt),
    pct: grandTotal > 0 ? (amt / grandTotal) * 100 : 0,
  }));
}

export function computeMonthlySummary(
  history: HistoryEntry[],
  archive: Record<string, MonthlyTotals> = {}
): Array<{ key: string } & MonthlyTotals> {
  const groups: Record<string, MonthlyTotals> = {};

  Object.entries(archive).forEach(([key, val]) => {
    groups[key] = {
      label: val.label || monthLabelFromKey(key),
      out: round2(val.out),
      in: round2(val.in),
    };
  });

  history.forEach((h) => {
    if (h.type !== 'out' && h.type !== 'in') return;
    const key = monthKey(h.ts);
    if (!groups[key]) {
      groups[key] = { label: monthLabelFromKey(key), out: 0, in: 0 };
    }
    if (h.type === 'out') groups[key].out = round2(groups[key].out + h.total);
    else groups[key].in = round2(groups[key].in + h.total);
  });

  return Object.keys(groups)
    .sort()
    .reverse()
    .map((key) => ({ key, ...groups[key] }));
}

/**
 * Trims history entries older than `days` while rolling their monthly totals
 * into `monthlyArchive` so Monthly history stays accurate.
 */
export function archiveAndPruneHistory(
  state: LedgerState,
  days: number,
  nowTs: number = Date.now()
): { state: LedgerState; trimmedCount: number } {
  const cutoff = nowTs - days * 24 * 60 * 60 * 1000;
  const kept: HistoryEntry[] = [];
  const nextArchive: Record<string, MonthlyTotals> = { ...state.monthlyArchive };
  let trimmedCount = 0;

  for (const item of state.history) {
    if (item.ts < cutoff) {
      trimmedCount += 1;
      if (item.type === 'out' || item.type === 'in') {
        const key = monthKey(item.ts);
        const existing = nextArchive[key] ?? {
          label: monthLabelFromKey(key),
          out: 0,
          in: 0,
        };
        nextArchive[key] = {
          label: existing.label,
          out: item.type === 'out' ? round2(existing.out + item.total) : existing.out,
          in: item.type === 'in' ? round2(existing.in + item.total) : existing.in,
        };
      }
    } else {
      kept.push(item);
    }
  }

  if (trimmedCount === 0) {
    return { state, trimmedCount: 0 };
  }

  return {
    state: {
      ...state,
      history: kept,
      monthlyArchive: nextArchive,
    },
    trimmedCount,
  };
}

export function filterHistory(
  history: HistoryEntry[],
  search: string,
  dateFilter: string | null,
  typeFilter: 'all' | 'in' | 'out' | 'transfer' | 'loan'
): HistoryEntry[] {
  const q = search.trim().toLowerCase();
  return history.filter((item) => {
    if (dateFilter && toDateKey(item.ts) !== dateFilter) return false;
    if (typeFilter !== 'all') {
      if (typeFilter === 'loan') {
        if (item.type !== 'loan' && item.type !== 'loan_repay') return false;
      } else if (item.type !== typeFilter) {
        return false;
      }
    }
    if (!q) return true;
    const fields: string[] = [item.category ?? '', String(item.total)];
    if (item.type === 'in' || item.type === 'out') {
      fields.push(item.desc, item.paidBy ?? '');
      item.breakdown.forEach((b) => fields.push(b.label, b.bucket));
    } else if (item.type === 'transfer') {
      fields.push(item.desc, BUCKETS[item.from]?.label ?? item.from, BUCKETS[item.to]?.label ?? item.to);
    } else if (item.type === 'loan') {
      fields.push(item.person, item.note ?? '', BUCKETS[item.bucket]?.label ?? item.bucket);
    } else if (item.type === 'loan_repay') {
      fields.push(item.person, BUCKETS[item.bucket]?.label ?? item.bucket);
    }
    return fields.some((f) => f.toLowerCase().includes(q));
  });
}

function sanitizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

/**
 * Parses both v2 wrapped backups, v1 wrapped backups, and raw legacy state objects.
 * Never injects hardcoded personal DEFAULT_BALANCES for omitted buckets (defaults missing to 0).
 */
export function parseBackup(text: string): LedgerState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }

  const root = parsed as Record<string, unknown> | null;
  const rawData =
    root && typeof root === 'object' && root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;

  if (
    !rawData ||
    typeof rawData !== 'object' ||
    !rawData.balances ||
    typeof rawData.balances !== 'object'
  ) {
    throw new Error('This file does not look like a valid Kharcha Pani backup.');
  }

  const rawBalances = rawData.balances as Record<string, unknown>;
  const balances: Record<BucketKey, number> = { ...ZERO_BALANCES };
  for (const key of BUCKET_KEYS) {
    const val = Number(rawBalances[key]);
    if (Number.isFinite(val)) {
      balances[key] = round2(val);
    }
  }

  const rawHistory = Array.isArray(rawData.history) ? rawData.history : [];
  const history: HistoryEntry[] = [];

  for (const entry of rawHistory) {
    if (!entry || typeof entry !== 'object') continue;
    const h = entry as Record<string, unknown>;
    const id = sanitizeString(h.id);
    const total = round2(Number(h.total));
    const ts = Number(h.ts);
    const type = h.type;
    if (!id || !Number.isFinite(total) || total < 0 || !Number.isFinite(ts)) continue;
    const category = typeof h.category === 'string' && h.category.trim() ? h.category.trim() : null;

    if (type === 'in' || type === 'out') {
      const rawBd = Array.isArray(h.breakdown) ? h.breakdown : [];
      const breakdown: BreakdownItem[] = [];
      for (const item of rawBd) {
        if (!item || typeof item !== 'object') continue;
        const b = item as Record<string, unknown>;
        const amount = round2(Number(b.amount));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const bucket: BucketKey = isBucketKey(b.bucket) ? b.bucket : 'cash';
        const mode: ModeKey = isModeKey(b.mode) ? b.mode : 'other';
        const label = sanitizeString(b.label, MODE_LABEL[mode]);
        breakdown.push({ mode, bucket, label, amount });
      }
      const paidBy = sanitizeString(h.paidBy) || undefined;
      history.push({
        id,
        type,
        desc: sanitizeString(h.desc),
        category,
        total,
        breakdown,
        ts,
        ...(paidBy ? { paidBy } : {}),
      });
    } else if (type === 'transfer') {
      const from: BucketKey = isBucketKey(h.from) ? h.from : 'sbi';
      const to: BucketKey = isBucketKey(h.to) ? h.to : 'cash';
      history.push({
        id,
        type: 'transfer',
        desc: sanitizeString(h.desc),
        category,
        from,
        to,
        total,
        ts,
      });
    } else if (type === 'loan') {
      const subtype: LoanSubtype = h.subtype === 'lend' ? 'lend' : 'borrow';
      const bucket: BucketKey = isBucketKey(h.bucket) ? h.bucket : 'cash';
      history.push({
        id,
        type: 'loan',
        subtype,
        person: sanitizeString(h.person, 'Unknown'),
        note: sanitizeString(h.note) || undefined,
        bucket,
        total,
        ts,
        ...(h.noCash === true ? { noCash: true } : {}),
      });
    } else if (type === 'loan_repay') {
      const subtype: LoanSubtype = h.subtype === 'lend' ? 'lend' : 'borrow';
      const bucket: BucketKey = isBucketKey(h.bucket) ? h.bucket : 'cash';
      const loanId = sanitizeString(h.loanId) || undefined;
      history.push({
        id,
        type: 'loan_repay',
        subtype,
        person: sanitizeString(h.person, 'Unknown'),
        bucket,
        total,
        ts,
        ...(loanId ? { loanId } : {}),
      });
    }
  }

  history.sort((a, b) => a.ts - b.ts);

  const rawLoans = Array.isArray(rawData.loans) ? rawData.loans : [];
  const loans: LoanRecord[] = [];
  for (const item of rawLoans) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    const id = sanitizeString(l.id);
    if (!id) continue;
    const type: LoanSubtype = l.type === 'lend' ? 'lend' : 'borrow';
    const amount = round2(Math.max(0, Number(l.amount ?? l.remaining ?? 0)));
    const remaining = round2(Math.max(0, Number(l.remaining ?? l.amount ?? 0)));
    if (remaining <= 0.004) continue;
    const bucket: BucketKey = isBucketKey(l.bucket) ? l.bucket : 'cash';
    const ts = Number.isFinite(Number(l.ts)) ? Number(l.ts) : Date.now();
    loans.push({
      id,
      type,
      person: sanitizeString(l.person, 'Unknown'),
      note: sanitizeString(l.note) || undefined,
      bucket,
      amount: amount > 0 ? amount : remaining,
      remaining,
      ts,
      ...(l.noCash === true ? { noCash: true } : {}),
    });
  }

  const monthlyArchive: Record<string, MonthlyTotals> = {};
  if (rawData.monthlyArchive && typeof rawData.monthlyArchive === 'object') {
    for (const [k, v] of Object.entries(rawData.monthlyArchive as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
      const m = v as Record<string, unknown>;
      monthlyArchive[k] = {
        label: sanitizeString(m.label, monthLabelFromKey(k)),
        out: round2(Math.max(0, Number(m.out ?? 0))),
        in: round2(Math.max(0, Number(m.in ?? 0))),
      };
    }
  }

  let categories: CustomCategories = {
    out: [...DEFAULT_CATEGORIES.out],
    in: [...DEFAULT_CATEGORIES.in],
  };
  if (rawData.categories && typeof rawData.categories === 'object') {
    const c = rawData.categories as Record<string, unknown>;
    const outCats = Array.isArray(c.out)
      ? c.out.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
      : [];
    const inCats = Array.isArray(c.in)
      ? c.in.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
      : [];
    if (outCats.length > 0 || inCats.length > 0) {
      categories = {
        out: outCats.length > 0 ? outCats : [...DEFAULT_CATEGORIES.out],
        in: inCats.length > 0 ? inCats : [...DEFAULT_CATEGORIES.in],
      };
    }
  }

  let monthlyLimit: number | null = null;
  let dailyLimit: number | null = null;
  const budgetCategories: Record<string, number> = {};
  const budgetCategoryPeriods: Record<string, 'monthly' | 'daily'> = {};
  if (rawData.budgets && typeof rawData.budgets === 'object') {
    const b = rawData.budgets as Record<string, unknown>;
    const rawLimit = Number(b.monthlyLimit);
    if (b.monthlyLimit !== null && b.monthlyLimit !== undefined && Number.isFinite(rawLimit) && rawLimit > 0) {
      monthlyLimit = round2(rawLimit);
    }
    const rawDaily = Number(b.dailyLimit);
    if (b.dailyLimit !== null && b.dailyLimit !== undefined && Number.isFinite(rawDaily) && rawDaily > 0) {
      dailyLimit = round2(rawDaily);
    }
    if (b.categories && typeof b.categories === 'object') {
      for (const [k, v] of Object.entries(b.categories as Record<string, unknown>)) {
        const name = k.trim();
        const amt = round2(Number(v));
        if (name && Number.isFinite(amt) && amt > 0) {
          budgetCategories[name] = amt;
        }
      }
    }
    if (b.categoryPeriods && typeof b.categoryPeriods === 'object') {
      for (const [k, v] of Object.entries(b.categoryPeriods as Record<string, unknown>)) {
        const name = k.trim();
        if (name && budgetCategories[name] && v === 'daily') {
          budgetCategoryPeriods[name] = 'daily';
        }
      }
    }
  }

  return {
    balances,
    history,
    loans,
    monthlyArchive,
    categories,
    budgets:
      Object.keys(budgetCategoryPeriods).length > 0
        ? {
            monthlyLimit,
            dailyLimit,
            categories: budgetCategories,
            categoryPeriods: budgetCategoryPeriods,
          }
        : { monthlyLimit, dailyLimit, categories: budgetCategories },
  };
}
