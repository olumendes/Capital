import { describe, expect, it } from 'vitest';
import { buildFinancialSummary } from './AIChat';

describe('contexto da IA Financeira', () => {
  it('inclui transações do Pierre nos agregados mesmo sem transações manuais', () => {
    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const summary = buildFinancialSummary([], [
      { id: '1', description: 'Mercado', category: 'Alimentação', amount: 100, date, type: 'DEBIT', status: 'POSTED', account_name: 'Conta', account_subtype: 'CHECKING_ACCOUNT' } as any,
      { id: '2', description: 'Salário', category: 'Renda', amount: 1000, date, type: 'CREDIT', status: 'POSTED', account_name: 'Conta', account_subtype: 'CHECKING_ACCOUNT' } as any,
    ]);
    expect(summary.totalTransactions).toBe(2);
    expect(summary.pierreTransactions).toBe(2);
    expect(summary.currentMonth).toEqual({ receitas: 1000, despesas: 100, saldo: 900 });
    expect(summary.categories.some((c) => c.name === 'Alimentação' && c.total === 100)).toBe(true);
    expect(summary.recentTransactions).toHaveLength(2);
  });
});
