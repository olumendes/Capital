import { useMemo, useState, useEffect } from 'react';
import { useFinancial } from '../contexts/FinancialContext';
import { useInvestments } from '../contexts/InvestmentContext';
import { FinancialSummary } from '@shared/financial-types';
import { PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';
import { format, subMonths } from 'date-fns';
import { getRevenueAndExpenseTotals, mergeTransactionsForAnalytics } from '../lib/analytics';

export function useFinancialSummary(): FinancialSummary & {
  investmentValue: number;
  allocatedToGoals: number;
  availableBalance: number;
  saldoMes: number;
  saldoTotal: number;
  availableBalanceMonth: number;
  availableBalanceTotal: number;
  fgtsBalance: number;
  totalWithFGTS: number;
  monthlyReceitas: number;
  monthlyDespesas: number;
  monthlyCreditCardPayments: number;
  pierreReceitas: number;
  pierreDespesas: number;
  pierreTransactionCount: number;
} {
  const { summary: transactionSummary, transactions, categories, fgtsBalance, filters } = useFinancial();
  const { summary: investmentSummary, getTotalAllocatedToGoals, investments } = useInvestments();

  const [pierreTransactions, setPierreTransactions] = useState<PierreTransaction[]>([]);

  // Fetch Pierre transactions - always fetch a larger window, filter locally
  useEffect(() => {
    const fetchPierreTransactions = async () => {
      try {
        const now = new Date();

        // Always fetch last 3 months to have enough data
        const startDate = subMonths(now, 3);
        const startDateStr = format(startDate, 'yyyy-MM-dd');
        const endDateStr = format(now, 'yyyy-MM-dd');

        const params = new URLSearchParams();
        params.append('startDate', startDateStr);
        params.append('endDate', endDateStr);
        params.append('format', 'raw');
        params.append('includeStatus', 'POSTED');

        console.log(`[useFinancialSummary] Fetching Pierre transactions for ${startDateStr} to ${endDateStr}`);

        const response = await fetch(`/api/pierre/transactions?${params.toString()}`);
        if (!response.ok) {
          console.error('[useFinancialSummary] Pierre API error response:', response.status, response.statusText);
          setPierreTransactions([]);
          return;
        }

        const data: PierreTransactionsResponse = await response.json();
        console.log('[useFinancialSummary] Pierre API response success:', data.success);
        console.log('[useFinancialSummary] Total transactions from API:', data.data?.length || 0);

        if (data.success && Array.isArray(data.data)) {
          setPierreTransactions(data.data);
        } else {
          console.warn('[useFinancialSummary] Pierre API returned unsuccessful response:', data);
          setPierreTransactions([]);
        }
      } catch (error) {
        console.error('[useFinancialSummary] Error fetching Pierre transactions:', error);
        setPierreTransactions([]);
      }
    };

    fetchPierreTransactions();
  }, []);

  return useMemo(() => {
    const allocatedToGoals = getTotalAllocatedToGoals();
    const now = new Date();

    // Filter Pierre transactions locally by the applied filters
    // If no filters are applied, default to current month only (as per spec: "MOSTRAR SOMENTE DO MÊS ATUAL")
    let startDate: Date;
    let endDate: Date;

    if (filters.startDate && filters.endDate) {
      // Use applied filters
      startDate = new Date(filters.startDate);
      endDate = new Date(filters.endDate);
    } else {
      // Default to the period from the 29th of the previous month through the end of the current month
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 29);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    }

    // Normalize time boundaries
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    console.log('[useFinancialSummary] Filter date range:', {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      filters: filters
    });

    const manualTransactionsInPeriod = transactions.filter((transaction) => {
      const transactionDate = new Date(transaction.date);
      return transactionDate >= startDate && transactionDate <= endDate;
    });

    const combinedTransactions = mergeTransactionsForAnalytics(
      pierreTransactions,
      manualTransactionsInPeriod,
      categories
    );

    const { monthlyReceitas, monthlyDespesas, monthlyCreditCardPayments } = getRevenueAndExpenseTotals(
      combinedTransactions,
      {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      },
      now
    );

    const filteredCombinedTransactions = combinedTransactions.filter(t => {
      const tDate = new Date(t.date);
      return tDate >= startDate && tDate <= endDate;
    });

    console.log('[useFinancialSummary] Filtered Transactions:', {
      totalPierreTransactions: pierreTransactions.length,
      totalManualTransactions: transactions.length,
      manualInPeriod: manualTransactionsInPeriod.length,
      totalFiltered: filteredCombinedTransactions.length,
      creditSum: monthlyReceitas,
      debitSum: monthlyDespesas,
      dateRange: {
        startDate: filters.startDate,
        endDate: filters.endDate
      }
    });

    // Saldo respeitando os filtros aplicados
    const saldoMes = monthlyReceitas - monthlyDespesas - monthlyCreditCardPayments;

    // Investimentos respeitando filtros
    const investmentsFiltered = investments.filter(inv => {
      const invDate = new Date(inv.purchaseDate);
      if (filters.startDate && invDate < new Date(filters.startDate)) return false;
      if (filters.endDate && invDate > new Date(filters.endDate)) return false;
      return true;
    });

    const investmentValueThisMonth = investmentsFiltered.reduce((sum, inv) => sum + (inv.purchasePrice * inv.quantity), 0);

    // Saldo total = receitas - despesas (já calculados com filtros aplicados)
    const saldoTotal = monthlyReceitas - monthlyDespesas;

    // Saldo com investimentos filtrados
    const saldoTotalComInvestimentos = saldoTotal + investmentValueThisMonth;

    // Saldo total incluindo FGTS (FGTS é sempre incluso, não respeita filtros)
    const totalWithFGTS = saldoTotalComInvestimentos + fgtsBalance;

    // Saldos disponíveis (descontando alocações para objetivos)
    const availableBalanceMonth = saldoMes - allocatedToGoals;
    const availableBalanceTotal = totalWithFGTS - allocatedToGoals;

    // Valores consolidados (Pierre + manual) para o dashboard
    const totalReceitas = monthlyReceitas;
    const totalDespesas = monthlyDespesas;

    console.log('[useFinancialSummary] Final Summary:', {
      totalReceitas: totalReceitas.toFixed(2),
      totalDespesas: totalDespesas.toFixed(2),
      monthlyCreditCardPayments: monthlyCreditCardPayments.toFixed(2),
      transactionCount: filteredCombinedTransactions.length,
      saldoMes: saldoMes.toFixed(2)
    });

    return {
      totalReceitas,
      totalDespesas,
      saldoAtual: saldoTotalComInvestimentos,
      variacaoMensal: transactionSummary.variacaoMensal,
      maioresGastos: transactionSummary.maioresGastos,
      // Additional fields
      saldoMes,
      saldoTotal,
      investmentValue: investmentValueThisMonth,
      allocatedToGoals,
      availableBalance: availableBalanceTotal,
      availableBalanceMonth,
      availableBalanceTotal,
      fgtsBalance,
      totalWithFGTS,
      monthlyReceitas: totalReceitas,
      monthlyDespesas: totalDespesas,
      monthlyCreditCardPayments,
      pierreReceitas: totalReceitas,
      pierreDespesas: totalDespesas,
      pierreTransactionCount: filteredCombinedTransactions.length
    };
  }, [transactionSummary, transactions, categories, investmentSummary, getTotalAllocatedToGoals, investments, fgtsBalance, pierreTransactions, filters]);
}
