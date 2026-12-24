import { describe, expect, it } from 'vitest';
import type { PierreTransaction } from '@shared/pierre-types';
import {
  buildCalendarHeatmap,
  buildCategoryRanking,
  buildMonthInsight,
  buildSpendingPace,
  entityColor,
  entityInitials,
  groupByDay,
} from './overview-insights';

function tx(partial: Partial<PierreTransaction>): PierreTransaction {
  return {
    id: Math.random().toString(36).slice(2),
    description: 'Compra',
    category: 'Alimentação',
    currency_code: 'BRL',
    amount: 100,
    balance: null,
    date: '2026-12-10T12:00:00',
    type: 'DEBIT',
    status: 'POSTED',
    account_name: 'Conta',
    account_type: 'BANK',
    account_subtype: 'CHECKING_ACCOUNT',
    account_marketing_name: 'Conta',
    ...partial,
  } as PierreTransaction;
}

const ref = new Date(2026, 11, 23, 12); // 23/12/2026

describe('buildMonthInsight', () => {
  it('resume mês atual vs mesmo período anterior com recomendação', () => {
    const insight = buildMonthInsight([
      tx({ amount: 300, date: '2026-12-05T12:00:00' }),
      tx({ amount: 200, category: 'Transporte', date: '2026-12-20T12:00:00' }),
      tx({ amount: 250, date: '2026-11-05T12:00:00' }),
      tx({ amount: 900, date: '2026-11-28T12:00:00' }), // fora do mesmo período
      tx({ amount: 5000, type: 'CREDIT', category: 'Salário', date: '2026-12-01T12:00:00' }),
    ], ref);
    expect(insight.currentSpent).toBe(500);
    expect(insight.previousSpentSamePeriod).toBe(250);
    expect(insight.changePercent).toBeCloseTo(100);
    expect(insight.topCategory?.name).toBe('Alimentação');
    expect(insight.biggestExpense?.amount).toBe(300);
    expect(insight.summary).toContain('acima');
    expect(insight.recommendation.length).toBeGreaterThan(10);
  });

  it('sem dados não finge resumo', () => {
    const insight = buildMonthInsight([], ref);
    expect(insight.hasData).toBe(false);
    expect(insight.summary).toContain('Ainda não há');
  });

  it('ignora pagamento de fatura nos gastos', () => {
    const insight = buildMonthInsight([
      tx({ amount: 1000, category: 'Pagamento de cartão de crédito', date: '2026-12-10T12:00:00' }),
      tx({ amount: 50, date: '2026-12-10T12:00:00' }),
    ], ref);
    expect(insight.currentSpent).toBe(50);
  });
});

describe('buildSpendingPace', () => {
  it('acumula atual até hoje e anterior o mês todo', () => {
    const pace = buildSpendingPace([
      tx({ amount: 100, date: '2026-12-01T12:00:00' }),
      tx({ amount: 50, date: '2026-12-23T12:00:00' }),
      tx({ amount: 80, date: '2026-11-01T12:00:00' }),
      tx({ amount: 40, date: '2026-11-30T12:00:00' }),
    ], ref);
    expect(pace.points[22].current).toBe(150);
    expect(pace.points[23].current).toBeNull();
    expect(pace.points[29].previous).toBe(120);
    expect(pace.changePercent).toBeCloseTo(((150 - 80) / 80) * 100);
  });
});

describe('buildCalendarHeatmap', () => {
  it('intensidade, média e maior dia', () => {
    const heat = buildCalendarHeatmap([
      tx({ amount: 100, date: '2026-12-02T12:00:00' }),
      tx({ amount: 400, date: '2026-12-10T12:00:00' }),
    ], ref);
    expect(heat.days).toHaveLength(31);
    expect(heat.days[9].intensity).toBe(4);
    expect(heat.days[1].intensity).toBe(1);
    expect(heat.days[30].isFuture).toBe(true);
    expect(heat.biggestDay?.day).toBe(10);
    expect(heat.averagePerDay).toBeCloseTo(500 / 23);
  });
});

describe('buildCategoryRanking', () => {
  it('ranking com percentual e variação vs período anterior', () => {
    const ranking = buildCategoryRanking([
      tx({ amount: 300, date: '2026-12-05T12:00:00' }),
      tx({ amount: 100, category: 'Transporte', date: '2026-12-06T12:00:00' }),
      tx({ amount: 150, date: '2026-11-05T12:00:00' }),
    ], 'mes', 'despesas', ref);
    expect(ranking.total).toBe(400);
    expect(ranking.items[0].name).toBe('Alimentação');
    expect(ranking.items[0].percent).toBeCloseTo(75);
    expect(ranking.items[0].changePercent).toBeCloseTo(100);
    expect(ranking.items[1].changePercent).toBeNull();
  });
});

describe('groupByDay', () => {
  it('agrupa com subtotais e ordena desc', () => {
    const groups = groupByDay([
      { date: '2026-12-10T10:00:00', amount: 50, isIncome: false },
      { date: '2026-12-10T18:00:00', amount: 1000, isIncome: true },
      { date: '2026-12-12T10:00:00', amount: 30, isIncome: false },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].expenseTotal).toBe(30);
    expect(groups[1].incomeTotal).toBe(1000);
    expect(groups[1].expenseTotal).toBe(50);
  });
});

describe('entity avatar helpers', () => {
  it('cor estável e iniciais', () => {
    expect(entityColor('Nubank')).toBe(entityColor('nubank'));
    expect(entityInitials('Banco Inter')).toBe('BI');
    expect(entityInitials('Nubank')).toBe('NU');
  });
});
