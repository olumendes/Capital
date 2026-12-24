import { describe, it, expect } from 'vitest';
import { getRevenueAndExpenseTotals, buildExpenseDistribution, isCreditCardBillPayment, convertManualTransactionsForAnalytics, mergeTransactionsForAnalytics } from './analytics';
import type { Transaction } from '@shared/financial-types';
import type { Category } from '@shared/financial-types';
import type { PierreTransaction } from '@shared/pierre-types';

describe('analytics helpers', () => {
  const categories: Category[] = [
    { id: 'alimentacao', name: 'Alimentação', type: 'despesa', icon: 'utensils', color: '#ef4444' },
    { id: 'transporte', name: 'Transporte', type: 'despesa', icon: 'car', color: '#f59e0b' },
  ];

  const transactions: PierreTransaction[] = [
    {
      id: '1',
      description: 'Salário',
      category: 'Salary',
      currency_code: 'BRL',
      amount: 1000,
      balance: 1000,
      date: '2024-05-10',
      type: 'CREDIT',
      status: 'POSTED',
      account_name: 'Conta',
      account_type: 'checking',
      account_subtype: 'checking',
      account_marketing_name: 'Conta',
    },
    {
      id: '2',
      description: 'Mercado',
      category: 'Alimentação',
      currency_code: 'BRL',
      amount: 40,
      balance: 960,
      date: '2024-05-12',
      type: 'DEBIT',
      status: 'POSTED',
      account_name: 'Conta',
      account_type: 'checking',
      account_subtype: 'checking',
      account_marketing_name: 'Conta',
    },
    {
      id: '3',
      description: 'Uber',
      category: 'Transporte',
      currency_code: 'BRL',
      amount: 25,
      balance: 935,
      date: '2024-05-14',
      type: 'DEBIT',
      status: 'POSTED',
      account_name: 'Conta',
      account_type: 'checking',
      account_subtype: 'checking',
      account_marketing_name: 'Conta',
    },
    {
      id: '4',
      description: 'Cartão de crédito',
      category: 'Transporte',
      currency_code: 'BRL',
      amount: 50,
      balance: 885,
      date: '2024-05-15',
      type: 'DEBIT',
      status: 'POSTED',
      account_name: 'Cartão',
      account_type: 'credit_card',
      account_subtype: 'CREDIT_CARD',
      account_marketing_name: 'Cartão',
    },
    {
      id: '5',
      description: 'Transferência enviada|Fatura cartão',
      category: 'Pagamento de cartão de crédito',
      currency_code: 'BRL',
      amount: -1324,
      balance: 500,
      date: '2024-05-16',
      type: 'DEBIT',
      status: 'POSTED',
      account_name: 'Nubank',
      account_type: 'BANK',
      account_subtype: 'CHECKING_ACCOUNT',
      account_marketing_name: 'Conta',
    },
  ];

  it('totals revenue and expenses from Pierre transactions within the selected period', () => {
    const result = getRevenueAndExpenseTotals(transactions, { startDate: '2024-05-01', endDate: '2024-05-31' }, new Date('2024-05-15'));

    expect(result.monthlyReceitas).toBe(1000);
    expect(result.monthlyDespesas).toBe(65);
    expect(result.monthlyCreditCardPayments).toBe(1324);
  });

  it('detects credit card bill payments by category name', () => {
    const billPayment = transactions.find((transaction) => transaction.id === '5');
    expect(billPayment).toBeDefined();
    expect(isCreditCardBillPayment(billPayment!)).toBe(true);
  });

  it('includes manual transactions when merging analytics data', () => {
    const manualTransactions: Transaction[] = [
      {
        id: 'manual-1',
        type: 'receita',
        category: 'salario',
        categoryName: 'Salário',
        description: 'Salário manual',
        amount: 500,
        date: '2024-05-20',
        source: 'manual',
        createdAt: '2024-05-20',
        updatedAt: '2024-05-20',
      },
    ];

    const merged = mergeTransactionsForAnalytics(transactions, manualTransactions, categories);
    const result = getRevenueAndExpenseTotals(merged, { startDate: '2024-05-01', endDate: '2024-05-31' }, new Date('2024-05-20'));

    expect(result.monthlyReceitas).toBe(1500);
    expect(convertManualTransactionsForAnalytics(manualTransactions, categories)[0].type).toBe('CREDIT');
  });

  it('groups expenses by matched categories instead of falling back to a generic bucket', () => {
    const result = buildExpenseDistribution(transactions, categories, { startDate: '2024-05-01', endDate: '2024-05-31' }, new Date('2024-05-15'));

    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Alimentação', value: 40 }),
        expect.objectContaining({ name: 'Transporte', value: 25 }),
      ])
    );
  });
});
