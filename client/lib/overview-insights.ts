import type { PierreTransaction } from '@shared/pierre-types';
import { isExcludedFromMonthlyExpenses } from './analytics';

/**
 * Agregações puras da visão geral (insight, ritmo, mapa de calor, ranking).
 * Geração local e determinística: funciona sem IA e sem rede além dos dados
 * já carregados (Pierre quando configurado, manuais/importadas sempre).
 */


export function currencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function isExpense(tx: PierreTransaction): boolean {
  return tx.type === 'DEBIT' && !isExcludedFromMonthlyExpenses(tx);
}

function txDate(tx: PierreTransaction): Date {
  return new Date(tx.date);
}

function inMonth(tx: PierreTransaction, year: number, month: number): boolean {
  const d = txDate(tx);
  return d.getFullYear() === year && d.getMonth() === month;
}

export interface MonthInsight {
  hasData: boolean;
  currentSpent: number;
  previousSpentSamePeriod: number;
  changePercent: number | null;
  projectedSpent: number;
  topCategory: { name: string; amount: number; sharePercent: number } | null;
  biggestExpense: { description: string; amount: number; date: string } | null;
  income: number;
  summary: string;
  recommendation: string;
}

export function buildMonthInsight(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
  upcomingTotal = 0,
): MonthInsight {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prev = new Date(year, month - 1, 1);

  const current = transactions.filter((tx) => isExpense(tx) && inMonth(tx, year, month));
  const previousSamePeriod = transactions.filter(
    (tx) => isExpense(tx) && inMonth(tx, prev.getFullYear(), prev.getMonth()) && txDate(tx).getDate() <= day,
  );
  const income = transactions
    .filter((tx) => tx.type === 'CREDIT' && inMonth(tx, year, month))
    .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

  const currentSpent = current.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const previousSpentSamePeriod = previousSamePeriod.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const changePercent = previousSpentSamePeriod > 0
    ? ((currentSpent - previousSpentSamePeriod) / previousSpentSamePeriod) * 100
    : null;
  const projectedSpent = day > 0 ? (currentSpent / day) * daysInMonth : currentSpent;

  const byCategory = new Map<string, number>();
  current.forEach((tx) => {
    const name = tx.category || 'Sem categoria';
    byCategory.set(name, (byCategory.get(name) || 0) + Math.abs(tx.amount));
  });
  const topEntry = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  const topCategory = topEntry
    ? { name: topEntry[0], amount: topEntry[1], sharePercent: currentSpent > 0 ? (topEntry[1] / currentSpent) * 100 : 0 }
    : null;

  const biggest = [...current].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0];
  const biggestExpense = biggest
    ? { description: biggest.description, amount: Math.abs(biggest.amount), date: biggest.date }
    : null;

  const hasData = current.length > 0 || income > 0;

  let summary: string;
  let recommendation: string;
  if (!hasData) {
    summary = 'Ainda não há movimentações neste mês para resumir.';
    recommendation = 'Adicione uma transação ou importe seus dados para ver o resumo do mês aqui.';
  } else {
    const parts: string[] = [];
    parts.push(`Você gastou ${currencyBRL(currentSpent)} até o dia ${day} deste mês`);
    if (changePercent !== null) {
      const direction = changePercent > 1 ? 'acima' : changePercent < -1 ? 'abaixo' : 'em linha com';
      parts.push(
        direction === 'em linha com'
          ? `, em linha com o mesmo período do mês passado (${currencyBRL(previousSpentSamePeriod)})`
          : `, ${Math.abs(changePercent).toFixed(0)}% ${direction} do mesmo período do mês passado (${currencyBRL(previousSpentSamePeriod)})`,
      );
    }
    parts.push('.');
    if (topCategory) {
      parts.push(` ${topCategory.name} lidera com ${currencyBRL(topCategory.amount)} (${topCategory.sharePercent.toFixed(0)}% dos gastos).`);
    }
    if (income > 0) {
      parts.push(` Entraram ${currencyBRL(income)} no mês.`);
    }
    summary = parts.join('');

    if (upcomingTotal > 0 && income > 0 && upcomingTotal > income - currentSpent) {
      recommendation = `Atenção: há ${currencyBRL(upcomingTotal)} em compromissos nos próximos 30 dias, acima do que sobrou das entradas do mês. Vale segurar gastos variáveis até a próxima entrada.`;
    } else if (changePercent !== null && changePercent > 15 && topCategory) {
      recommendation = `O ritmo está ${changePercent.toFixed(0)}% acima do mês passado. Se ${topCategory.name} desacelerar, a projeção de fechamento (${currencyBRL(projectedSpent)}) cai junto.`;
    } else if (topCategory && topCategory.sharePercent > 40) {
      recommendation = `${topCategory.name} concentra ${topCategory.sharePercent.toFixed(0)}% dos gastos. Definir um limite para essa categoria na Divisão Financeira ajuda a equilibrar o mês.`;
    } else if (income > 0 && currentSpent < income) {
      recommendation = `Você está gastando menos do que entrou. A projeção de fechamento é ${currencyBRL(projectedSpent)}; o excedente pode ir para um objetivo.`;
    } else {
      recommendation = `Mantendo o ritmo atual, o mês fecha em torno de ${currencyBRL(projectedSpent)}. Acompanhe o mapa de calor para ver os dias mais pesados.`;
    }
  }

  return {
    hasData,
    currentSpent,
    previousSpentSamePeriod,
    changePercent,
    projectedSpent,
    topCategory,
    biggestExpense,
    income,
    summary,
    recommendation,
  };
}

