import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/graph', () => ({
  listMessages: vi.fn().mockResolvedValue([{ id: 'm1', code: '123456' }]),
  getMessage: vi.fn(),
}));

import { GET } from './route';

afterEach(() => vi.restoreAllMocks());

describe('GET /api/messages', () => {
  it('400 si falta el parámetro account', async () => {
    const res = await GET(new NextRequest('http://localhost:3000/api/messages'));
    expect(res.status).toBe(400);
  });

  it('devuelve mensajes para una cuenta', async () => {
    const res = await GET(new NextRequest('http://localhost:3000/api/messages?account=acc-1'));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data[0].id).toBe('m1');
  });
});
