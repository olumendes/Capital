import { describe, expect, it } from 'vitest';
import { handlePierreAPI } from './worker';

describe('handlePierreAPI', () => {
  it('returns empty fallback (no personal data versioned) when no Pierre API key is configured', async () => {
    const request = new Request('https://example.com/api/pierre/transactions?startDate=2026-07-01&endDate=2026-07-31');

    const response = await handlePierreAPI(request, {
      DB: {} as any,
      JWT_SECRET: 'secret',
      ENVIRONMENT: 'test',
    } as any);

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.success).toBe(true);
    expect(Array.isArray(payload.data)).toBe(true);
    expect(payload.data.length).toBe(0);
  });
});
