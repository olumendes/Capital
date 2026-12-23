import { describe, it, expect } from 'vitest';
import { calculateNextDueDate } from './expense-schedules';

describe('calculateNextDueDate', () => {
  it('advances monthly recurring expenses by one month', () => {
    expect(calculateNextDueDate('2026-01-15', 'monthly')).toBe('2026-02-15');
  });

  it('advances weekly recurring expenses by seven days', () => {
    expect(calculateNextDueDate('2026-01-15', 'weekly')).toBe('2026-01-22');
  });

  it('keeps one-off entries on the same date', () => {
    expect(calculateNextDueDate('2026-01-15', 'none')).toBe('2026-01-15');
  });
});
