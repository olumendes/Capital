import { startOfMonth, endOfMonth, subMonths, format, eachMonthOfInterval } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { Category, Transaction } from '@shared/financial-types';
import type { PierreTransaction } from '@shared/pierre-types';

export interface AnalyticsFilters {
  startDate?: string;
  endDate?: string;
}

function normalizeCategoryName(value?: string | null) {
  return (value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const CREDIT_CARD_BILL_PAYMENT_PATTERNS = [
  'pagamento de cartao de credito',
  'pagamento de cartao',
  'pagamento da fatura',
  'pagamento de fatura',
];

export function isCreditCardBillPayment(transaction: PierreTransaction): boolean {
  const fields = [
    normalizeCategoryName(transaction.category),
    normalizeCategoryName(transaction.description),
    normalizeCategoryName((transaction as { original_category?: string | null }).original_category),
  ];

  return fields.some((field) =>
    CREDIT_CARD_BILL_PAYMENT_PATTERNS.some((pattern) => field.includes(pattern))
  );
}

export function isCreditCardAccountTransaction(transaction: PierreTransaction): boolean {
  return transaction.account_subtype?.toUpperCase() === 'CREDIT_CARD';
}

export function isExcludedFromMonthlyExpenses(transaction: PierreTransaction): boolean {
  return transaction.type === 'DEBIT' &&
    (isCreditCardBillPayment(transaction) || isCreditCardAccountTransaction(transaction));
}

function resolveCategoryId(categoryName: string | null, categories: Category[]) {
  if (!categoryName) return undefined;

  const normalizedName = normalizeCategoryName(categoryName);
  const exactMatch = categories.find((category) => normalizeCategoryName(category.name) === normalizedName);
  if (exactMatch) return exactMatch.id;

  const byIdMatch = categories.find((category) => normalizeCategoryName(category.id) === normalizedName);
  if (byIdMatch) return byIdMatch.id;

  return undefined;
}

export function convertManualTransactionsForAnalytics(
  transactions: Transaction[],
  categories: Category[] = []
): PierreTransaction[] {
  return transactions.map((transaction) => {
    const category = categories.find((item) => item.id === transaction.category);

    return {
      id: transaction.id,
      description: transaction.description,
      category: category?.name || transaction.categoryName || transaction.category,
      currency_code: 'BRL',
      amount: Math.abs(transaction.amount),
      balance: null,
      date: transaction.date,
      type: transaction.type === 'receita' ? 'CREDIT' : 'DEBIT',
      status: 'POSTED',
      account_name: 'Manual',
      account_type: 'BANK',
      account_subtype: 'CHECKING_ACCOUNT',
      account_marketing_name: 'Manual',
    };
  });
}

export function mergeTransactionsForAnalytics(
  pierreTransactions: PierreTransaction[],
  manualTransactions: Transaction[],
  categories: Category[] = []
): PierreTransaction[] {
  return [
    ...pierreTransactions,
    ...convertManualTransactionsForAnalytics(manualTransactions, categories),
  ];
}

export function getRevenueAndExpenseTotals(
  transactions: PierreTransaction[],
  filters: AnalyticsFilters,
  referenceDate: Date = new Date()
) {
  const startDate = filters.startDate ? new Date(filters.startDate) : startOfMonth(referenceDate);
  const endDate = filters.endDate ? new Date(filters.endDate) : endOfMonth(referenceDate);
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(23, 59, 59, 999);

  const filtered = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.date);
    return transactionDate >= startDate && transactionDate <= endDate;
  });

  const creditTransactions = filtered.filter((transaction) => transaction.type === 'CREDIT');
  const receitas = creditTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);

  const debitTransactions = filtered.filter((transaction) => transaction.type === 'DEBIT');
  const despesas = debitTransactions
    .filter((transaction) => !isExcludedFromMonthlyExpenses(transaction))
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const creditCardPayments = debitTransactions
    .filter(isCreditCardBillPayment)
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

  return {
    monthlyReceitas: receitas,
    monthlyDespesas: despesas,
    monthlyCreditCardPayments: creditCardPayments,
    filteredTransactions: filtered,
  };
}

