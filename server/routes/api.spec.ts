import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCategoriesMock = vi.fn();
const createExpenseScheduleMock = vi.fn();
const createTransactionMock = vi.fn();
const ensureUserExistsMock = vi.fn();

vi.mock('../services/database', () => ({
  DatabaseService: vi.fn().mockImplementation(() => ({
    getCategories: getCategoriesMock,
    createExpenseSchedule: createExpenseScheduleMock,
    createTransaction: createTransactionMock,
    ensureUserExists: ensureUserExistsMock,
  })),
}));

vi.mock('../utils/personal-user', () => ({
  getPersonalUserId: vi.fn(() => 'user-1'),
}));

import { handleAPI } from './api';

describe('handleAPI expense schedules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCategoriesMock.mockResolvedValue([{ id: 'cat-1', type: 'despesa' }]);
    createExpenseScheduleMock.mockResolvedValue({ id: 'schedule-1', title: 'Aluguel', amount: 1000, next_due_date: '2026-07-10' });
    createTransactionMock.mockResolvedValue({ id: 'transaction-1' });
    ensureUserExistsMock.mockResolvedValue(undefined);
  });

  it('creates a transaction when a new expense schedule is created', async () => {
    const request = new Request('https://example.com/api/expense-schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Aluguel',
        amount: 1000,
        next_due_date: '2026-07-10',
        type: 'despesa',
        frequency: 'monthly',
      }),
    });

    const response = await handleAPI(request, { DB: {} as any, JWT_SECRET: 'secret', ENVIRONMENT: 'test' } as any);
    const payload = await response.json();

    expect(payload.success).toBe(true);
    expect(createTransactionMock).toHaveBeenCalled();
  });
});
