import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Account } from './store';

// Mock del store en memoria (evita filesystem y el singleton que lee env al cargar).
const accounts = new Map<string, Account>();
vi.mock('./store', () => ({
  store: {
    getAccount: vi.fn(async (id: string) => accounts.get(id)),
    upsertAccount: vi.fn(async (a: Account) => { accounts.set(a.id, a); }),
    removeAccount: vi.fn(async (id: string) => { accounts.delete(id); }),
    listAccounts: vi.fn(async () => [...accounts.values()]),
  },
}));

import { exchangeCodeForToken, refreshAccessToken, getAccessToken, requireClientId } from './token';

function mockFetchOnce(body: unknown, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.AZURE_CLIENT_ID = 'client-123';
  delete process.env.AZURE_CLIENT_SECRET;
  accounts.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('token service', () => {
  it('requireClientId lanza si AZURE_CLIENT_ID no está definido', () => {
    delete process.env.AZURE_CLIENT_ID;
    expect(() => requireClientId()).toThrow(/AZURE_CLIENT_ID/);
  });

  it('exchangeCodeForToken hace POST al endpoint de token', async () => {
    const fetchMock = mockFetchOnce({ access_token: 'at', refresh_token: 'rt', expires_in: 3600 });
    vi.stubGlobal('fetch', fetchMock);
    const res = await exchangeCodeForToken('client-123', 'the-code', 'the-verifier');
    expect(res.access_token).toBe('at');
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://login.microsoftonline.com/consumers/oauth2/v2.0/token');
    expect(opts.method).toBe('POST');
    expect(String(opts.body)).toContain('grant_type=authorization_code');
    expect(String(opts.body)).toContain('code_verifier=the-verifier');
    expect(String(opts.body)).not.toContain('client_secret');
  });

  it('incluye client_secret cuando AZURE_CLIENT_SECRET está definido', async () => {
    process.env.AZURE_CLIENT_SECRET = 'super-secret';
    const fetchMock = mockFetchOnce({ access_token: 'at', refresh_token: 'rt', expires_in: 3600 });
    vi.stubGlobal('fetch', fetchMock);
    await exchangeCodeForToken('client-123', 'the-code', 'the-verifier');
    expect(String(fetchMock.mock.calls[0][1].body)).toContain('client_secret=super-secret');
    fetchMock.mockClear();
    await refreshAccessToken('client-123', 'rt');
    expect(String(fetchMock.mock.calls[0][1].body)).toContain('client_secret=super-secret');
  });

  it('refreshAccessToken lanza error en respuesta no-ok', async () => {
    vi.stubGlobal('fetch', mockFetchOnce({ error: 'invalid_grant' }, false, 400));
    await expect(refreshAccessToken('client-123', 'bad')).rejects.toThrow(/refresh failed/i);
  });

  it('getAccessToken rota el refresh token cuando Microsoft lo cambia', async () => {
    accounts.set('acc-1', {
      id: 'acc-1', email: 'a@outlook.com', displayName: 'A',
      refreshToken: 'old-rt', addedAt: '2026-06-19T00:00:00.000Z',
    });
    vi.stubGlobal('fetch', mockFetchOnce({ access_token: 'new-at', refresh_token: 'new-rt', expires_in: 3600 }));
    const token = await getAccessToken('acc-1');
    expect(token).toBe('new-at');
    expect(accounts.get('acc-1')?.refreshToken).toBe('new-rt');
  });
});
