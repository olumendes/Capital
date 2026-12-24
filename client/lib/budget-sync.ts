import type { Transaction } from '@shared/financial-types';
import type { BudgetCategory, BudgetExpense } from '@shared/budget-types';
import type { PierreTransaction } from '@shared/pierre-types';
import { isCreditCardBillPayment } from './analytics';

export interface BudgetExpenseInput {
  id: string;
  amount: number;
  description: string;
  date: string;
  categoryName: string;
}

const PIERRE_CATEGORY_COLORS = ['#3B82F6', '#8B5CF6', '#06B6D4', '#F97316', '#10B981', '#EF4444', '#D946EF', '#0EA5E9'];

export function normalizeBudgetText(text?: string) {
  return (text || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function isCurrentMonthDate(dateString: string, referenceDate: Date = new Date()) {
  const date = new Date(dateString);
  return date.getMonth() === referenceDate.getMonth() &&
    date.getFullYear() === referenceDate.getFullYear();
}

export function collectPierreBudgetExpenses(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date()
): BudgetExpenseInput[] {
  return transactions
    .filter((transaction) => transaction.type === 'DEBIT')
    .filter((transaction) => !isCreditCardBillPayment(transaction))
    .filter((transaction) => isCurrentMonthDate(transaction.date, referenceDate))
    .map((transaction) => ({
      id: transaction.id,
      amount: Math.abs(transaction.amount),
      description: transaction.description || transaction.category || 'Despesa Pierre',
      date: transaction.date,
      categoryName: transaction.category || 'Outras Despesas',
    }));
}

export function collectManualBudgetExpenses(
  transactions: Transaction[],
  referenceDate: Date = new Date()
): BudgetExpenseInput[] {
  return transactions
    .filter((transaction) => transaction.type === 'despesa')
    .filter((transaction) => isCurrentMonthDate(transaction.date, referenceDate))
    .map((transaction) => ({
      id: transaction.id,
      amount: Math.abs(transaction.amount),
      description: transaction.description,
      date: transaction.date,
      categoryName: transaction.categoryName || transaction.category || 'Outras Despesas',
    }));
}

export function resolveBudgetCategoryId(
  categoryName: string,
  categories: BudgetCategory[]
): string | undefined {
  const normalized = normalizeBudgetText(categoryName);
  if (!normalized) return undefined;

  const exactMatch = categories.find((category) =>
    normalizeBudgetText(category.name) === normalized ||
    normalizeBudgetText(category.id) === normalized
  );
  if (exactMatch) return exactMatch.id;

  const partialMatch = categories.find((category) => {
    const categoryNameNormalized = normalizeBudgetText(category.name);
    return normalized.includes(categoryNameNormalized) || categoryNameNormalized.includes(normalized);
  });
  if (partialMatch) return partialMatch.id;

  const fallback = categories.find((category) =>
    normalizeBudgetText(category.id) === 'outros-despesas' ||
    normalizeBudgetText(category.name) === 'outras despesas'
  );

  return fallback?.id;
}

export function buildBudgetCategoriesFromExpenseInputs(
  expenseInputs: BudgetExpenseInput[],
  existingCategories: BudgetCategory[] = []
): BudgetCategory[] {
  const existingNames = new Set(existingCategories.map((category) => normalizeBudgetText(category.name)));
  const categoriesToCreate: BudgetCategory[] = [];

  expenseInputs.forEach((expense) => {
    const normalized = normalizeBudgetText(expense.categoryName);
    if (!normalized || existingNames.has(normalized)) return;

    existingNames.add(normalized);
    categoriesToCreate.push({
      id: crypto.randomUUID(),
      name: expense.categoryName,
      monthlyLimit: 0,
      description: 'Categoria sincronizada automaticamente',
      icon: 'tag',
      color: PIERRE_CATEGORY_COLORS[categoriesToCreate.length % PIERRE_CATEGORY_COLORS.length],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  return categoriesToCreate;
}

export function buildBudgetExpensesFromInputs(
  expenseInputs: BudgetExpenseInput[],
  categories: BudgetCategory[],
  existingExpenses: BudgetExpense[] = []
): BudgetExpense[] {
  const alreadyMapped = new Set(
    existingExpenses
      .filter((expense) => expense.transactionId)
      .map((expense) => expense.transactionId!)
  );

  const categoryMap = new Map<string, string>();
  categories.forEach((category) => {
    categoryMap.set(normalizeBudgetText(category.name), category.id);
  });

  const expenses: BudgetExpense[] = [];

  expenseInputs.forEach((input) => {
    if (alreadyMapped.has(input.id)) return;

    let categoryId = resolveBudgetCategoryId(input.categoryName, categories);
    if (!categoryId) {
      categoryId = categoryMap.get(normalizeBudgetText(input.categoryName));
    }
    if (!categoryId) return;

    expenses.push({
      id: crypto.randomUUID(),
      categoryId,
      amount: input.amount,
      description: input.description,
      date: input.date,
      transactionId: input.id,
    });
    alreadyMapped.add(input.id);
  });

  return expenses;
}

export function syncBudgetFromTransactionSources(
  pierreTransactions: PierreTransaction[],
  manualTransactions: Transaction[],
  categories: BudgetCategory[],
  existingExpenses: BudgetExpense[],
  referenceDate: Date = new Date()
) {
  const expenseInputs = [
    ...collectPierreBudgetExpenses(pierreTransactions, referenceDate),
    ...collectManualBudgetExpenses(manualTransactions, referenceDate),
  ];

  const categoriesToAdd = buildBudgetCategoriesFromExpenseInputs(expenseInputs, categories);
  const mergedCategories = [...categories, ...categoriesToAdd];
  const expensesToAdd = buildBudgetExpensesFromInputs(expenseInputs, mergedCategories, existingExpenses);

  return {
    categories: mergedCategories,
    categoriesToAdd,
    expensesToAdd,
    expenseInputs,
  };
}

// A API guarda o limite mensal em allocated_amount. Mapear de volta sem
// zerar limite/ícone/cor — era isso que fazia a edição sumir ao recarregar.
export function mapApiBudgetCategory(apiCategory: any, saved?: BudgetCategory): BudgetCategory {
  const allocated = Number(apiCategory?.allocated_amount);
  return {
    id: apiCategory.id,
    name: apiCategory.name,
    monthlyLimit: Number.isFinite(allocated) && allocated > 0
      ? allocated
      : (saved?.monthlyLimit ?? (Number.isFinite(allocated) ? allocated : 0)),
    description: saved?.description,
    icon: apiCategory.icon || saved?.icon,
    color: apiCategory.color || saved?.color,
    createdAt: apiCategory.created_at,
    updatedAt: apiCategory.updated_at,
  };
}

// Categorias que só existem localmente (ex.: criadas pela sincronização do
// Pierre) não podem ser apagadas pela carga da API, senão as edições nelas
// se perdem a cada recarregamento.
export function mergeApiAndLocalBudgetCategories(
  apiCategories: any[],
  savedCategories: BudgetCategory[] | null | undefined
): BudgetCategory[] {
  const saved = Array.isArray(savedCategories) ? savedCategories : [];
  const savedById = new Map(saved.map((cat) => [cat.id, cat]));
  const mapped = (apiCategories || []).map((c) => mapApiBudgetCategory(c, savedById.get(c.id)));
  const apiIds = new Set(mapped.map((cat) => cat.id));
  const localOnly = saved.filter((cat) => !apiIds.has(cat.id));
  return [...mapped, ...localOnly];
}
