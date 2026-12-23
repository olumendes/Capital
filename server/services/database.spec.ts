import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from './database';

describe('DatabaseService.ensureUserExists', () => {
  it('creates a user row when the requested user does not exist', async () => {
    const prepareCalls: string[] = [];
    const firstMock = vi.fn().mockResolvedValueOnce(null);
    const runMock = vi.fn().mockResolvedValue({ changes: 1 });

    const db = {
      prepare: vi.fn((query: string) => {
        prepareCalls.push(query);
        return {
          bind: vi.fn(() => ({
            first: firstMock,
            run: runMock,
            all: vi.fn().mockResolvedValue({ results: [] }),
          })),
        };
      }),
    };

    const service = new DatabaseService(db as any);
    await service.ensureUserExists('personal-user');

    expect(prepareCalls).toHaveLength(2);
    expect(prepareCalls[0]).toContain('SELECT 1 FROM users WHERE id = ?');
    expect(prepareCalls[1]).toContain('INSERT INTO users');
    expect(runMock).toHaveBeenCalled();
  });
});
