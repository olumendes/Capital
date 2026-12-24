import { describe, expect, it } from 'vitest';
import type { PierreTransaction } from '@shared/pierre-types';
import {
  buildInstallmentOverview,
  buildUpcomingCommitments,
  calculateBudgetPace,
  detectPossibleDuplicates,
  detectRecurringCharges,
  findLargestCategoryChange,
} from './financial-insights';

function tx(partial: Partial<PierreTransaction>): PierreTransaction {
  return {
    id: Math.random().toString(36).slice(2),
    description: 'Serviço digital',
    category: 'Serviços digitais',
    currency_code: 'BRL',
    amount: 39.9,
    balance: null,
    date: '2026-12-10',
    type: 'DEBIT',
    status: 'POSTED',
    account_name: 'Conta',
    account_type: 'BANK',
    account_subtype: 'CHECKING_ACCOUNT',
    account_marketing_name: 'Conta',
    ...partial,
  };
}

describe('financial insights', () => {
  const reference = new Date('2026-12-23T12:00:00');

  it('detects a stable monthly recurring charge and projects the next one', () => {
    const recurring = detectRecurringCharges([
      tx({ id: '1', date: '2026-10-10' }),
      tx({ id: '2', date: '2026-11-10' }),
      tx({ id: '3', date: '2026-12-10' }),
      tx({ id: '4', description: 'Mercado', category: 'Alimentação', amount: 210, date: '2026-12-12' }),
    ], reference);

    expect(recurring).toHaveLength(1);
    expect(recurring[0]).toMatchObject({ amount: 39.9, occurrences: 3, confidence: 'alta' });
    expect(recurring[0].nextExpectedDate.slice(0, 10)).toBe('2027-01-10');
  });

  it('flags same description and amount within three days as a possible duplicate', () => {
    const duplicates = detectPossibleDuplicates([
      tx({ id: '1', description: 'Farmácia', amount: 80, date: '2026-12-20' }),
      tx({ id: '2', description: 'Farmácia', amount: 80, date: '2026-12-21' }),
      tx({ id: '3', description: 'Farmácia', amount: 80, date: '2026-11-20' }),
    ], reference);

    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].count).toBe(2);
  });

  it('reads the current Pierre installments shape and sums the next 30 days', () => {
    const overview = buildInstallmentOverview({
      data: {
        summary: {
          totalAmountRemaining: 900,
          totalInstallmentsRemaining: 6,
          totalPurchases: 1,
        },
        purchases: [{
          description: 'Notebook',
          amountRemaining: 900,
          installmentsRemaining: 6,
          totalInstallments: 10,
          installments: [
            { amount: 150, installmentNumber: 5, totalInstallments: 10, dueDate: '2027-01-05', status: 'PENDING', isPaid: false },
            { amount: 150, installmentNumber: 6, totalInstallments: 10, dueDate: '2027-02-05', status: 'PENDING', isPaid: false },
          ],
        }],
      },
    }, reference);

    expect(overview.totalRemaining).toBe(900);
    expect(overview.next30Days).toBe(150);
    expect(overview.commitments[0].detail).toBe('Parcela 5/10');
  });

  it('combines installments, recurring charges and future bills', () => {
    const recurring = detectRecurringCharges([
      tx({ id: '1', date: '2026-11-20' }),
      tx({ id: '2', date: '2026-12-20' }),
    ], new Date('2026-12-23T12:00:00'));
    const upcoming = buildUpcomingCommitments(
      { totalRemaining: 0, installmentsRemaining: 0, purchases: 0, next30Days: 0, commitments: [] },
      recurring,
      { data: [{ id: 'bill-1', dueDate: '2027-01-10', totalAmount: '500.00' }] },
      reference,
    );

    expect(upcoming.map((item) => item.kind)).toEqual(['fatura', 'recorrente']);
  });

  it('finds the category that grew most versus last month', () => {
    const change = findLargestCategoryChange([
      tx({ id: '1', category: 'Restaurantes', amount: 100, date: '2026-11-10' }),
      tx({ id: '2', category: 'Restaurantes', amount: 180, date: '2026-12-10' }),
      tx({ id: '3', category: 'Transporte', amount: 100, date: '2026-11-10' }),
      tx({ id: '4', category: 'Transporte', amount: 110, date: '2026-12-10' }),
    ], reference);

    expect(change).toMatchObject({ category: 'Restaurantes', changePercent: 80 });
  });

  it('calculates budget pace, projection and safe amount per remaining day', () => {
    const pace = calculateBudgetPace(1000, 800, new Date('2026-12-16T12:00:00'));

    expect(pace.expectedPercent).toBeCloseTo(51.6, 1);
    expect(pace.projectedSpent).toBe(1550);
    expect(pace.safePerDay).toBeCloseTo(13.33, 2);
    expect(pace.pace).toBe('acima');
  });
});
