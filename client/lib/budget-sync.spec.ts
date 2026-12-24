import { describe, it, expect } from 'vitest';
import { mapApiBudgetCategory, mergeApiAndLocalBudgetCategories } from './budget-sync';
import type { BudgetCategory } from '@shared/budget-types';

const saved: BudgetCategory = {
  id: 'cat-1', name: 'Mercado', monthlyLimit: 900, description: 'desc',
  icon: 'shopping-cart', color: '#22c55e',
  createdAt: '2026-01-01', updatedAt: '2026-01-02',
};

describe('persistência das categorias de orçamento', () => {
  it('mapeia allocated_amount/ícone/cor da API sem zerar', () => {
    const mapped = mapApiBudgetCategory({
      id: 'cat-1', name: 'Mercado', allocated_amount: 1200,
      icon: 'utensils', color: '#ef4444',
      created_at: '2026-01-01', updated_at: '2026-01-03',
    }, saved);
    expect(mapped.monthlyLimit).toBe(1200);
    expect(mapped.icon).toBe('utensils');
    expect(mapped.color).toBe('#ef4444');
    expect(mapped.description).toBe('desc');
  });

  it('usa o valor local quando a API ainda tem limite zerado', () => {
    const mapped = mapApiBudgetCategory({
      id: 'cat-1', name: 'Mercado', allocated_amount: 0,
      icon: null, color: null, created_at: '2026-01-01', updated_at: '2026-01-03',
    }, saved);
    expect(mapped.monthlyLimit).toBe(900);
    expect(mapped.icon).toBe('shopping-cart');
    expect(mapped.color).toBe('#22c55e');
  });

  it('mantém categorias só-locais após a carga da API', () => {
    const localOnly = { ...saved, id: 'local-1', name: 'Pierre' };
    const merged = mergeApiAndLocalBudgetCategories([{
      id: 'cat-1', name: 'Mercado', allocated_amount: 1200,
      icon: 'utensils', color: '#ef4444',
      created_at: '2026-01-01', updated_at: '2026-01-03',
    }], [saved, localOnly]);
    expect(merged.map((c) => c.id)).toEqual(['cat-1', 'local-1']);
    expect(merged[1].monthlyLimit).toBe(900);
  });
});