export interface PacePoint {
  day: number;
  current: number | null;
  previous: number;
}

export function buildSpendingPace(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
): { points: PacePoint[]; changePercent: number | null } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const today = referenceDate.getDate();
  const prev = new Date(year, month - 1, 1);
  const prevDays = new Date(year, month, 0).getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalDays = Math.max(daysInMonth, prevDays);

  const daily = (y: number, m: number) => {
    const map = new Map<number, number>();
    transactions
      .filter((tx) => isExpense(tx) && inMonth(tx, y, m))
      .forEach((tx) => {
        const d = txDate(tx).getDate();
        map.set(d, (map.get(d) || 0) + Math.abs(tx.amount));
      });
    return map;
  };
  const currentDaily = daily(year, month);
  const previousDaily = daily(prev.getFullYear(), prev.getMonth());

  let currentAcc = 0;
  let previousAcc = 0;
  let previousAtToday = 0;
  const points: PacePoint[] = [];
  for (let day = 1; day <= totalDays; day += 1) {
    previousAcc += previousDaily.get(day) || 0;
    if (day <= today) {
      currentAcc += currentDaily.get(day) || 0;
      if (day === today) previousAtToday = previousAcc;
    }
    points.push({ day, current: day <= today ? currentAcc : null, previous: previousAcc });
  }
  const changePercent = previousAtToday > 0 ? ((currentAcc - previousAtToday) / previousAtToday) * 100 : null;
  return { points, changePercent };
}

export interface HeatmapDay {
  day: number;
  date: string;
  amount: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
}

export function buildCalendarHeatmap(
  transactions: PierreTransaction[],
  referenceDate: Date = new Date(),
): { days: HeatmapDay[]; averagePerDay: number; biggestDay: HeatmapDay | null; firstWeekday: number } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = referenceDate.getDate();

  const byDay = new Map<number, number>();
  transactions
    .filter((tx) => isExpense(tx) && inMonth(tx, year, month))
    .forEach((tx) => {
      const d = txDate(tx).getDate();
      byDay.set(d, (byDay.get(d) || 0) + Math.abs(tx.amount));
    });

  const max = Math.max(0, ...byDay.values());
  const days: HeatmapDay[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const amount = byDay.get(day) || 0;
    const ratio = max > 0 ? amount / max : 0;
    const intensity = (amount === 0 ? 0 : ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4) as HeatmapDay['intensity'];
    days.push({
      day,
      date: new Date(year, month, day).toISOString(),
      amount,
      intensity,
      isFuture: day > today,
    });
  }
  const spentDays = days.filter((d) => !d.isFuture);
  const total = spentDays.reduce((sum, d) => sum + d.amount, 0);
  const averagePerDay = spentDays.length > 0 ? total / spentDays.length : 0;
  const biggestDay = [...days].sort((a, b) => b.amount - a.amount)[0];
  return {
    days,
    averagePerDay,
    biggestDay: biggestDay && biggestDay.amount > 0 ? biggestDay : null,
    firstWeekday: new Date(year, month, 1).getDay(),
  };
}

