// src/app/api/auth/login/route.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';

const setCookie = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ set: setCookie }),
}));

import { GET } from './route';

beforeEach(() => {
  process.env.AZURE_CLIENT_ID = 'client-123';
  setCookie.mockClear();
});

describe('GET /api/auth/login', () => {
  it('redirige a Microsoft y fija cookies de PKCE y state', async () => {
    const res = await GET();
    expect(res.status).toBe(307);
    const location = res.headers.get('location')!;
    expect(location).toContain('login.microsoftonline.com/consumers/oauth2/v2.0/authorize');
    expect(location).toContain('client_id=client-123');
    const cookieNames = setCookie.mock.calls.map((c) => c[0]);
    expect(cookieNames).toContain('pkce_verifier');
    expect(cookieNames).toContain('oauth_state');
  });
});
