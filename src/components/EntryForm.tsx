import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Plus, Repeat, Trash2, X } from 'lucide-react';
import type {
  BudgetSettings,
  BucketKey,
  CustomCategories,
  EntryType,
  HistoryEntry,
  LoanRecord,
  LoanSubtype,
  ModeKey,
} from '../types/ledger';
import { SleepingKittenBuddy } from './SleepingKittenBuddy';
import {
  BUCKETS,
  BUCKET_KEYS,
  MODE_LABEL,
  MODE_TO_BUCKET,
  MODES_IN,
  MODES_OUT,
  PAIDBY_QUICK,
  TRANSFER_TAGS,
  fmt,
  generateId,
  mergeBreakdown,
  round2,
} from '../utils/ledgerLogic';

interface DraftModeRow {
  rowId: string;
  mode: ModeKey;
  amount: string;
  otherLabel: string;
  otherBucket: BucketKey;
  showCalc: boolean;
  given: string;
  change: string;
}

interface EntryFormProps {
  categories: CustomCategories;
  history: HistoryEntry[];
  loans: LoanRecord[];
  budgets?: BudgetSettings;
  editingEntry: HistoryEntry | null;
  onCommit: (entry: HistoryEntry, editingId: string | null) => void;
  onCancelEdit: () => void;
  onOpenLoans?: () => void;
  onOpenAnalysis?: () => void;
  focusSignal: number;
  presetType?: EntryType | null;
  presetSignal?: number;
}

const TYPE_TABS: Array<{ id: EntryType; label: string; activeText: string; tint: string }> = [
  {
    id: 'out',
    label: 'Out',
    activeText: 'text-rose-700',
    tint: 'bg-rose-50/75 border-white/85 shadow-[0_2px_10px_rgba(225,29,72,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm',
  },
  {
    id: 'transfer',
    label: 'Transfer',
    activeText: 'text-indigo-700',
    tint: 'bg-indigo-50/75 border-white/85 shadow-[0_2px_10px_rgba(79,70,229,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm',
  },
  {
    id: 'in',
    label: 'In',
    activeText: 'text-emerald-700',
    tint: 'bg-emerald-50/75 border-white/85 shadow-[0_2px_10px_rgba(5,150,105,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm',
  },
  {
    id: 'loan',
    label: 'Loan',
    activeText: 'text-amber-800',
    tint: 'bg-amber-50/78 border-white/85 shadow-[0_2px_10px_rgba(217,119,6,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm',
  },
];

function createEmptyRow(defaultMode: ModeKey = 'sbi_upi'): DraftModeRow {
  return {
    rowId: generateId(),
    mode: defaultMode,
    amount: '',
    otherLabel: '',
    otherBucket: 'cash',
    showCalc: false,
    given: '',
    change: '',
  };
}