export type RankingPeriod = 'mes' | 'mes-anterior' | '3-meses';
export type RankingKind = 'despesas' | 'receitas';

export interface CategoryRankingItem {
  name: string;
  amount: number;
  percent: number;
  previousAmount: number;
  changePercent: number | null;
}

export function buildCategoryRanking(
  transactions: PierreTransaction[],
  period: RankingPeriod,
  kind: RankingKind,
  referenceDate: Date = new Date(),
): { items: CategoryRankingItem[]; total: number } {
  const start = new Date(referenceDate);
  const end = new Date(referenceDate);
  if (period === 'mes') {
    start.setDate(1);
  } else if (period === 'mes-anterior') {
    start.setMonth(start.getMonth() - 1, 1);
    end.setDate(0);
  } else {
    start.setMonth(start.getMonth() - 2, 1);
  }
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  // Período anterior alinhado ao calendário (mês anterior, mesmos dias).
  const prevStart = new Date(start);
  const prevEnd = new Date(end);
  if (period === '3-meses') {
    prevStart.setMonth(prevStart.getMonth() - 3);
    prevEnd.setMonth(prevEnd.getMonth() - 3);
  } else {
    prevStart.setMonth(prevStart.getMonth() - 1);
    prevEnd.setMonth(prevEnd.getMonth() - 1);
  }

  const matches = (tx: PierreTransaction) =>
    kind === 'despesas' ? isExpense(tx) : tx.type === 'CREDIT';

  const totals = (from: Date, to: Date) => {
    const map = new Map<string, number>();
    transactions
      .filter((tx) => matches(tx) && txDate(tx) >= from && txDate(tx) <= to)
      .forEach((tx) => {
        const name = tx.category || 'Sem categoria';
        map.set(name, (map.get(name) || 0) + Math.abs(tx.amount));
      });
    return map;
  };

  const current = totals(start, end);
  const previous = totals(prevStart, prevEnd);
  const total = [...current.values()].reduce((sum, v) => sum + v, 0);

  const items = [...current.entries()]
    .map(([name, amount]) => {
      const previousAmount = previous.get(name) || 0;
      return {
        name,
        amount,
        percent: total > 0 ? (amount / total) * 100 : 0,
        previousAmount,
        changePercent: previousAmount > 0 ? ((amount - previousAmount) / previousAmount) * 100 : null,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return { items, total };
}

export interface DayGroup<T> {
  key: string;
  date: Date;
  items: T[];
  incomeTotal: number;
  expenseTotal: number;
}

export function groupByDay<T extends { date: string; amount: number; isIncome: boolean }>(
  items: T[],
): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();
  items.forEach((item) => {
    const date = new Date(item.date);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const group = groups.get(key) || {
      key,
      date: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
      items: [],
      incomeTotal: 0,
      expenseTotal: 0,
    };
    group.items.push(item);
    if (item.isIncome) group.incomeTotal += Math.abs(item.amount);
    else group.expenseTotal += Math.abs(item.amount);
    groups.set(key, group);
  });
  return [...groups.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
}

const AVATAR_COLORS = [
  '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a',
  '#0891b2', '#ca8a04', '#dc2626', '#4f46e5', '#0d9488',
];

export function entityColor(name: string): string {
  let hash = 0;
  const normalized = (name || '?').trim().toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function entityInitials(name: string): string {
  const words = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}
