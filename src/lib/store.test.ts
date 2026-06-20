// src/lib/store.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore, type Account } from './store';

function makeAccount(over: Partial<Account> = {}): Account {
  return {
    id: 'id-1', email: 'a@outlook.com', displayName: 'A',
    refreshToken: 'rt-1', addedAt: '2026-06-19T00:00:00.000Z', ...over,
  };
}

let file: string;
beforeEach(async () => {
  file = path.join(os.tmpdir(), `accounts-test-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
});
afterEach(async () => {
  await fs.rm(file, { force: true });
});

describe('createStore', () => {
  it('devuelve [] cuando el archivo no existe', async () => {
    const store = createStore(file);
    expect(await store.listAccounts()).toEqual([]);
  });

  it('hace upsert y lee de vuelta', async () => {
    const store = createStore(file);
    await store.upsertAccount(makeAccount());
    expect(await store.listAccounts()).toHaveLength(1);
    expect((await store.getAccount('id-1'))?.email).toBe('a@outlook.com');
  });

  it('upsert actualiza una cuenta existente sin duplicar', async () => {
    const store = createStore(file);
    await store.upsertAccount(makeAccount());
    await store.upsertAccount(makeAccount({ refreshToken: 'rt-2' }));
    const all = await store.listAccounts();
    expect(all).toHaveLength(1);
    expect(all[0].refreshToken).toBe('rt-2');
  });

  it('removeAccount elimina', async () => {
    const store = createStore(file);
    await store.upsertAccount(makeAccount());
    await store.removeAccount('id-1');
    expect(await store.listAccounts()).toEqual([]);
  });

  it('cifra el archivo cuando hay clave y lo lee de vuelta', async () => {
    const store = createStore(file, 'clave-secreta');
    await store.upsertAccount(makeAccount());
    const raw = await fs.readFile(file, 'utf8');
    expect(raw).not.toContain('rt-1'); // está cifrado
    expect((await store.getAccount('id-1'))?.refreshToken).toBe('rt-1');
  });
});
