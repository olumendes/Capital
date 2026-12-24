import type { PierreTransaction } from '@shared/pierre-types';
import { isCreditCardBillPayment } from './analytics';

export interface RecurringCharge {
  id: string;
  description: string;
  category: string;
  amount: number;
  occurrences: number;
  months: number;
  lastDate: string;
  nextExpectedDate: string;
  confidence: 'alta' | 'media';
}

export interface PossibleDuplicate {
  id: string;
  description: string;
  amount: number;
  dates: string[];
  count: number;
}

export interface UpcomingCommitment {
  id: string;
  description: string;
  amount: number;
  dueDate: string;
  kind: 'parcela' | 'recorrente' | 'fatura';
  detail: string;
}

export interface InstallmentOverview {
  totalRemaining: number;
  installmentsRemaining: number;
  purchases: number;
  next30Days: number;
  commitments: UpcomingCommitment[];
}

export interface CategoryChange {
  category: string;
  current: number;
  previous: number;
  changePercent: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeDescription(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(parcela|parc|pix|ted|doc|compra|pagamento|debito|credito)\b/g, ' ')
    .replace(/\d+\s*\/\s*\d+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function isTransferLike(transaction: PierreTransaction): boolean {
  const category = normalizeDescription(transaction.category);
  const description = normalizeDescription(transaction.description);
  return (
    category.includes('transferencia') ||
    category.includes('investimento') ||
    description.startsWith('transferencia') ||
    description.includes('mesma titularidade')
  );
}

function addMonth(date: Date): Date {
  const next = new Date(date);
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(day, lastDay));
  return next;
}

export function detectRecurringCharges(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
): RecurringCharge[] {
  const groups = new Map<string, PierreTransaction[]>();

  transactions
    .filter((transaction) => transaction.type === 'DEBIT')
    .filter((transaction) => !isCreditCardBillPayment(transaction) && !isTransferLike(transaction))
    .forEach((transaction) => {
      const key = normalizeDescription(transaction.description);
      if (key.length < 3) return;
      groups.set(key, [...(groups.get(key) || []), transaction]);
    });

  const recurring: RecurringCharge[] = [];

  groups.forEach((items, key) => {
    const sorted = [...items].sort((a, b) => +new Date(a.date) - +new Date(b.date));
    const months = new Set(sorted.map((item) => item.date.slice(0, 7)));
    if (sorted.length < 2 || months.size < 2) return;

    const amounts = sorted.map((item) => Math.abs(item.amount));
    const typicalAmount = median(amounts);
    if (typicalAmount <= 0) return;
    const stable = amounts.filter(
      (amount) => Math.abs(amount - typicalAmount) <= Math.max(2, typicalAmount * 0.15),
    );
    if (stable.length < 2 || stable.length / amounts.length < 0.6) return;

    const last = sorted[sorted.length - 1];
    const lastDate = new Date(last.date);
    if (referenceDate.getTime() - lastDate.getTime() > 75 * DAY_MS) return;

    let nextExpected = addMonth(lastDate);
    while (nextExpected.getTime() < referenceDate.getTime() - DAY_MS) {
      nextExpected = addMonth(nextExpected);
    }

    recurring.push({
      id: `recurring:${key}`,
      description: last.description,
      category: last.category || 'Sem categoria',
      amount: typicalAmount,
      occurrences: sorted.length,
      months: months.size,
      lastDate: last.date,
      nextExpectedDate: nextExpected.toISOString(),
      confidence: sorted.length >= 3 && stable.length === amounts.length ? 'alta' : 'media',
    });
  });

  return recurring.sort((a, b) => b.amount - a.amount);
}

export function detectPossibleDuplicates(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
): PossibleDuplicate[] {
  const recent = transactions
    .filter((transaction) => transaction.type === 'DEBIT' && !isTransferLike(transaction))
    .filter((transaction) => referenceDate.getTime() - new Date(transaction.date).getTime() <= 45 * DAY_MS)
    .sort((a, b) => +new Date(a.date) - +new Date(b.date));

  const duplicates: PossibleDuplicate[] = [];
  const used = new Set<string>();

  recent.forEach((transaction, index) => {
    if (used.has(transaction.id)) return;
    const key = normalizeDescription(transaction.description);
    if (!key) return;
    const matches = recent.slice(index + 1).filter((candidate) => {
      const daysApart = Math.abs(+new Date(candidate.date) - +new Date(transaction.date)) / DAY_MS;
      return (
        candidate.id !== transaction.id &&
        normalizeDescription(candidate.description) === key &&
        Math.abs(Math.abs(candidate.amount) - Math.abs(transaction.amount)) < 0.01 &&
        daysApart <= 3
      );
    });
    if (matches.length === 0) return;
    used.add(transaction.id);
    matches.forEach((match) => used.add(match.id));
    duplicates.push({
      id: `duplicate:${key}:${transaction.date}:${Math.abs(transaction.amount).toFixed(2)}`,
      description: transaction.description,
      amount: Math.abs(transaction.amount),
      dates: [transaction.date, ...matches.map((match) => match.date)],
      count: matches.length + 1,
    });
  });

  return duplicates.sort((a, b) => b.amount - a.amount);
}

export function buildInstallmentOverview(
  payload: unknown,
  referenceDate: Date = new Date(),
  horizonDays = 30,
): InstallmentOverview {
  const root = (payload || {}) as Record<string, any>;
  const data = (root.data || root) as Record<string, any>;
  const summary = data.summary || root.summary || {};
  const purchases: any[] = Array.isArray(data.purchases)
    ? data.purchases
    : Array.isArray(root.purchases)
      ? root.purchases
      : [];
  const horizon = referenceDate.getTime() + horizonDays * DAY_MS;
  const commitments: UpcomingCommitment[] = [];

  purchases.forEach((purchase, purchaseIndex) => {
    const installments: any[] = Array.isArray(purchase.installments) ? purchase.installments : [];
    installments
      .filter((installment) => !installment.isPaid && installment.status !== 'POSTED')
      .forEach((installment) => {
        const due = new Date(installment.dueDate);
        if (Number.isNaN(due.getTime()) || due.getTime() > horizon) return;
        commitments.push({
          id: `installment:${purchaseIndex}:${installment.installmentNumber}:${installment.dueDate}`,
          description: purchase.description || installment.description || 'Compra parcelada',
          amount: Math.abs(Number(installment.amount) || 0),
          dueDate: due.toISOString(),
          kind: 'parcela',
          detail: `Parcela ${installment.installmentNumber}/${installment.totalInstallments || purchase.totalInstallments || '?'}`,
        });
      });
  });

  commitments.sort((a, b) => +new Date(a.dueDate) - +new Date(b.dueDate));

  return {
    totalRemaining: Number(summary.totalAmountRemaining) || purchases.reduce(
      (sum, purchase) => sum + (Number(purchase.amountRemaining) || 0),
      0,
    ),
    installmentsRemaining: Number(summary.totalInstallmentsRemaining) || purchases.reduce(
      (sum, purchase) => sum + (Number(purchase.installmentsRemaining) || 0),
      0,
    ),
    purchases: Number(summary.totalPurchases) || purchases.filter(
      (purchase) => (Number(purchase.installmentsRemaining) || 0) > 0,
    ).length,
    next30Days: commitments.reduce((sum, item) => sum + item.amount, 0),
    commitments,
  };
}

export function buildUpcomingCommitments(
  installments: InstallmentOverview,
  recurring: RecurringCharge[],
  billsPayload: unknown,
  referenceDate: Date = new Date(),
  horizonDays = 30,
): UpcomingCommitment[] {
  const horizon = referenceDate.getTime() + horizonDays * DAY_MS;
  const recurringCommitments = recurring
    .filter((item) => new Date(item.nextExpectedDate).getTime() <= horizon)
    .map((item) => ({
      id: item.id,
      description: item.description,
      amount: item.amount,
      dueDate: item.nextExpectedDate,
      kind: 'recorrente' as const,
      detail: item.category,
    }));

  const root = (billsPayload || {}) as Record<string, any>;
  const bills: any[] = Array.isArray(root.data) ? root.data : Array.isArray(root) ? root : [];
  const billCommitments = bills
    .map((bill) => ({ bill, due: new Date(bill.dueDate) }))
    .filter(({ due }) => !Number.isNaN(due.getTime()) && due.getTime() >= referenceDate.getTime() - DAY_MS && due.getTime() <= horizon)
    .map(({ bill, due }, index) => ({
      id: `bill:${bill.id || index}:${bill.dueDate}`,
      description: 'Fatura de cartão',
      amount: Math.abs(Number(bill.totalAmount) || 0),
      dueDate: due.toISOString(),
      kind: 'fatura' as const,
      detail: bill.billClosingDate
        ? `Fechamento em ${new Date(bill.billClosingDate).toLocaleDateString('pt-BR')}`
        : 'Vencimento próximo',
    }));

  return [...installments.commitments, ...recurringCommitments, ...billCommitments].sort(
    (a, b) => +new Date(a.dueDate) - +new Date(b.dueDate),
  );
}

export function findLargestCategoryChange(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
): CategoryChange | null {
  const currentMonth = referenceDate.getMonth();
  const currentYear = referenceDate.getFullYear();
  const previous = new Date(currentYear, currentMonth - 1, 1);
  const totals = new Map<string, { current: number; previous: number }>();

  transactions
    .filter((transaction) => transaction.type === 'DEBIT' && !isCreditCardBillPayment(transaction) && !isTransferLike(transaction))
    .forEach((transaction) => {
      const date = new Date(transaction.date);
      const category = transaction.category || 'Sem categoria';
      const entry = totals.get(category) || { current: 0, previous: 0 };
      if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) {
        entry.current += Math.abs(transaction.amount);
      } else if (date.getMonth() === previous.getMonth() && date.getFullYear() === previous.getFullYear()) {
        entry.previous += Math.abs(transaction.amount);
      }
      totals.set(category, entry);
    });