export const EntryForm: React.FC<EntryFormProps> = ({
  categories,
  history,
  loans,
  budgets,
  editingEntry,
  onCommit,
  onCancelEdit,
  onOpenLoans,
  onOpenAnalysis,
  focusSignal,
  presetType = null,
  presetSignal = 0,
}) => {
  const [kittenNotesOpen, setKittenNotesOpen] = useState(false);
  const [type, setType] = useState<EntryType>('out');
  const [desc, setDesc] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [lastAutoCat, setLastAutoCat] = useState<string | null>(null);

  const [paidByOther, setPaidByOther] = useState(false);
  const [paidByPerson, setPaidByPerson] = useState('');
  const [paidByAmount, setPaidByAmount] = useState('');

  const [rows, setRows] = useState<DraftModeRow[]>(() => [createEmptyRow('sbi_upi')]);

  const [transferDesc, setTransferDesc] = useState('');
  const [transferTag, setTransferTag] = useState<string | null>(null);
  const [transferFrom, setTransferFrom] = useState<BucketKey>('sbi');
  const [transferTo, setTransferTo] = useState<BucketKey>('cash');
  const [transferAmount, setTransferAmount] = useState('');

  const [loanSubtype, setLoanSubtype] = useState<LoanSubtype>('borrow');
  const [loanPerson, setLoanPerson] = useState('');
  const [loanNote, setLoanNote] = useState('');
  const [loanBucket, setLoanBucket] = useState<BucketKey>('cash');
  const [loanAmount, setLoanAmount] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const descInputRef = useRef<HTMLInputElement>(null);
  const transferAmountRef = useRef<HTMLInputElement>(null);
  const loanPersonRef = useRef<HTMLInputElement>(null);

  const resetForm = (keepType = true) => {
    setDesc('');
    setSelectedCategory(null);
    setLastAutoCat(null);
    setPaidByOther(false);
    setPaidByPerson('');
    setPaidByAmount('');
    setRows([createEmptyRow('sbi_upi')]);
    setTransferDesc('');
    setTransferTag(null);
    setTransferAmount('');
    setLoanPerson('');
    setLoanNote('');
    setLoanAmount('');
    setErrorMsg(null);
    if (!keepType) setType('out');
  };

  // Populate form cleanly without mutating saved history (non-destructive edit)
  useEffect(() => {
    if (!editingEntry) return;
    setErrorMsg(null);

    if (editingEntry.type === 'transfer') {
      setType('transfer');
      setTransferDesc(editingEntry.desc || '');
      setTransferTag(editingEntry.category ?? null);
      setTransferFrom(editingEntry.from);
      setTransferTo(editingEntry.to);
      setTransferAmount(String(editingEntry.total));
      return;
    }

    if (editingEntry.type === 'loan') {
      setType('loan');
      setLoanSubtype(editingEntry.subtype);
      setLoanPerson(editingEntry.person || '');
      setLoanNote(editingEntry.note || '');
      setLoanBucket(editingEntry.bucket);
      setLoanAmount(String(editingEntry.total));
      return;
    }

    if (editingEntry.type === 'in' || editingEntry.type === 'out') {
      setType(editingEntry.type);
      setDesc(editingEntry.desc || '');
      setSelectedCategory(editingEntry.category ?? null);
      setLastAutoCat(null);

      if (editingEntry.type === 'out' && editingEntry.paidBy) {
        setPaidByOther(true);
        setPaidByPerson(editingEntry.paidBy);
        setPaidByAmount(String(editingEntry.total));
        setRows([createEmptyRow('sbi_upi')]);
      } else {
        setPaidByOther(false);
        setPaidByPerson('');
        setPaidByAmount('');
        const bd = editingEntry.breakdown || [];
        if (bd.length === 0) {
          setRows([createEmptyRow('sbi_upi')]);
        } else {
          setRows(
            bd.map((b) => ({
              rowId: generateId(),
              mode: b.mode,
              amount: String(b.amount),
              otherLabel: b.mode === 'other' ? b.label : '',
              otherBucket: b.mode === 'other' ? b.bucket : 'cash',
              showCalc: false,
              given: '',
              change: '',
            }))
          );
        }
      }
    }
  }, [editingEntry]);

  useEffect(() => {
    if (!presetType || presetSignal === 0) return;
    setType(presetType);
    setErrorMsg(null);
    if (presetType === 'in') setPaidByOther(false);
  }, [presetType, presetSignal]);

  useEffect(() => {
    if (focusSignal === 0) return;
    if (type === 'in' || type === 'out') descInputRef.current?.focus();
    else if (type === 'transfer') transferAmountRef.current?.focus();
    else loanPersonRef.current?.focus();
  }, [focusSignal, type]);

  const activeTabIndex = TYPE_TABS.findIndex((t) => t.id === type);
  const activeTabMeta = TYPE_TABS[activeTabIndex];
  const currentModes = type === 'in' ? MODES_IN : MODES_OUT;
  const activeCategories = type === 'in' ? categories.in : categories.out;

  const suggestions = useMemo(() => {
    if (type !== 'in' && type !== 'out') return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const h = history[i];
      if (h.type !== type) continue;
      const d = (h.desc || '').trim();
      if (!d) continue;
      const lower = d.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      list.push(d);
      if (list.length >= 40) break;
    }
    return list;
  }, [history, type]);

  const splitTotal = useMemo(() => {
    return round2(
      rows.reduce((sum, r) => {
        const val = Number.parseFloat(r.amount);
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0)
    );
  }, [rows]);

  const handleTypeSwitch = (nextType: EntryType) => {
    if (editingEntry && editingEntry.type !== nextType) {
      onCancelEdit();
      resetForm(true);
    }
    setType(nextType);
    setErrorMsg(null);
    if (nextType === 'in') {
      setPaidByOther(false);
    }
    if (nextType === 'in' || nextType === 'out') {
      const allowed = nextType === 'in' ? MODES_IN : MODES_OUT;
      setRows((prev) =>
        prev.map((r) => (allowed.includes(r.mode) ? r : { ...r, mode: 'sbi_upi' }))
      );
      setSelectedCategory(null);
      setLastAutoCat(null);
    }
  };

  const handleCategoryChipClick = (cat: string) => {
    if (selectedCategory === cat) {
      setSelectedCategory(null);
      if (desc.trim() === lastAutoCat) setDesc('');
      setLastAutoCat(null);
    } else {
      if (desc.trim() === '' || desc.trim() === lastAutoCat) {
        setDesc(cat);
        setLastAutoCat(cat);
      }
      setSelectedCategory(cat);
    }
  };

  const handleTransferChipClick = (label: string) => {
    const tag = TRANSFER_TAGS.find((t) => t.label === label);
    if (transferTag === label) {
      setTransferTag(null);
      if (transferDesc.trim() === label) setTransferDesc('');
      return;
    }
    const wasAuto = TRANSFER_TAGS.some((t) => t.label === transferDesc.trim());
    if (transferDesc.trim() === '' || wasAuto) {
      setTransferDesc(label);
    }
    setTransferTag(label);
    if (tag) {
      setTransferFrom(tag.from);
      setTransferTo(tag.to);
    }
    setErrorMsg(null);
  };

  const updateRow = (rowId: string, patch: Partial<DraftModeRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
    setErrorMsg(null);
  };

  const updateCalc = (rowId: string, field: 'given' | 'change', value: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const next = { ...r, [field]: value };
        const given = Number.parseFloat(next.given) || 0;
        const change = Number.parseFloat(next.change) || 0;
        const computed = round2(Math.max(0, given - change));
        next.amount = computed > 0 ? computed.toFixed(2) : '';
        return next;
      })
    );
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const editingId = editingEntry ? editingEntry.id : null;
    const baseTs = editingEntry ? editingEntry.ts : Date.now();

    if (type === 'transfer') {
      const amount = round2(Number.parseFloat(transferAmount));
      if (transferFrom === transferTo) {
        setErrorMsg('Choose two different accounts for a transfer.');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setErrorMsg('Enter a transfer amount greater than 0.');
        return;
      }
      onCommit(
        {
          id: editingId || generateId(),
          type: 'transfer',
          desc: transferDesc.trim(),
          category: transferTag,
          from: transferFrom,
          to: transferTo,
          total: amount,
          ts: baseTs,
        },
        editingId
      );
      resetForm(true);
      return;
    }

    if (type === 'loan') {
      const person = loanPerson.trim();
      const amount = round2(Number.parseFloat(loanAmount));
      if (!person) {
        setErrorMsg('Enter the person name for this loan.');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setErrorMsg('Enter a loan amount greater than 0.');
        return;
      }
      const loanId = editingId ? editingId.replace(/h$/, '') : generateId();
      onCommit(
        {
          id: loanId + 'h',
          type: 'loan',
          subtype: loanSubtype,
          person,
          note: loanNote.trim() || undefined,
          bucket: loanBucket,
          total: amount,
          ts: baseTs,
        },
        editingId
      );
      resetForm(true);
      return;
    }

    if (type === 'out' && paidByOther) {
      const person = paidByPerson.trim();
      const amount = round2(Number.parseFloat(paidByAmount));
      if (!person) {
        setErrorMsg('Enter who paid for this expense.');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setErrorMsg('Enter an amount greater than 0.');
        return;
      }
      onCommit(
        {
          id: editingId || generateId(),
          type: 'out',
          desc: desc.trim(),
          category: selectedCategory,
          total: amount,
          breakdown: [],
          paidBy: person,
          ts: baseTs,
        },
        editingId
      );
      resetForm(true);
      return;
    }

    const rawBreakdown = rows
      .map((r) => {
        const amt = round2(Number.parseFloat(r.amount));
        if (!Number.isFinite(amt) || amt <= 0) return null;
        if (r.mode === 'other') {
          return {
            mode: r.mode,
            bucket: r.otherBucket,
            label: r.otherLabel.trim() || 'Other',
            amount: amt,
          };
        }
        return {
          mode: r.mode,
          bucket: MODE_TO_BUCKET[r.mode],
          label: MODE_LABEL[r.mode],
          amount: amt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const finalBreakdown = mergeBreakdown(rawBreakdown);
    if (finalBreakdown.length === 0) {
      setErrorMsg('Enter an amount greater than 0.');
      return;
    }

    const total = round2(finalBreakdown.reduce((s, b) => s + b.amount, 0));
    onCommit(
      {
        id: editingId || generateId(),
        type,
        desc: desc.trim(),
        category: selectedCategory,
        total,
        breakdown: finalBreakdown,
        ts: baseTs,
      },
      editingId
    );
    resetForm(true);
  };

  const handleCancelEditClick = () => {
    onCancelEdit();
    resetForm(true);
  };

  const primaryBtnStyles =
    type === 'out'
      ? 'bg-rose-600 text-white hover:bg-rose-700'
      : type === 'in'
        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
        : type === 'transfer'
          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
          : 'bg-amber-600 text-white hover:bg-amber-700';

  const submitLabel = editingEntry
    ? 'Save changes'
    : type === 'transfer'
      ? 'Record transfer'
      : type === 'loan'
        ? loanSubtype === 'borrow'
          ? 'Record borrow'
          : 'Record lend'
        : type === 'in'
          ? 'Add income'
          : 'Add expense';

  return (
    <div className="relative">
      <SleepingKittenBuddy
        loans={loans}
        history={history}
        budgets={budgets}
        notesOpen={kittenNotesOpen}
        onNotesOpenChange={setKittenNotesOpen}
        onOpenLoans={onOpenLoans}
        onOpenAnalysis={onOpenAnalysis}
      />
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Transaction entry"
        className="surface-card rounded-2xl p-5 sm:p-7"
      >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight text-[#1C1917]">
          {editingEntry ? 'Edit entry' : 'Record transaction'}
        </h2>
        {editingEntry ? (
          <button
            type="button"
            onClick={handleCancelEditClick}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setKittenNotesOpen(true)}
            className="min-h-[32px] text-xs font-medium text-[#57534E] underline decoration-[#1C1917]/20 underline-offset-4 transition-colors hover:text-[#1C1917] hover:decoration-[#1C1917]/50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Reminders
          </button>
        )}
      </div>

      {editingEntry && (
        <p className="mb-4 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-800 backdrop-blur-sm">
          Your original entry stays safe until you click Save changes.
        </p>
      )}

      {/* Segmented control with compositor-only sliding transform */}
      <div
        role="tablist"
        aria-label="Transaction type"
        className="glass-segment relative grid grid-cols-4 rounded-xl p-1"
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(25%-2px)] rounded-lg border transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${activeTabMeta.tint}`}
          style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
        />
        {TYPE_TABS.map((tab) => {
          const active = tab.id === type;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTypeSwitch(tab.id)}
              className={`relative z-10 h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap sm:h-9 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                active ? tab.activeText : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-3.5">
        {(type === 'in' || type === 'out') && (
          <>
            <div>
              <label
                htmlFor="entry-desc"
                className="mb-1.5 block text-xs font-medium text-[#44403C]"
              >
                {type === 'in' ? 'Source / description' : 'For what'}
              </label>
              <input
                ref={descInputRef}
                id="entry-desc"
                type="text"
                enterKeyHint="next"
                autoCapitalize="sentences"
                list="ledger-desc-suggestions"
                autoComplete="off"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder={
                  type === 'in' ? 'e.g. allowance, refund, salary' : 'e.g. coffee, groceries, cab'
                }
                className="glass-input h-11 w-full rounded-xl px-3.5 text-base text-[#1C1917] placeholder:text-[#8E8781] sm:h-10 sm:text-sm"
              />
              <datalist id="ledger-desc-suggestions">
                {suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            {activeCategories.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-[#57534E]">Quick category</p>
                <div className="flex flex-wrap gap-1.5">
                  {activeCategories.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    const activeCls =
                      type === 'in'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-rose-300 bg-rose-50 text-rose-800';
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleCategoryChipClick(cat)}
                        className={`h-9 rounded-lg border px-3 text-xs font-medium transition-all active:scale-[0.97] whitespace-nowrap sm:h-7 sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                          isSelected
                            ? activeCls
                            : 'border-white/75 bg-white/48 text-[#57534E] shadow-[0_1px_2px_rgba(28,25,23,0.04)] hover:bg-white/78 hover:text-[#1C1917]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {type === 'out' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={!paidByOther}
                  onClick={() => {
                    setPaidByOther(false);
                    setErrorMsg(null);
                  }}
                  className={`h-10 rounded-xl border text-xs font-medium transition-all sm:h-9 ${
                    !paidByOther
                      ? 'border-white/85 bg-white/75 text-[#1C1917] shadow-[0_2px_8px_rgba(28,25,23,0.06),inset_0_1px_0_rgba(255,255,255,0.9)]'
                      : 'border-[#1C1917]/[0.07] bg-white/25 text-[#57534E] hover:bg-white/45 hover:text-[#1C1917]'
                  }`}
                >
                  I paid
                </button>
                <button
                  type="button"
                  aria-pressed={paidByOther}
                  onClick={() => {
                    setPaidByOther(true);
                    setErrorMsg(null);
                  }}
                  className={`h-10 rounded-xl border text-xs font-medium transition-all sm:h-9 ${
                    paidByOther
                      ? 'border-amber-200/85 bg-amber-50/75 text-amber-900 shadow-[0_2px_8px_rgba(217,119,6,0.1)]'
                      : 'border-[#1C1917]/[0.07] bg-white/25 text-[#57534E] hover:bg-white/45 hover:text-[#1C1917]'
                  }`}
                >
                  Someone else paid
                </button>
              </div>
            )}

            {type === 'out' && paidByOther ? (
              <div className="space-y-3 border-t border-[#1C1917]/[0.08] pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {PAIDBY_QUICK.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPaidByPerson(p)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-all ${
                        paidByPerson.trim() === p
                          ? 'border-amber-300/85 bg-amber-50/78 text-amber-900'
                          : 'border-white/75 bg-white/48 text-[#57534E] hover:bg-white/78 hover:text-[#1C1917]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div>
                  <label
                    htmlFor="paidby-person"
                    className="mb-1.5 block text-xs font-medium text-[#44403C]"
                  >
                    Who paid
                  </label>
                  <input
                    id="paidby-person"
                    type="text"
                    enterKeyHint="next"
                    autoCapitalize="words"
                    value={paidByPerson}
                    onChange={(e) => {
                      setPaidByPerson(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="e.g. Papa, Mummy, Rahul"
                    className="glass-input h-11 w-full rounded-xl px-3.5 text-base text-[#1C1917] placeholder:text-[#8E8781] sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="paidby-amount"
                    className="mb-1.5 block text-xs font-medium text-[#44403C]"
                  >
                    Amount
                  </label>
                  <input
                    id="paidby-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    enterKeyHint="done"
                    value={paidByAmount}
                    onChange={(e) => {
                      setPaidByAmount(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="0.00"
                    className="glass-input h-11 w-full rounded-xl px-3.5 font-mono text-base tabular-nums text-[#1C1917] placeholder:text-[#8E8781] sm:text-sm"
                  />
                </div>
                <p className="text-[11.5px] text-[#78716C]">
                  Tracked in history and spending analysis without changing your account balances.
                </p>
              </div>
            ) : (
              <div className="space-y-3 border-t border-[#1C1917]/[0.08] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#44403C]">Payment mode &amp; amount</span>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => [...prev, createEmptyRow('cash')])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Split payment
                  </button>
                </div>

                <div className="space-y-2.5">
                  {rows.map((row, idx) => (
                    <div
                      key={row.rowId}
                      className="space-y-2 rounded-xl border border-white/75 bg-white/38 p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                    >
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Payment mode ${idx + 1}`}
                          value={row.mode}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              mode: e.target.value as ModeKey,
                              showCalc: e.target.value === 'cash' ? row.showCalc : false,
                            })
                          }
                          className="ledger-select glass-input h-11 min-w-0 flex-[1.2] rounded-lg pl-3 text-base text-[#1C1917] sm:h-10 sm:text-sm"
                        >
                          {currentModes.map((m) => (
                            <option key={m} value={m} className="bg-white text-[#1C1917]">
                              {MODE_LABEL[m]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          enterKeyHint="done"
                          aria-label={`Amount ${idx + 1}`}
                          placeholder="0.00"
                          value={row.amount}
                          onChange={(e) => updateRow(row.rowId, { amount: e.target.value })}
                          className="glass-input h-11 min-w-0 flex-1 rounded-lg px-3 text-right font-mono text-base tabular-nums text-[#1C1917] placeholder:text-[#8E8781] sm:h-10 sm:text-sm"
                        />
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRows((prev) => prev.filter((r) => r.rowId !== row.rowId))
                            }
                            aria-label={`Remove payment row ${idx + 1}`}
                            className="glass-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#57534E] hover:text-rose-700 sm:h-10 sm:w-10"
                          >
                            <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {row.mode === 'other' && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            aria-label="Custom payment method name"
                            placeholder="Method name (e.g. Card)"
                            value={row.otherLabel}
                            onChange={(e) =>
                              updateRow(row.rowId, { otherLabel: e.target.value })
                            }
                            className="glass-input h-9 min-w-0 flex-[1.2] rounded-lg px-2.5 text-xs text-[#1C1917] placeholder:text-[#8E8781]"
                          />
                          <select
                            aria-label="Account for custom payment method"
                            value={row.otherBucket}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                otherBucket: e.target.value as BucketKey,
                              })
                            }
                            className="ledger-select glass-input h-9 min-w-0 flex-1 rounded-lg pl-2.5 text-xs text-[#1C1917]"
                          >
                            {BUCKET_KEYS.map((k) => (
                              <option key={k} value={k} className="bg-white text-[#1C1917]">
                                {BUCKETS[k].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {row.mode === 'cash' && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => updateRow(row.rowId, { showCalc: !row.showCalc })}
                            aria-expanded={row.showCalc}
                            className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-amber-800 hover:text-amber-900"
                          >
                            <Calculator className="h-3 w-3" aria-hidden="true" />
                            {row.showCalc ? 'Hide change calculator' : 'Change calculator'}
                          </button>
                          {row.showCalc && (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                aria-label="Cash given"
                                placeholder="Gave"
                                value={row.given}
                                onChange={(e) => updateCalc(row.rowId, 'given', e.target.value)}
                                className="glass-input h-9 min-w-0 flex-1 rounded-lg px-2.5 font-mono text-xs tabular-nums text-[#1C1917] placeholder:text-[#8E8781]"
                              />
                              <span className="text-xs text-[#78716C]">−</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                aria-label="Change returned"
                                placeholder="Change back"
                                value={row.change}
                                onChange={(e) => updateCalc(row.rowId, 'change', e.target.value)}
                                className="glass-input h-9 min-w-0 flex-1 rounded-lg px-2.5 font-mono text-xs tabular-nums text-[#1C1917] placeholder:text-[#8E8781]"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-baseline justify-between px-1 pt-0.5">
                  <span className="text-xs text-[#57534E]">Total</span>
                  <span
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      type === 'in' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    ₹{fmt(splitTotal)}
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        {type === 'transfer' && (
          <>
            <div>
              <label
                htmlFor="transfer-note"
                className="mb-1.5 block text-xs font-medium text-[#44403C]"
              >
                Note
              </label>
              <input
                id="transfer-note"
                type="text"
                value={transferDesc}
                onChange={(e) => setTransferDesc(e.target.value)}
                placeholder="e.g. ATM withdrawal, moved to savings"
                className="glass-input h-11 w-full rounded-xl px-3.5 text-sm text-[#1C1917] placeholder:text-[#8E8781]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TRANSFER_TAGS.map((tag) => {
                const active = transferTag === tag.label;
                return (
                  <button
                    key={tag.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleTransferChipClick(tag.label)}
                    className={`h-9 rounded-lg border px-3 text-xs font-medium transition-all whitespace-nowrap sm:h-8 sm:px-2.5 ${
                      active
                        ? 'border-indigo-300/85 bg-indigo-50/78 text-indigo-800'
                        : 'border-white/75 bg-white/48 text-[#57534E] hover:bg-white/78 hover:text-[#1C1917]'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#44403C]">From and to</span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Transfer from account"
                  value={transferFrom}
                  onChange={(e) => {
                    setTransferFrom(e.target.value as BucketKey);
                    setErrorMsg(null);
                  }}
                  className="ledger-select glass-input h-10 min-w-0 flex-1 rounded-xl pl-3 text-sm text-[#1C1917]"
                >
                  {BUCKET_KEYS.map((k) => (
                    <option key={k} value={k} className="bg-white text-[#1C1917]">
                      {BUCKETS[k].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom(transferTo);
                    setTransferTo(transferFrom);
                  }}
                  aria-label="Swap transfer accounts"
                  className="glass-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-indigo-700"
                >
                  <Repeat className="h-4 w-4" aria-hidden="true" />
                </button>
                <select
                  aria-label="Transfer to account"
                  value={transferTo}
                  onChange={(e) => {
                    setTransferTo(e.target.value as BucketKey);
                    setErrorMsg(null);
                  }}
                  className="ledger-select glass-input h-10 min-w-0 flex-1 rounded-xl pl-3 text-sm text-[#1C1917]"
                >
                  {BUCKET_KEYS.map((k) => (
                    <option key={k} value={k} className="bg-white text-[#1C1917]">
                      {BUCKETS[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="transfer-amount"
                className="mb-1.5 block text-xs font-medium text-[#44403C]"
              >
                Amount
              </label>
              <input
                ref={transferAmountRef}
                id="transfer-amount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={transferAmount}
                onChange={(e) => {
                  setTransferAmount(e.target.value);
                  setErrorMsg(null);
                }}
                className="glass-input h-11 w-full rounded-xl px-3.5 font-mono text-sm tabular-nums text-[#1C1917] placeholder:text-[#8E8781]"
              />
            </div>
          </>
        )}

        {type === 'loan' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={loanSubtype === 'borrow'}
                onClick={() => setLoanSubtype('borrow')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-all ${
                  loanSubtype === 'borrow'
                    ? 'border-emerald-200/85 bg-emerald-50/75 text-emerald-800 shadow-[0_2px_8px_rgba(5,150,105,0.1)]'
                    : 'border-[#1C1917]/[0.07] bg-white/25 text-[#57534E] hover:bg-white/45 hover:text-[#1C1917]'
                }`}
              >
                I borrowed
              </button>
              <button
                type="button"
                aria-pressed={loanSubtype === 'lend'}
                onClick={() => setLoanSubtype('lend')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-all ${
                  loanSubtype === 'lend'
                    ? 'border-rose-200/85 bg-rose-50/75 text-rose-800 shadow-[0_2px_8px_rgba(225,29,72,0.1)]'
                    : 'border-[#1C1917]/[0.07] bg-white/25 text-[#57534E] hover:bg-white/45 hover:text-[#1C1917]'
                }`}
              >
                I lent
              </button>
            </div>

            <div>
              <label
                htmlFor="loan-person"
                className="mb-1.5 block text-xs font-medium text-[#44403C]"
              >
                Person
              </label>
              <input
                ref={loanPersonRef}
                id="loan-person"
                type="text"
                value={loanPerson}
                onChange={(e) => {
                  setLoanPerson(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="e.g. Rahul, Papa"
                className="glass-input h-11 w-full rounded-xl px-3.5 text-sm text-[#1C1917] placeholder:text-[#8E8781]"
              />
            </div>

            <div>
              <label
                htmlFor="loan-note"
                className="mb-1.5 block text-xs font-medium text-[#44403C]"
              >
                Note (optional)
              </label>
              <input
                id="loan-note"
                type="text"
                value={loanNote}
                onChange={(e) => setLoanNote(e.target.value)}
                placeholder="e.g. movie tickets"
                className="glass-input h-11 w-full rounded-xl px-3.5 text-sm text-[#1C1917] placeholder:text-[#8E8781]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="loan-bucket"
                  className="mb-1.5 block text-xs font-medium text-[#44403C]"
                >
                  {loanSubtype === 'borrow' ? 'Received into' : 'Paid from'}
                </label>
                <select
                  id="loan-bucket"
                  value={loanBucket}
                  onChange={(e) => setLoanBucket(e.target.value as BucketKey)}
                  className="ledger-select glass-input h-10 w-full rounded-xl pl-3 text-sm text-[#1C1917]"
                >
                  {BUCKET_KEYS.map((k) => (
                    <option key={k} value={k} className="bg-white text-[#1C1917]">
                      {BUCKETS[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="loan-amount"
                  className="mb-1.5 block text-xs font-medium text-[#44403C]"
                >
                  Amount
                </label>
                <input
                  id="loan-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={loanAmount}
                  onChange={(e) => {
                    setLoanAmount(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="glass-input h-11 w-full rounded-xl px-3 font-mono text-sm tabular-nums text-[#1C1917] placeholder:text-[#8E8781]"
                />
              </div>
            </div>
            {editingEntry?.type === 'loan' && (
              <p className="text-[11.5px] text-[#78716C]">
                Any repayments already logged against this loan will be preserved.
              </p>
            )}
          </>
        )}

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-rose-700">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          className={`glass-cta h-12 w-full rounded-xl text-sm font-semibold transition-all duration-150 active:scale-[0.98] sm:h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${primaryBtnStyles}`}
        >
          {submitLabel}
        </button>
      </div>
      </form>
    </div>
  );
};
