import type { EntryType, NavTab } from '../types/ledger';

const VALID_TABS: readonly NavTab[] = ['overview', 'balance', 'analysis', 'budgets', 'loans', 'history', 'backup'];
const VALID_ENTRY_TYPES: readonly EntryType[] = ['out', 'transfer', 'in', 'loan'];

export interface LaunchIntent {
  tab: NavTab | null;
  newEntryType: EntryType | null;
}

/**
 * Parses URL search parameters from Android PWA home-screen shortcuts
 * (e.g. `/?tab=history` or `/?tab=overview&new=out`) safely.
 */
export function parseLaunchParams(search: string): LaunchIntent {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawTab = params.get('tab')?.trim().toLowerCase() ?? '';
  const rawNew = params.get('new')?.trim().toLowerCase() ?? '';

  const tab = (VALID_TABS as readonly string[]).includes(rawTab)
    ? (rawTab as NavTab)
    : null;
  const newEntryType = (VALID_ENTRY_TYPES as readonly string[]).includes(rawNew)
    ? (rawNew as EntryType)
    : null;

  return {
    tab: newEntryType && !tab ? 'overview' : tab,
    newEntryType,
  };
}
