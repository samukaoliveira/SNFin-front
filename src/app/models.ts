export interface Identity {
  user?: string;
  space: string;
  spaces: string[];
}

export interface Account {
  id: number;
  name: string;
  type: string;
  initialBalance: number;
  includeInTotal: boolean;
  archived: boolean;
  balance: number;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  parentId: number | null;
  archived: boolean;
}

export interface Card {
  id: number;
  description: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  archived: boolean;
  paymentAccountId: number | null;
  availableLimit: number;
}

export interface Entry {
  id: number;
  description: string;
  date: string;
  amount: number;
  kind: string;
  paid: boolean;
  settledOn: string | null;
  cardId: number | null;
  invoiceId: number | null;
  invoiceMonth: string | null;
  repetition: string;
  groupId: string | null;
  sequence: number;
  count: number;
  accountId: number | null;
  categoryId: number | null;
  notes: string | null;
  transferId: string | null;
  externalReference: string | null;
  hiddenFromInvoice: boolean;
  frequency: string;
}

export interface Payment {
  id: number;
  date: string;
  amount: number;
  accountId: number | null;
}

export interface Invoice {
  id: number;
  cardId: number;
  month: string;
  dueDate: string;
  expenses: number;
  credits: number;
  carry: number;
  total: number;
  paid: number;
  outstanding: number;
  transferredOut: number;
  outgoingCarryId: number | null;
  entries: Entry[];
  payments: Payment[];
  status: string;
}

export interface Dashboard {
  month: string;
  expectedIncome: number;
  expectedExpenses: number;
  realizedIncome: number;
  realizedExpenses: number;
  previousBalance: number;
  projectedBalance: number;
  cashBalance: number;
  entries: Entry[];
  invoices: Invoice[];
}

export interface EntryPage {
  items: Entry[];
  page: number;
  size: number;
  total: number;
}

export interface ReportRow {
  period: string;
  categoryId: number | null;
  category: string;
  color: string;
  income: number;
  expenses: number;
}

export interface BalancePoint {
  period: string;
  income: number;
  expenses: number;
  balance: number;
}

export interface BudgetLine {
  categoryId: number;
  month: string;
  limit: number;
  paid: number;
  pending: number;
  remaining: number;
}

export interface BudgetSummary {
  month: string;
  rootLimits: number;
  budgets: BudgetLine[];
}

export interface AuditItem {
  id: number;
  time: string;
  actor: string;
  action: string;
  detail: string;
  beforeState: string | null;
  afterState: string | null;
}

export interface Attachment {
  id: number;
  filename: string;
  mediaType: string;
  size: number;
}
