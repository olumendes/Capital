import { useState, useCallback } from 'react';
import { pierreFinanceService } from '../services/pierreFinanceService';
import { useFinancial } from '../contexts/FinancialContext';

export function usePierreAllTransactions() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addTransaction, categories, addCategory } = useFinancial();

  const fetchAndIntegrateAllTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch both bank and credit card transactions
      const [bankTransactions, creditCardTransactions] = await Promise.all([
        pierreFinanceService.getTransactions(),
        pierreFinanceService.getCreditCardTransactions()
      ]);

      const allTransactions = [
        ...(bankTransactions || []),
        ...(creditCardTransactions || [])
      ];

      if (allTransactions && allTransactions.length > 0) {
        const normalize = (s?: string) => (s || '')
          .normalize('NFD')
          .replace(/\p{Diacritic}/gu, '')
          .toLowerCase()
          .trim();

        const findCategoryIdByName = async (name?: string) => {
          if (!name) return categories[0]?.id;
          const match = categories.find(c => normalize(c.name) === normalize(name));
          if (match) return match.id;
          // fallback: try match by id-like slug
          const byId = categories.find(c => normalize(c.id) === normalize(name));
          if (byId) return byId.id;
          // fallback to default "Outras Despesas"
          const defaultCat = categories.find(c => normalize(c.name) === 'outras despesas' || normalize(c.id) === 'outros-despesas');
          
          if (defaultCat && name === 'Outras Despesas') {
             return defaultCat.id;
          }

          // If not found, dynamically create the new category for this Pierre transaction
          const PIERRE_COLORS = ['#3B82F6', '#8B5CF6', '#06B6D4', '#F97316', '#10B981', '#EF4444', '#D946EF', '#0EA5E9'];
          try {
            const newCatId = await addCategory({
              name: name,
              icon: 'tag',
              color: PIERRE_COLORS[Math.floor(Math.random() * PIERRE_COLORS.length)],
              type: 'despesa' // usually pierre imports are expenses, but this is a default
            });
            if (newCatId) return newCatId;
          } catch (e) {
            console.error('Error creating missing category during Pierre sync', e);
          }

          return defaultCat?.id || categories[0]?.id;
        };

        for (const transaction of allTransactions) {
          try {
            // Resolve category id from current categories by matching the Pierre category name
            const resolvedCategoryId = await findCategoryIdByName(transaction.category || undefined);
            const resolvedCategoryName = transaction.category || 'Outras Despesas';

            await addTransaction({
              type: transaction.type === 'credit' ? 'receita' : 'despesa',
              category: resolvedCategoryId || categories[0]?.id,
              categoryName: resolvedCategoryName,
              description: transaction.description || transaction.merchantName || 'Transação Pierre',
              amount: transaction.amount,
              date: transaction.date,
              source: 'pierre',
              sourceDetails: {
                pierreId: transaction.id,
                accountId: (transaction as any).accountId || (transaction as any).account_id || undefined,
                accountName: (transaction as any).accountName || (transaction as any).account_name || undefined,
                provider: (transaction as any).provider || 'pierre',
                externalId: (transaction as any).externalId || undefined
              },
              tags: ['pierre', transaction.type === 'credit' ? 'receita' : 'despesa']
            });
          } catch (txError) {
            // Continue with next transaction if one fails
            console.error('Error adding Pierre transaction:', txError);
          }
        }
        setError(null);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao buscar transações do Pierre';
      setError(message);
      console.error('Erro ao buscar transações do Pierre:', err);
    } finally {
      setLoading(false);
    }
  }, [addTransaction, categories, addCategory]);

  return {
    loading,
    error,
    fetchAndIntegrateAllTransactions
  };
}
