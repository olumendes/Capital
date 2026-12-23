import { useEffect, useMemo, useState } from 'react';
import { useFinancial } from '../contexts/FinancialContext';
import {
  buildExpenseDistribution,
  buildMonthlyEvolution,
  buildExpenseTrend,
  buildRevenueTrend,
  mergeTransactionsForAnalytics,
} from '../lib/analytics';
import type { PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';

export function useChartData() {
  const { categories, filters, transactions } = useFinancial();
  const [pierreTransactions, setPierreTransactions] = useState<PierreTransaction[]>([]);

  useEffect(() => {
    const fetchPierreTransactions = async () => {
      try {
        const now = new Date();
        const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        const params = new URLSearchParams();
        params.append('startDate', startDate.toISOString().slice(0, 10));
        params.append('endDate', endDate.toISOString().slice(0, 10));
        params.append('format', 'raw');
        params.append('includeStatus', 'POSTED');

        const response = await fetch(`/api/pierre/transactions?${params.toString()}`);
        if (!response.ok) {
          setPierreTransactions([]);
          return;
        }

        const data: PierreTransactionsResponse = await response.json();
        if (data.success && Array.isArray(data.data)) {
          setPierreTransactions(data.data);
        } else {
          setPierreTransactions([]);
        }
      } catch (error) {
        console.error('[useChartData] Failed to load Pierre transactions', error);
        setPierreTransactions([]);
      }
    };

    fetchPierreTransactions();
  }, []);

  const combinedTransactions = useMemo(() => {
    return mergeTransactionsForAnalytics(pierreTransactions, transactions, categories);
  }, [pierreTransactions, transactions, categories]);

  const [expenseDistribution, setExpenseDistribution] = useState<any[]>([]);

  useEffect(() => {
    const fetchExpensiveCategories = async () => {
      try {
        const now = new Date();
        const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        const params = new URLSearchParams();
        params.append('startDate', startDate.toISOString().slice(0, 10));
        params.append('endDate', endDate.toISOString().slice(0, 10));

        const response = await fetch(`/api/pierre/expensive-categories?${params.toString()}`);
        if (response.ok) {
          const data = await response.json();
          // Pierre may return { data: [...] }, { categories: [...] } or an array directly
          const rawList: any[] = Array.isArray(data)
            ? data
            : Array.isArray(data.data)
            ? data.data
            : Array.isArray(data.categories)
            ? data.categories
            : [];

          if (rawList.length > 0) {
            const colors = ['#f87171', '#fb923c', '#fbbf24', '#34d399', '#60a5fa', '#818cf8', '#a78bfa', '#f472b6'];
            let total = rawList.reduce((sum: number, item: any) => sum + (item.amount || item.totalAmount || item.value || 0), 0);
            if (total === 0) total = 1;

            const mapped = rawList.map((item: any, index: number) => {
              const value = item.amount || item.totalAmount || item.value || 0;
              return {
                name: item.categoryName || item.category || item.name || 'Outros',
                value,
                percentage: item.percentage || item.percentual || (value / total * 100),
                color: colors[index % colors.length]
              };
            });

            setExpenseDistribution(mapped);
          } else {
            setExpenseDistribution([]);
          }
        }
      } catch (err) {
        console.error('[useChartData] Failed to fetch expensive categories', err);
        setExpenseDistribution([]);
      }
    };

    fetchExpensiveCategories();
  }, []);

  const monthlyEvolution = useMemo(() => {
    return buildMonthlyEvolution(combinedTransactions, filters);
  }, [combinedTransactions, filters]);

  const expenseTrend = useMemo(() => {
    return buildExpenseTrend(combinedTransactions, new Date());
  }, [combinedTransactions]);

  const revenueTrend = useMemo(() => {
    return buildRevenueTrend(combinedTransactions, new Date());
  }, [combinedTransactions]);

  return {
    expenseDistribution,
    monthlyEvolution,
    expenseTrend,
    revenueTrend,
  };
}
