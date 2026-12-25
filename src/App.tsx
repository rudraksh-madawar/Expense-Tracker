import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BudgetSettings,
  BucketKey,
  CustomCategories,
  EntryType,
  HistoryEntry,
  LedgerState,
  NavTab,
} from './types/ledger';
import {
  archiveAndPruneHistory,
  commitEntry,
  computeLoanSummary,
  createInitialState,
  deleteEntry,
  settleLoan,
} from './utils/ledgerLogic';
import { parseLaunchParams } from './utils/launchParams';
import { loadLedgerState, saveLedgerState } from './utils/storage';
import { Header } from './components/Header';
import { BalancesBanner } from './components/BalancesBanner';
import { HomeTodaySummary } from './components/HomeTodaySummary';
import { EntryForm } from './components/EntryForm';
import { AnalysisPanel } from './components/AnalysisPanel';
import { BudgetsView } from './components/BudgetsView';
import { LoansPanel } from './components/LoansPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { BackupPanel } from './components/BackupPanel';
import { EditBalancesModal } from './components/EditBalancesModal';
import { OfflineBanner } from './components/OfflineBanner';
import { AmbientBackdrop, ScrollReveal } from './components/MotionPrimitives';

export default function App() {
  const [state, setState] = useState<LedgerState>(() => createInitialState());
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<HistoryEntry | null>(null);
  const [editBalancesOpen, setEditBalancesOpen] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const [presetType, setPresetType] = useState<EntryType | null>(null);
  const [presetSignal, setPresetSignal] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const formSectionRef = useRef<HTMLDivElement>(null);
  const editModalOpenRef = useRef(false);
  const menuOpenRef = useRef(false);
  const activeTabRef = useRef<NavTab>('overview');

  useEffect(() => {
    editModalOpenRef.current = editBalancesOpen;
  }, [editBalancesOpen]);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Handle Android PWA home-screen shortcut query parameters once on launch
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const intent = parseLaunchParams(window.location.search);
    if (intent.tab) setActiveTab(intent.tab);
    if (intent.newEntryType) {
      setPresetType(intent.newEntryType);
      setPresetSignal((s) => s + 1);
      setFocusSignal((s) => s + 1);
      window.requestAnimationFrame(() => {
        formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    if (intent.tab || intent.newEntryType) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // Android hardware/gesture Back button closes drawer/modal or returns to Home before exiting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (menuOpenRef.current) {
        setMenuOpen(false);
        return;
      }
      if (editModalOpenRef.current) {
        setEditBalancesOpen(false);
        return;
      }
      if (activeTabRef.current !== 'overview') {
        setActiveTab('overview');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTab = (tab: NavTab) => {
    setMenuOpen(false);
    if (tab === activeTab) return;
    if (typeof window !== 'undefined') {
      if (tab !== 'overview' && activeTab === 'overview') {
        window.history.pushState({ ledgerTab: tab }, '', window.location.pathname);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setActiveTab(tab);
  };

  const openBalancesModal = () => {
    setMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.history.pushState({ ledgerModal: 'balances' }, '', window.location.pathname);
    }
    setEditBalancesOpen(true);
  };

  const closeBalancesModal = () => {
    if (typeof window !== 'undefined' && window.history.state?.ledgerModal === 'balances') {
      window.history.back();
      return;
    }
    setEditBalancesOpen(false);
  };

  // Hydrate persisted state cleanly on mount
  useEffect(() => {
    let active = true;
    void loadLedgerState().then(({ state: loaded }) => {
      if (!active) return;
      setState(loaded);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist after hydration whenever ledger state changes
  useEffect(() => {
    if (!hydrated) return;
    void saveLedgerState(state);
  }, [state, hydrated]);

  // Auto-dismiss transient feedback toast
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const loanSummary = useMemo(() => computeLoanSummary(state.loans), [state.loans]);

  const handleCommitEntry = (entry: HistoryEntry, editingId: string | null) => {
    setState((prev) => commitEntry(prev, entry, editingId));
    setEditingEntry(null);
    setNotice(editingId ? 'Changes saved.' : 'Transaction recorded.');
  };

  const handleStartEdit = (entry: HistoryEntry) => {
    if (entry.type === 'loan_repay') return;
    setEditingEntry(entry);
    setActiveTab('overview');
    window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleDelete = (id: string) => {
    setState((prev) => deleteEntry(prev, id));
    if (editingEntry?.id === id) {
      setEditingEntry(null);
    }
    setNotice('Entry deleted.');
  };

  const handleSettleLoan = (loanId: string, amount: number, bucket: BucketKey) => {
    setState((prev) => {
      const res = settleLoan(prev, loanId, amount, bucket);
      return res.state;
    });
    setNotice('Loan settlement recorded.');
  };

  const handleSaveBalances = (nextBalances: Record<BucketKey, number>) => {
    setState((prev) => ({ ...prev, balances: nextBalances }));
    setNotice('Account balances updated.');
  };

  const handleReplaceState = (next: LedgerState) => {
    setEditingEntry(null);
    setState(next);
    setNotice('Backup restored.');
  };

  const handleUpdateCategories = (next: CustomCategories) => {
    setState((prev) => ({ ...prev, categories: next }));
  };

  const handleUpdateBudgets = (next: BudgetSettings) => {
    setState((prev) => ({ ...prev, budgets: next }));
    setNotice('Budgets updated.');
  };

  const handleArchivePrune = (days: number): number => {
    const result = archiveAndPruneHistory(state, days);
    if (result.trimmedCount > 0) {
      setState(result.state);
      setNotice(`Archived ${result.trimmedCount} older entries.`);
    }
    return result.trimmedCount;
  };

  const handleQuickAdd = () => {
    setMenuOpen(false);
    setActiveTab('overview');
    setFocusSignal((s) => s + 1);
    window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="relative isolate min-h-dvh text-[#1C1917] pb-[calc(6.75rem+env(safe-area-inset-bottom))]">
      <AmbientBackdrop />

      <Header
        activeTab={activeTab}
        onSelectTab={navigateTab}
        openLoansCount={loanSummary.activeLoans.length}
        onQuickAdd={handleQuickAdd}
        onOpenBalances={openBalancesModal}
        menuOpen={menuOpen}
        onSetMenuOpen={setMenuOpen}
      />

      <main
        key={activeTab}
        className="animate-view-enter relative z-10 mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8"
      >
        {/* Home view: compact today's spend + budget left window above Record transaction */}
        {activeTab === 'overview' && (
          <div className="mx-auto max-w-2xl space-y-4">
            <HomeTodaySummary
              history={state.history}
              budgets={state.budgets}
              onOpenBudgets={() => navigateTab('budgets')}
            />
            <div ref={formSectionRef} className="scroll-mt-20 md:scroll-mt-24">
              <EntryForm
                categories={state.categories}
                history={state.history}
                loans={state.loans}
                budgets={state.budgets}
                editingEntry={editingEntry}
                onCommit={handleCommitEntry}
                onCancelEdit={() => setEditingEntry(null)}
                onOpenLoans={() => navigateTab('loans')}
                onOpenAnalysis={() => navigateTab('analysis')}
                focusSignal={focusSignal}
                presetType={presetType}
                presetSignal={presetSignal}
              />
            </div>
          </div>
        )}

        {/* Dedicated Balance view accessible from the menu bar */}
        {activeTab === 'balance' && (
          <div className="mx-auto max-w-2xl space-y-6">
            <div className="px-1">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
                Balance
              </h1>
              <p className="mt-1 text-sm text-[#57534E]">
                Available money across your accounts and net worth including loans.
              </p>
            </div>
            <ScrollReveal>
              <BalancesBanner
                balances={state.balances}
                owedToYou={loanSummary.owedToYou}
                youOwe={loanSummary.youOwe}
                onEditBalances={openBalancesModal}
              />
            </ScrollReveal>
          </div>
        )}

        {activeTab === 'analysis' && (
          <div className="mx-auto max-w-4xl">
            <AnalysisPanel
              history={state.history}
              loans={state.loans}
              monthlyArchive={state.monthlyArchive}
              budgets={state.budgets}
              expenseCategories={state.categories.out}
              onUpdateBudgets={handleUpdateBudgets}
            />
          </div>
        )}

        {activeTab === 'budgets' && (
          <div className="mx-auto max-w-4xl">
            <BudgetsView
              history={state.history}
              budgets={state.budgets}
              expenseCategories={state.categories.out}
              onUpdateBudgets={handleUpdateBudgets}
            />
          </div>
        )}

        {activeTab === 'loans' && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="px-1">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
                Loans
              </h1>
              <p className="mt-1 text-sm text-[#57534E]">
                Track money borrowed and lent, and settle balances easily.
              </p>
            </div>
            <ScrollReveal>
              <LoansPanel
                loans={state.loans}
                history={state.history}
                onSettle={handleSettleLoan}
                onEditOriginLoan={handleStartEdit}
              />
            </ScrollReveal>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="px-1">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
                History
              </h1>
              <p className="mt-1 text-sm text-[#57534E]">
                Search, filter, edit, or remove any recorded entry.
              </p>
            </div>
            <ScrollReveal>
              <HistoryPanel
                history={state.history}
                balances={state.balances}
                editingId={editingEntry?.id ?? null}
                onEdit={handleStartEdit}
                onDelete={handleDelete}
              />
            </ScrollReveal>
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="px-1">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
                Data &amp; backup
              </h1>
              <p className="mt-1 text-sm text-[#57534E]">
                Export or restore backups, manage categories, and keep Kharcha Pani installed.
              </p>
            </div>
            <ScrollReveal>
              <BackupPanel
                state={state}
                editingActive={Boolean(editingEntry)}
                onReplaceState={handleReplaceState}
                onUpdateCategories={handleUpdateCategories}
                onArchivePrune={handleArchivePrune}
                onOpenEditBalances={openBalancesModal}
              />
            </ScrollReveal>
          </div>
        )}
      </main>

      <footer className="relative z-10 mx-auto mt-12 max-w-6xl px-4 text-center text-xs text-[#6F6863] sm:px-6 lg:px-8">
        Saved locally on this device · Export backups anytime under Data
      </footer>

      {notice && (
        <div
          role="status"
          className="animate-toast-pop glass-toast fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 rounded-full px-4 py-2.5 text-center text-xs font-medium text-white md:bottom-6 md:left-auto md:right-6 md:text-left"
        >
          {notice}
        </div>
      )}

      <OfflineBanner />

      <EditBalancesModal
        open={editBalancesOpen}
        balances={state.balances}
        onClose={closeBalancesModal}
        onSave={handleSaveBalances}
      />
    </div>
  );
}
