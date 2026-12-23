import { describe, expect, it } from 'vitest';
import { parseJsonBody } from './auth';

describe('parseJsonBody', () => {
  it('parses a valid JSON request body', async () => {
    const request = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'teste@capital.com', password: '123456' })
    });

    await expect(parseJsonBody(request)).resolves.toEqual({
      email: 'teste@capital.com',
      password: '123456'
    });
  });

  it('returns an empty object for an empty body', async () => {
    const request = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: ''
    });

    await expect(parseJsonBody(request)).resolves.toEqual({});
  });
});
