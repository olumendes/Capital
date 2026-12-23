import { describe, expect, it, vi } from 'vitest';
import { onRequest } from './[[path]]';

describe('Pages function fallback', () => {
  it('serves the frontend for non-api routes', async () => {
    const assetsFetch = vi.fn().mockResolvedValue(
      new Response('<html>SPA shell</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );

    const env = {
      DB: {} as any,
      JWT_SECRET: 'test-secret',
      ENVIRONMENT: 'test',
      ASSETS: { fetch: assetsFetch },
    } as any;

    const request = new Request('https://example.com/');
    const response = await onRequest({ request, env });

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('SPA shell');
    expect(assetsFetch).toHaveBeenCalled();
  });
});