  const changes = Array.from(totals.entries())
    .filter(([, value]) => value.previous >= 50 && value.current > value.previous)
    .map(([category, value]) => ({
      category,
      ...value,
      changePercent: ((value.current - value.previous) / value.previous) * 100,
    }))
    .filter((change) => change.changePercent >= 25)
    .sort((a, b) => b.changePercent - a.changePercent);

  return changes[0] || null;
}

export interface BudgetPace {
  expectedPercent: number;
  projectedSpent: number;
  safePerDay: number;
  daysRemaining: number;
  pace: 'dentro' | 'atencao' | 'acima';
}

export function calculateBudgetPace(
  monthlyLimit: number,
  currentSpent: number,
  referenceDate: Date = new Date(),
): BudgetPace {
  const daysInMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
  const day = Math.min(referenceDate.getDate(), daysInMonth);
  const expectedPercent = (day / daysInMonth) * 100;
  const projectedSpent = day > 0 ? (currentSpent / day) * daysInMonth : currentSpent;
  const daysRemaining = Math.max(0, daysInMonth - day);
  const safePerDay = daysRemaining > 0 ? Math.max(0, monthlyLimit - currentSpent) / daysRemaining : 0;
  const percentUsed = monthlyLimit > 0 ? (currentSpent / monthlyLimit) * 100 : 0;
  const pace = percentUsed > expectedPercent + 20 || projectedSpent > monthlyLimit * 1.1
    ? 'acima'
    : percentUsed > expectedPercent + 5
      ? 'atencao'
      : 'dentro';

  return { expectedPercent, projectedSpent, safePerDay, daysRemaining, pace };
}
