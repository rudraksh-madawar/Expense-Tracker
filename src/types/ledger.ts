export type EntryType = 'out' | 'transfer' | 'in' | 'loan';
export type LoanSubtype = 'borrow' | 'lend';
export type NavTab = 'overview' | 'balance' | 'analysis' | 'budgets' | 'loans' | 'history' | 'backup';
export type AnalysisView = 'spent' | 'received' | 'loan';
export type LoanChartMode = 'net' | 'owed' | 'owe';

export type BucketKey = 'sbi' | 'bom' | 'cash' | 'coins' | 'savings';

export type ModeKey =
  | 'sbi_upi'
  | 'sbi_atm'
  | 'bom_upi'
  | 'bom_atm'
  | 'cash'
  | 'coins'
  | 'savings'
  | 'other';

export interface BucketMeta {
  key: BucketKey;
  label: string;
  dot: string;
  description: string;
}

export interface BreakdownItem {
  mode: ModeKey;
  bucket: BucketKey;
  label: string;
  amount: number;
}

export interface BaseHistoryEntry {
  id: string;
  total: number;
  ts: number;
  category?: string | null;
}

export interface CashFlowEntry extends BaseHistoryEntry {
  type: 'in' | 'out';
  desc: string;
  breakdown: BreakdownItem[];
  paidBy?: string;
}

export interface TransferEntry extends BaseHistoryEntry {
  type: 'transfer';
  desc: string;
  from: BucketKey;
  to: BucketKey;
}

export interface LoanEntry extends BaseHistoryEntry {
  type: 'loan';
  subtype: LoanSubtype;
  person: string;
  note?: string;
  bucket: BucketKey;
  noCash?: boolean;
}

export interface LoanRepayEntry extends BaseHistoryEntry {
  type: 'loan_repay';
  subtype: LoanSubtype;
  person: string;
  bucket: BucketKey;
  loanId?: string;
}

export type HistoryEntry = CashFlowEntry | TransferEntry | LoanEntry | LoanRepayEntry;

export interface LoanRecord {
  id: string;
  type: LoanSubtype;
  person: string;
  note?: string;
  bucket: BucketKey;
  amount: number;
  remaining: number;
  ts: number;
  noCash?: boolean;
}

export interface MonthlyTotals {
  label: string;
  out: number;
  in: number;
}

export interface CustomCategories {
  out: string[];
  in: string[];
}

export type BudgetPeriod = 'monthly' | 'daily';

export interface BudgetSettings {
  monthlyLimit: number | null;
  dailyLimit?: number | null;
  categories: Record<string, number>;
  categoryPeriods?: Record<string, BudgetPeriod>;
}

export interface LedgerState {
  balances: Record<BucketKey, number>;
  history: HistoryEntry[];
  loans: LoanRecord[];
  monthlyArchive: Record<string, MonthlyTotals>;
  categories: CustomCategories;
  budgets?: BudgetSettings;
}

export interface TransferTag {
  label: string;
  from: BucketKey;
  to: BucketKey;
}

export interface RadialSegment {
  key?: string;
  name: string;
  subtitle?: string;
  amt: number;
  color: string;
  pct: number;
  items?: CashFlowEntry[];
}

export interface BackupPayload {
  app: 'expense-tracker';
  version: 2;
  exportedAt: string;
  data: LedgerState;
}
