import type { LedgerState } from '../types/ledger';
import { createInitialState, parseBackup } from './ledgerLogic';

const STORAGE_KEY = 'ledger-data';

interface NativeStorageAPI {
  get: (key: string, shared?: boolean) => Promise<{ key: string; value: string } | null>;
  set: (key: string, value: string, shared?: boolean) => Promise<boolean>;
}

function getNativeStorage(): NativeStorageAPI | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { storage?: NativeStorageAPI }).storage;
  if (candidate && typeof candidate.get === 'function' && typeof candidate.set === 'function') {
    return candidate;
  }
  return null;
}

export async function loadLedgerState(): Promise<{
  state: LedgerState;
  storageMode: 'synced' | 'local' | 'memory';
}> {
  const native = getNativeStorage();
  let raw: string | null = null;
  let storageMode: 'synced' | 'local' | 'memory' = native ? 'synced' : 'local';

  if (native) {
    try {
      const res = await native.get(STORAGE_KEY, false);
      if (res && res.value) raw = res.value;
    } catch {
      // Fallback to localStorage
    }
  }

  if (!raw) {
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
      if (!native) storageMode = 'local';
    } catch {
      storageMode = 'memory';
    }
  }

  if (!raw) {
    return { state: createInitialState(), storageMode };
  }

  try {
    return { state: parseBackup(raw), storageMode };
  } catch {
    return { state: createInitialState(), storageMode };
  }
}

export async function saveLedgerState(
  state: LedgerState
): Promise<{ ok: boolean; storageMode: 'synced' | 'local' | 'memory' }> {
  const serialized = JSON.stringify({
    app: 'expense-tracker',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: state,
  });

  const native = getNativeStorage();
  let nativeOk = false;
  if (native) {
    try {
      nativeOk = Boolean(await native.set(STORAGE_KEY, serialized, false));
    } catch {
      nativeOk = false;
    }
  }

  let localOk = false;
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    localOk = true;
  } catch {
    localOk = false;
  }

  if (nativeOk) return { ok: true, storageMode: 'synced' };
  if (localOk) return { ok: true, storageMode: 'local' };
  return { ok: false, storageMode: 'memory' };
}