export function buildExpenseDistribution(
  transactions: PierreTransaction[],
  categories: Category[],
  filters: AnalyticsFilters,
  referenceDate: Date = new Date()
) {
  const startDate = filters.startDate ? new Date(filters.startDate) : startOfMonth(referenceDate);
  const endDate = filters.endDate ? new Date(filters.endDate) : endOfMonth(referenceDate);
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(23, 59, 59, 999);

  const periodExpenses = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.date);
    return transaction.type === 'DEBIT' &&
      !isExcludedFromMonthlyExpenses(transaction) &&
      transactionDate >= startDate &&
      transactionDate <= endDate;
  });

  const expensesByCategory = new Map<string, number>();
  periodExpenses.forEach((transaction) => {
    const rawCategory = (transaction as any).categoryName || transaction.category;
    const categoryId = resolveCategoryId(rawCategory, categories) || 'outros-despesas';
    const current = expensesByCategory.get(categoryId) || 0;
    expensesByCategory.set(categoryId, current + Math.abs(transaction.amount));
  });

  const total = Array.from(expensesByCategory.values()).reduce((sum, value) => sum + value, 0);

  return Array.from(expensesByCategory.entries())
    .map(([categoryId, amount]) => {
      const category = categories.find((item) => item.id === categoryId);
      return {
        name: category?.name || categoryId,
        value: amount,
        color: category?.color || '#8884d8',
        percentage: total > 0 ? (amount / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export function buildMonthlyEvolution(
  transactions: PierreTransaction[],
  filters: AnalyticsFilters,
  referenceDate: Date = new Date()
) {
  const sixMonthsAgo = subMonths(referenceDate, 5);
  const months = eachMonthOfInterval({
    start: startOfMonth(sixMonthsAgo),
    end: endOfMonth(referenceDate),
  });

  return months.map((month) => {
    const monthStart = startOfMonth(month);
    const monthEnd = endOfMonth(month);

    const monthTransactions = transactions.filter((transaction) => {
      const transactionDate = new Date(transaction.date);
      return transactionDate >= monthStart && transactionDate <= monthEnd;
    });

    const receitas = monthTransactions
      .filter((transaction) => transaction.type === 'CREDIT')
      .reduce((sum, transaction) => sum + transaction.amount, 0);

    const despesas = monthTransactions
      .filter((transaction) => transaction.type === 'DEBIT' && !isExcludedFromMonthlyExpenses(transaction))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

    return {
      month: format(month, 'MMM/yy', { locale: ptBR }),
      receitas,
      despesas,
      saldo: receitas - despesas,
    };
  });
}

export function buildExpenseTrend(transactions: PierreTransaction[], referenceDate: Date = new Date()) {
  const threeMonthsAgo = subMonths(referenceDate, 2);
  const recentExpenses = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.date);
    return transaction.type === 'DEBIT' && !isExcludedFromMonthlyExpenses(transaction) && transactionDate >= threeMonthsAgo;
  });

  const expensesByDate = new Map<string, number>();
  recentExpenses.forEach((transaction) => {
    const dateKey = transaction.date;
    const current = expensesByDate.get(dateKey) || 0;
    expensesByDate.set(dateKey, current + Math.abs(transaction.amount));
  });

  return Array.from(expensesByDate.entries())
    .map(([date, amount]) => ({
      date: format(new Date(date), 'dd/MM', { locale: ptBR }),
      valor: amount,
      media: 0,
    }))
    .sort((a, b) => new Date(a.date.split('/').reverse().join('-')).getTime() - new Date(b.date.split('/').reverse().join('-')).getTime())
    .map((item, index, sortedData) => {
      let sum = item.valor;
      let count = 1;

      for (let i = 1; i <= 2 && index - i >= 0; i++) {
        sum += sortedData[index - i].valor;
        count++;
      }

      return {
        ...item,
        media: sum / count,
      };
    });
}

export function buildRevenueTrend(transactions: PierreTransaction[], referenceDate: Date = new Date()) {
  const threeMonthsAgo = subMonths(referenceDate, 2);
  const recentRevenues = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.date);
    return transaction.type === 'CREDIT' && transactionDate >= threeMonthsAgo;
  });

  const revenuesByDate = new Map<string, number>();
  recentRevenues.forEach((transaction) => {
    const dateKey = transaction.date;
    const current = revenuesByDate.get(dateKey) || 0;
    revenuesByDate.set(dateKey, current + transaction.amount);
  });

  return Array.from(revenuesByDate.entries())
    .map(([date, amount]) => ({
      date: format(new Date(date), 'dd/MM', { locale: ptBR }),
      valor: amount,
      media: 0,
    }))
    .sort((a, b) => new Date(a.date.split('/').reverse().join('-')).getTime() - new Date(b.date.split('/').reverse().join('-')).getTime())
    .map((item, index, sortedData) => {
      let sum = item.valor;
      let count = 1;

      for (let i = 1; i <= 2 && index - i >= 0; i++) {
        sum += sortedData[index - i].valor;
        count++;
      }

      return {
        ...item,
        media: sum / count,
      };
    });
}
