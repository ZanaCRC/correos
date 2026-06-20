// src/lib/graph.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { listMessages, getMessage } from './graph';

vi.mock('./token', () => ({ getAccessToken: vi.fn().mockResolvedValue('fake-token') }));

afterEach(() => vi.restoreAllMocks());

function graphFetchMock(map: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const key = Object.keys(map).find((k) => url.includes(k));
    return {
      ok: true,
      status: 200,
      json: async () => map[key!],
      text: async () => JSON.stringify(map[key!]),
    };
  });
}

describe('graph service', () => {
  it('listMessages mezcla inbox y junk, ordena por fecha y detecta código', async () => {
    vi.stubGlobal('fetch', graphFetchMock({
      'mailFolders/inbox/messages': {
        value: [{
          id: 'm1', subject: 'Tu código es 445566', from: { emailAddress: { address: 'no-reply@x.com' } },
          receivedDateTime: '2026-06-19T10:00:00Z', bodyPreview: 'Tu código de verificación es 445566', isRead: false,
        }],
      },
      'mailFolders/junkemail/messages': {
        value: [{
          id: 'm2', subject: 'Promo', from: { emailAddress: { address: 'spam@x.com' } },
          receivedDateTime: '2026-06-19T11:00:00Z', bodyPreview: 'oferta', isRead: true,
        }],
      },
    }));

    const list = await listMessages('acc-1');
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('m2'); // más reciente primero
    expect(list[0].folder).toBe('junk');
    const m1 = list.find((m) => m.id === 'm1')!;
    expect(m1.code).toBe('445566');
    expect(m1.from).toBe('no-reply@x.com');
  });

  it('getMessage devuelve bodyHtml y código del cuerpo', async () => {
    vi.stubGlobal('fetch', graphFetchMock({
      '/me/messages/m1': {
        id: 'm1', subject: 'Seguridad', from: { emailAddress: { address: 'no-reply@x.com' } },
        receivedDateTime: '2026-06-19T10:00:00Z', bodyPreview: 'prev', isRead: false,
        body: { contentType: 'html', content: '<p>Tu código de verificación es <b>778899</b></p>' },
      },
    }));

    const msg = await getMessage('acc-1', 'm1');
    expect(msg.bodyHtml).toContain('778899');
    expect(msg.code).toBe('778899');
  });

  it('lanza error en respuesta no-ok de Graph', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 401, json: async () => ({}), text: async () => 'unauthorized',
    }));
    await expect(listMessages('acc-1')).rejects.toThrow(/Graph error 401/);
  });
});
