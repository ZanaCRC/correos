# Lector de correos Microsoft - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App local Next.js que lee correos de múltiples cuentas personales de Microsoft vía Graph API, con selector de cuentas siempre disponible y detección de códigos OTP.

**Architecture:** Next.js 16 App Router. Las cuentas se autentican una vez por OAuth2 (authorization code + PKCE) contra el endpoint `consumers` de Microsoft; el refresh token se guarda en un archivo JSON local. Las route handlers refrescan el access token bajo demanda y consultan Microsoft Graph. La UI (cliente) consume rutas `/api/*`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, Vitest + @testing-library/react (jsdom), Microsoft Graph API, OAuth2 PKCE. Gestor de paquetes: **pnpm**.

## Global Constraints

- Node `fetch` global (no instalar axios/node-fetch).
- Solo cuentas personales de Microsoft: tenant `consumers`.
- Scopes OAuth exactos: `Mail.Read offline_access User.Read`.
- Redirect URI exacto: `http://localhost:3000/api/auth/callback`.
- Endpoints exactos: auth base `https://login.microsoftonline.com/consumers/oauth2/v2.0`, Graph base `https://graph.microsoft.com/v1.0`.
- Tokens de acceso solo viven en memoria del servidor; nunca se envían al cliente.
- Archivos secretos (`.env.local`, `accounts.json`) van en `.gitignore`.
- Next.js 16: en route handlers `params` es `Promise`, `cookies()` es async, query params desde `request.nextUrl.searchParams`.
- Alias de import `@/` apunta a `src/` (ya configurado en `tsconfig.json`).
- Comando de test: `pnpm test` (= `vitest run`). Tests unitarios por archivo: `pnpm vitest run <ruta>`.

---

### Task 1: Tooling de pruebas

**Files:**
- Modify: `package.json` (scripts + devDependencies)
- Create: `vitest.config.ts`
- Create: `src/lib/smoke.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: comando `pnpm test`; alias `@/` resuelto en tests; entorno por defecto `node` (los tests de UI declararán `jsdom` por archivo).

- [ ] **Step 1: Instalar dependencias de test**

```bash
pnpm add -D vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: Añadir script de test en `package.json`**

En la sección `"scripts"`, añadir:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 3: Crear `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
```

- [ ] **Step 4: Escribir test de humo**

```ts
// src/lib/smoke.test.ts
import { describe, it, expect } from 'vitest';

describe('tooling', () => {
  it('runs vitest', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Ejecutar y verificar que pasa**

Run: `pnpm test`
Expected: PASS, 1 test.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts src/lib/smoke.test.ts
git commit -m "chore: add vitest tooling"
```

---

### Task 2: Detector de códigos OTP

**Files:**
- Create: `src/lib/otp.ts`
- Test: `src/lib/otp.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `extractCode(subject: string, text: string): string | null` — devuelve el código más probable o `null`.

- [ ] **Step 1: Escribir los tests (fallan)**

```ts
// src/lib/otp.test.ts
import { describe, it, expect } from 'vitest';
import { extractCode } from './otp';

describe('extractCode', () => {
  it('detecta código en español con palabra clave', () => {
    expect(extractCode('', 'Tu código de verificación es 492817')).toBe('492817');
  });

  it('detecta código en inglés', () => {
    expect(extractCode('', 'Your verification code is 738291')).toBe('738291');
  });

  it('detecta código de 7 dígitos con dos puntos', () => {
    expect(extractCode('', 'Microsoft account security code: 1234567')).toBe('1234567');
  });

  it('detecta código presente en el asunto', () => {
    expect(extractCode('123456 is your code', 'Hola')).toBe('123456');
  });

  it('ignora un año cuando no hay palabra clave', () => {
    expect(extractCode('Newsletter', 'Lo mejor del 2024 para ti')).toBeNull();
  });

  it('no confunde un teléfono largo con un código', () => {
    expect(extractCode('', 'Llámanos al 18005551234 para más info')).toBeNull();
  });

  it('devuelve null si no hay candidatos', () => {
    expect(extractCode('Hola', 'Sin números aquí')).toBeNull();
  });

  it('prefiere el token de 6 dígitos junto a la palabra clave', () => {
    expect(extractCode('', 'Pedido 12 confirmado. Tu code es 884412 gracias')).toBe('884412');
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm vitest run src/lib/otp.test.ts`
Expected: FAIL ("extractCode is not a function" / módulo no encontrado).

- [ ] **Step 3: Implementar `src/lib/otp.ts`**

```ts
const KEYWORDS = [
  'codigo', 'código', 'code', 'verificacion', 'verificación',
  'verification', 'verify', 'otp', 'one-time', 'one time',
  'contraseña', 'password', 'passcode', 'security', 'seguridad',
  'pin', 'access code',
];

// Tokens: 4-8 dígitos, o 6-8 alfanuméricos en mayúscula.
const TOKEN_RE = /\b([0-9]{4,8}|[A-Z0-9]{6,8})\b/g;

export function extractCode(subject: string, text: string): string | null {
  const haystack = `${subject ?? ''}\n${text ?? ''}`;
  const lower = haystack.toLowerCase();

  const kwPositions: number[] = [];
  for (const kw of KEYWORDS) {
    let idx = lower.indexOf(kw);
    while (idx !== -1) {
      kwPositions.push(idx);
      idx = lower.indexOf(kw, idx + kw.length);
    }
  }

  const candidates: { value: string; index: number; score: number }[] = [];
  let m: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(haystack)) !== null) {
    const value = m[1];
    const index = m.index;
    const isDigits = /^[0-9]+$/.test(value);
    if (!isDigits && !/[0-9]/.test(value)) continue; // alfanum sin dígitos: descartar

    let nearest = Infinity;
    for (const p of kwPositions) nearest = Math.min(nearest, Math.abs(p - index));

    let score = 0;
    if (nearest <= 50) score += 100;
    else if (nearest <= 120) score += 50;
    if (isDigits && value.length >= 6 && value.length <= 8) score += 30;
    else if (isDigits && value.length >= 4) score += 10;
    else score += 5;
    if (value.length === 4 && /^(19|20)\d{2}$/.test(value)) score -= 20; // posible año

    candidates.push({ value, index, score });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = candidates[0];
  if (best.score <= 0) return null;
  // sin contexto de palabra clave, solo aceptar un token "fuerte" de 6-8 dígitos
  if (kwPositions.length === 0 && !/^[0-9]{6,8}$/.test(best.value)) return null;
  return best.value;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: `pnpm vitest run src/lib/otp.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/otp.ts src/lib/otp.test.ts
git commit -m "feat: add OTP code detector"
```

---

### Task 3: Almacenamiento de cuentas

**Files:**
- Create: `src/lib/store.ts`
- Test: `src/lib/store.test.ts`
- Modify: `.gitignore` (añadir `accounts.json`)

**Interfaces:**
- Consumes: nada.
- Produces:
  - `interface Account { id: string; email: string; displayName: string; refreshToken: string; addedAt: string }`
  - `interface Store { listAccounts(): Promise<Account[]>; getAccount(id: string): Promise<Account | undefined>; upsertAccount(a: Account): Promise<void>; removeAccount(id: string): Promise<void> }`
  - `createStore(filePath: string, encryptionKey?: string): Store`
  - `store: Store` (singleton desde env `ACCOUNTS_FILE` y `STORE_ENCRYPTION_KEY`)

- [ ] **Step 1: Escribir los tests (fallan)**

```ts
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
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm vitest run src/lib/store.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/lib/store.ts`**

```ts
import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';

export interface Account {
  id: string;
  email: string;
  displayName: string;
  refreshToken: string;
  addedAt: string;
}

export interface Store {
  listAccounts(): Promise<Account[]>;
  getAccount(id: string): Promise<Account | undefined>;
  upsertAccount(account: Account): Promise<void>;
  removeAccount(id: string): Promise<void>;
}

function keyFrom(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

function encrypt(plain: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  });
}

function decrypt(raw: string, secret: string): string {
  const { iv, tag, data } = JSON.parse(raw);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

export function createStore(filePath: string, encryptionKey?: string): Store {
  async function readAll(): Promise<Account[]> {
    let raw: string;
    try {
      raw = await fs.readFile(filePath, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    if (!raw.trim()) return [];
    const json = encryptionKey ? decrypt(raw, encryptionKey) : raw;
    return JSON.parse(json) as Account[];
  }

  async function writeAll(accounts: Account[]): Promise<void> {
    const json = JSON.stringify(accounts, null, 2);
    const out = encryptionKey ? encrypt(json, encryptionKey) : json;
    await fs.writeFile(filePath, out, 'utf8');
  }

  return {
    listAccounts: () => readAll(),
    async getAccount(id) {
      return (await readAll()).find((a) => a.id === id);
    },
    async upsertAccount(account) {
      const all = await readAll();
      const i = all.findIndex((a) => a.id === account.id);
      if (i >= 0) all[i] = account;
      else all.push(account);
      await writeAll(all);
    },
    async removeAccount(id) {
      const all = await readAll();
      await writeAll(all.filter((a) => a.id !== id));
    },
  };
}

export const store = createStore(
  process.env.ACCOUNTS_FILE ?? 'accounts.json',
  process.env.STORE_ENCRYPTION_KEY || undefined,
);
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: `pnpm vitest run src/lib/store.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Añadir secretos a `.gitignore`**

Añadir al final de `.gitignore`:

```
# datos locales de la app
accounts.json
.env.local
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/store.ts src/lib/store.test.ts .gitignore
git commit -m "feat: add local account store with optional encryption"
```

---

### Task 4: Helpers de OAuth (PKCE y URLs)

**Files:**
- Create: `src/lib/msauth.ts`
- Test: `src/lib/msauth.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:
  - constantes `AUTH_BASE`, `GRAPH_BASE`, `SCOPES: string[]`, `REDIRECT_URI`
  - `base64url(buf: Buffer): string`
  - `generatePkce(): { verifier: string; challenge: string }`
  - `buildAuthorizeUrl(clientId: string, state: string, challenge: string): string`

- [ ] **Step 1: Escribir los tests (fallan)**

```ts
// src/lib/msauth.test.ts
import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { base64url, generatePkce, buildAuthorizeUrl, SCOPES } from './msauth';

describe('msauth', () => {
  it('base64url no contiene +, / ni =', () => {
    const s = base64url(Buffer.from([251, 252, 253, 254, 255]));
    expect(s).not.toMatch(/[+/=]/);
  });

  it('generatePkce produce un challenge = SHA256(verifier) en base64url', () => {
    const { verifier, challenge } = generatePkce();
    const expected = base64url(crypto.createHash('sha256').update(verifier).digest());
    expect(challenge).toBe(expected);
    expect(verifier.length).toBeGreaterThanOrEqual(43);
  });

  it('buildAuthorizeUrl incluye los parámetros requeridos', () => {
    const url = new URL(buildAuthorizeUrl('client-123', 'state-xyz', 'chal-abc'));
    expect(url.origin + url.pathname).toBe('https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-123');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('code_challenge')).toBe('chal-abc');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe('state-xyz');
    expect(url.searchParams.get('scope')).toBe(SCOPES.join(' '));
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/callback');
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm vitest run src/lib/msauth.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/lib/msauth.ts`**

```ts
import crypto from 'node:crypto';

export const TENANT = 'consumers';
export const AUTH_BASE = `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0`;
export const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
export const SCOPES = ['Mail.Read', 'offline_access', 'User.Read'];
export const REDIRECT_URI =
  process.env.REDIRECT_URI ?? 'http://localhost:3000/api/auth/callback';

export function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generatePkce(): { verifier: string; challenge: string } {
  const verifier = base64url(crypto.randomBytes(32));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function buildAuthorizeUrl(clientId: string, state: string, challenge: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    response_mode: 'query',
    scope: SCOPES.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return `${AUTH_BASE}/authorize?${params.toString()}`;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: `pnpm vitest run src/lib/msauth.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/msauth.ts src/lib/msauth.test.ts
git commit -m "feat: add OAuth PKCE helpers"
```

---

### Task 5: Servicio de tokens

**Files:**
- Create: `src/lib/token.ts`
- Test: `src/lib/token.test.ts`

**Interfaces:**
- Consumes: `AUTH_BASE`, `REDIRECT_URI`, `SCOPES` de `@/lib/msauth`; `store` de `@/lib/store`.
- Produces:
  - `interface TokenResponse { access_token: string; refresh_token?: string; expires_in: number }`
  - `exchangeCodeForToken(clientId: string, code: string, verifier: string): Promise<TokenResponse>`
  - `refreshAccessToken(clientId: string, refreshToken: string): Promise<TokenResponse>`
  - `getAccessToken(accountId: string): Promise<string>` (refresca y rota el refresh token en el store si cambia)
  - `requireClientId(): string`

- [ ] **Step 1: Escribir los tests (fallan)**

```ts
// src/lib/token.test.ts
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

import { exchangeCodeForToken, refreshAccessToken, getAccessToken } from './token';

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
  accounts.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('token service', () => {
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
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm vitest run src/lib/token.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/lib/token.ts`**

```ts
import { AUTH_BASE, REDIRECT_URI, SCOPES } from './msauth';
import { store } from './store';

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

export function requireClientId(): string {
  const id = process.env.AZURE_CLIENT_ID;
  if (!id) throw new Error('AZURE_CLIENT_ID is not set');
  return id;
}

async function postToken(body: URLSearchParams, label: string): Promise<TokenResponse> {
  const res = await fetch(`${AUTH_BASE}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    throw new Error(`Token ${label} failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export function exchangeCodeForToken(clientId: string, code: string, verifier: string): Promise<TokenResponse> {
  return postToken(
    new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
      scope: SCOPES.join(' '),
    }),
    'exchange',
  );
}

export function refreshAccessToken(clientId: string, refreshToken: string): Promise<TokenResponse> {
  return postToken(
    new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: SCOPES.join(' '),
    }),
    'refresh',
  );
}

export async function getAccessToken(accountId: string): Promise<string> {
  const clientId = requireClientId();
  const account = await store.getAccount(accountId);
  if (!account) throw new Error(`Unknown account: ${accountId}`);
  const tokens = await refreshAccessToken(clientId, account.refreshToken);
  if (tokens.refresh_token && tokens.refresh_token !== account.refreshToken) {
    await store.upsertAccount({ ...account, refreshToken: tokens.refresh_token });
  }
  return tokens.access_token;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: `pnpm vitest run src/lib/token.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/token.ts src/lib/token.test.ts
git commit -m "feat: add token exchange and refresh service"
```

---

### Task 6: Servicio de Microsoft Graph

**Files:**
- Create: `src/lib/graph.ts`
- Test: `src/lib/graph.test.ts`

**Interfaces:**
- Consumes: `GRAPH_BASE` de `@/lib/msauth`; `getAccessToken` de `@/lib/token`; `extractCode` de `@/lib/otp`.
- Produces:
  - `interface MessageSummary { id: string; subject: string; from: string; receivedDateTime: string; bodyPreview: string; isRead: boolean; folder: 'inbox' | 'junk'; code: string | null }`
  - `interface MessageFull extends MessageSummary { bodyHtml: string }`
  - `listMessages(accountId: string): Promise<MessageSummary[]>` (mezcla inbox + junkemail, ordena por fecha desc, top 15)
  - `getMessage(accountId: string, id: string): Promise<MessageFull>`

- [ ] **Step 1: Escribir los tests (fallan)**

```ts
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
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm vitest run src/lib/graph.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/lib/graph.ts`**

```ts
import { GRAPH_BASE } from './msauth';
import { getAccessToken } from './token';
import { extractCode } from './otp';

export interface MessageSummary {
  id: string;
  subject: string;
  from: string;
  receivedDateTime: string;
  bodyPreview: string;
  isRead: boolean;
  folder: 'inbox' | 'junk';
  code: string | null;
}

export interface MessageFull extends MessageSummary {
  bodyHtml: string;
}

const LIST_QUERY =
  '$select=id,subject,from,receivedDateTime,bodyPreview,isRead&$top=15&$orderby=receivedDateTime desc';

async function graphGet(accessToken: string, path: string): Promise<{ value?: unknown[] } & Record<string, unknown>> {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Graph error ${res.status}: ${await res.text()}`);
  return res.json();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, ' ');
}

function toSummary(m: any, folder: 'inbox' | 'junk'): MessageSummary {
  return {
    id: m.id,
    subject: m.subject ?? '',
    from: m.from?.emailAddress?.address ?? '',
    receivedDateTime: m.receivedDateTime,
    bodyPreview: m.bodyPreview ?? '',
    isRead: !!m.isRead,
    folder,
    code: extractCode(m.subject ?? '', m.bodyPreview ?? ''),
  };
}

export async function listMessages(accountId: string): Promise<MessageSummary[]> {
  const token = await getAccessToken(accountId);
  const [inbox, junk] = await Promise.all([
    graphGet(token, `/me/mailFolders/inbox/messages?${LIST_QUERY}`),
    graphGet(token, `/me/mailFolders/junkemail/messages?${LIST_QUERY}`),
  ]);
  const all: MessageSummary[] = [
    ...((inbox.value as any[]) ?? []).map((m) => toSummary(m, 'inbox')),
    ...((junk.value as any[]) ?? []).map((m) => toSummary(m, 'junk')),
  ];
  all.sort((a, b) => b.receivedDateTime.localeCompare(a.receivedDateTime));
  return all.slice(0, 15);
}

export async function getMessage(accountId: string, id: string): Promise<MessageFull> {
  const token = await getAccessToken(accountId);
  const m: any = await graphGet(
    token,
    `/me/messages/${id}?$select=id,subject,from,receivedDateTime,bodyPreview,isRead,body`,
  );
  const isHtml = m.body?.contentType === 'html';
  const rawContent: string = m.body?.content ?? '';
  const bodyHtml = isHtml ? rawContent : `<pre>${escapeHtml(rawContent)}</pre>`;
  const textForCode = isHtml ? stripHtml(rawContent) : rawContent;
  return {
    ...toSummary(m, 'inbox'),
    code: extractCode(m.subject ?? '', textForCode),
    bodyHtml,
  };
}
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: `pnpm vitest run src/lib/graph.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/graph.ts src/lib/graph.test.ts
git commit -m "feat: add Microsoft Graph mail service"
```

---

### Task 7: Rutas de autenticación (login + callback)

**Files:**
- Create: `src/app/api/auth/login/route.ts`
- Create: `src/app/api/auth/callback/route.ts`
- Test: `src/app/api/auth/login/route.test.ts`

**Interfaces:**
- Consumes: `generatePkce`, `buildAuthorizeUrl`, `base64url`, `GRAPH_BASE` de `@/lib/msauth`; `requireClientId`, `exchangeCodeForToken` de `@/lib/token`; `store` de `@/lib/store`; `cookies` de `next/headers`.
- Produces: `GET /api/auth/login` (redirect 307 a Microsoft + cookies `pkce_verifier`, `oauth_state`); `GET /api/auth/callback` (intercambia código, guarda cuenta, redirige a `/`).

- [ ] **Step 1: Escribir el test de login (falla)**

```ts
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
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm vitest run src/app/api/auth/login/route.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/app/api/auth/login/route.ts`**

```ts
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { generatePkce, buildAuthorizeUrl, base64url } from '@/lib/msauth';
import { requireClientId } from '@/lib/token';

export async function GET() {
  const clientId = requireClientId();
  const { verifier, challenge } = generatePkce();
  const state = base64url(crypto.randomBytes(16));

  const cookieStore = await cookies();
  const opts = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 600 };
  cookieStore.set('pkce_verifier', verifier, opts);
  cookieStore.set('oauth_state', state, opts);

  return NextResponse.redirect(buildAuthorizeUrl(clientId, state, challenge));
}
```

- [ ] **Step 4: Implementar `src/app/api/auth/callback/route.ts`**

```ts
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForToken, requireClientId } from '@/lib/token';
import { GRAPH_BASE } from '@/lib/msauth';
import { store } from '@/lib/store';

export async function GET(request: NextRequest) {
  const clientId = requireClientId();
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');

  const cookieStore = await cookies();
  const verifier = cookieStore.get('pkce_verifier')?.value;
  const savedState = cookieStore.get('oauth_state')?.value;

  if (!code || !verifier || !state || state !== savedState) {
    return NextResponse.redirect(new URL('/?error=auth', request.url));
  }

  const tokens = await exchangeCodeForToken(clientId, code, verifier);

  const meRes = await fetch(`${GRAPH_BASE}/me?$select=id,displayName,mail,userPrincipalName`, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const me = await meRes.json();

  await store.upsertAccount({
    id: me.id,
    email: me.mail ?? me.userPrincipalName ?? '',
    displayName: me.displayName ?? me.mail ?? 'Cuenta',
    refreshToken: tokens.refresh_token ?? '',
    addedAt: new Date().toISOString(),
  });

  const res = NextResponse.redirect(new URL('/', request.url));
  res.cookies.delete('pkce_verifier');
  res.cookies.delete('oauth_state');
  return res;
}
```

- [ ] **Step 5: Ejecutar y verificar que pasa el test de login**

Run: `pnpm vitest run src/app/api/auth/login/route.test.ts`
Expected: PASS, 1 test.

- [ ] **Step 6: Commit**

```bash
git add src/app/api/auth/login src/app/api/auth/callback
git commit -m "feat: add OAuth login and callback routes"
```

---

### Task 8: Rutas de datos (cuentas y mensajes)

**Files:**
- Create: `src/app/api/accounts/route.ts`
- Create: `src/app/api/accounts/[id]/route.ts`
- Create: `src/app/api/messages/route.ts`
- Create: `src/app/api/messages/[id]/route.ts`
- Test: `src/app/api/messages/route.test.ts`

**Interfaces:**
- Consumes: `store` de `@/lib/store`; `listMessages`, `getMessage` de `@/lib/graph`.
- Produces:
  - `GET /api/accounts` → `{ id, email, displayName }[]` (sin tokens)
  - `DELETE /api/accounts/[id]` → `{ ok: true }`
  - `GET /api/messages?account=<id>` → `MessageSummary[]`
  - `GET /api/messages/[id]?account=<id>` → `MessageFull`

- [ ] **Step 1: Escribir el test de la ruta de mensajes (falla)**

```ts
// src/app/api/messages/route.test.ts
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
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm vitest run src/app/api/messages/route.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/app/api/accounts/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function GET() {
  const accounts = await store.listAccounts();
  return NextResponse.json(
    accounts.map(({ id, email, displayName }) => ({ id, email, displayName })),
  );
}
```

- [ ] **Step 4: Implementar `src/app/api/accounts/[id]/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await store.removeAccount(id);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 5: Implementar `src/app/api/messages/route.ts`**

```ts
import { NextRequest, NextResponse } from 'next/server';
import { listMessages } from '@/lib/graph';

export async function GET(request: NextRequest) {
  const accountId = request.nextUrl.searchParams.get('account');
  if (!accountId) {
    return NextResponse.json({ error: 'account required' }, { status: 400 });
  }
  try {
    return NextResponse.json(await listMessages(accountId));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
```

- [ ] **Step 6: Implementar `src/app/api/messages/[id]/route.ts`**

```ts
import { NextRequest, NextResponse } from 'next/server';
import { getMessage } from '@/lib/graph';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const accountId = request.nextUrl.searchParams.get('account');
  if (!accountId) {
    return NextResponse.json({ error: 'account required' }, { status: 400 });
  }
  try {
    return NextResponse.json(await getMessage(accountId, id));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
```

- [ ] **Step 7: Ejecutar y verificar que pasa**

Run: `pnpm vitest run src/app/api/messages/route.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 8: Commit**

```bash
git add src/app/api/accounts src/app/api/messages
git commit -m "feat: add accounts and messages API routes"
```

---

### Task 9: Interfaz de usuario

**Files:**
- Create: `src/components/CodeBanner.tsx`
- Create: `src/components/CopyButton.tsx`
- Create: `src/app/page.tsx` (reemplaza el scaffold)
- Test: `src/components/CodeBanner.test.tsx`

**Interfaces:**
- Consumes: tipos `MessageSummary`, `MessageFull` de `@/lib/graph`; rutas `/api/accounts`, `/api/messages`, `/api/messages/[id]`, `/api/auth/login`, `/api/accounts/[id]`.
- Produces: página principal cliente con selector de cuenta, botón "Agregar cuenta", botón "Refrescar", lista de correos con badge de código y panel de detalle con banner de código.

- [ ] **Step 1: Escribir el test de CodeBanner (falla)**

```tsx
// src/components/CodeBanner.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodeBanner } from './CodeBanner';

afterEach(() => vi.restoreAllMocks());

describe('CodeBanner', () => {
  it('no renderiza nada si no hay código', () => {
    const { container } = render(<CodeBanner code={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra el código y lo copia al portapapeles', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<CodeBanner code="445566" />);
    expect(screen.getByText('445566')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /copiar/i }));
    expect(writeText).toHaveBeenCalledWith('445566');
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm vitest run src/components/CodeBanner.test.tsx`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implementar `src/components/CopyButton.tsx`**

```tsx
'use client';
import { useState } from 'react';

export function CopyButton({ value, label = 'Copiar' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function onCopy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button
      type="button"
      onClick={onCopy}
      className="rounded bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700"
    >
      {copied ? 'Copiado' : label}
    </button>
  );
}
```

- [ ] **Step 4: Implementar `src/components/CodeBanner.tsx`**

```tsx
'use client';
import { CopyButton } from './CopyButton';

export function CodeBanner({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
      <div>
        <p className="text-xs uppercase tracking-wide text-emerald-700">Código detectado</p>
        <p className="font-mono text-3xl font-bold tracking-widest text-emerald-900">{code}</p>
      </div>
      <CopyButton value={code} />
    </div>
  );
}
```

- [ ] **Step 5: Ejecutar y verificar que pasa CodeBanner**

Run: `pnpm vitest run src/components/CodeBanner.test.tsx`
Expected: PASS, 2 tests.

- [ ] **Step 6: Implementar `src/app/page.tsx`**

```tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import type { MessageSummary, MessageFull } from '@/lib/graph';
import { CodeBanner } from '@/components/CodeBanner';
import { CopyButton } from '@/components/CopyButton';

interface AccountLite {
  id: string;
  email: string;
  displayName: string;
}

export default function Home() {
  const [accounts, setAccounts] = useState<AccountLite[]>([]);
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [detail, setDetail] = useState<MessageFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/accounts')
      .then((r) => r.json())
      .then((data: AccountLite[]) => {
        setAccounts(data);
        if (data.length > 0) setSelected(data[0].id);
      })
      .catch(() => setError('No se pudieron cargar las cuentas'));
  }, []);

  const loadMessages = useCallback(async (accountId: string) => {
    if (!accountId) return;
    setLoading(true);
    setError('');
    setDetail(null);
    try {
      const res = await fetch(`/api/messages?account=${encodeURIComponent(accountId)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? 'Error');
      setMessages(await res.json());
    } catch (e) {
      setError((e as Error).message);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) loadMessages(selected);
  }, [selected, loadMessages]);

  async function openMessage(id: string) {
    setError('');
    try {
      const res = await fetch(`/api/messages/${id}?account=${encodeURIComponent(selected)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? 'Error');
      setDetail(await res.json());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-bold">Correos Microsoft</h1>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded border px-3 py-2"
        >
          {accounts.length === 0 && <option value="">Sin cuentas</option>}
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.displayName} ({a.email})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => loadMessages(selected)}
          className="rounded border px-3 py-2 hover:bg-gray-50"
        >
          Refrescar
        </button>
        <a
          href="/api/auth/login"
          className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700"
        >
          + Agregar cuenta
        </a>
      </header>

      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {loading && <p className="text-gray-500">Cargando...</p>}

      {detail ? (
        <article className="space-y-4">
          <button type="button" onClick={() => setDetail(null)} className="text-sm text-blue-600">
            ← Volver
          </button>
          <CodeBanner code={detail.code} />
          <div>
            <h2 className="text-lg font-semibold">{detail.subject}</h2>
            <p className="text-sm text-gray-500">{detail.from}</p>
          </div>
          <iframe
            title="contenido"
            sandbox=""
            srcDoc={detail.bodyHtml}
            className="h-[60vh] w-full rounded border"
          />
        </article>
      ) : (
        <ul className="divide-y rounded border">
          {messages.map((m) => (
            <li key={m.id} className="flex items-center gap-3 p-3 hover:bg-gray-50">
              <button type="button" onClick={() => openMessage(m.id)} className="flex-1 text-left">
                <p className="font-medium">{m.subject || '(sin asunto)'}</p>
                <p className="text-sm text-gray-500">
                  {m.from} · {new Date(m.receivedDateTime).toLocaleString()}
                  {m.folder === 'junk' && ' · No deseado'}
                </p>
              </button>
              {m.code && (
                <span className="flex items-center gap-2">
                  <code className="rounded bg-emerald-100 px-2 py-1 font-mono text-emerald-800">
                    {m.code}
                  </code>
                  <CopyButton value={m.code} label="Copiar" />
                </span>
              )}
            </li>
          ))}
          {!loading && messages.length === 0 && selected && (
            <li className="p-4 text-gray-500">No hay correos recientes.</li>
          )}
        </ul>
      )}
    </main>
  );
}
```

- [ ] **Step 7: Ejecutar toda la suite**

Run: `pnpm test`
Expected: PASS, todos los tests.

- [ ] **Step 8: Verificar el build de tipos**

Run: `pnpm build`
Expected: build exitoso sin errores de TypeScript.

- [ ] **Step 9: Commit**

```bash
git add src/components src/app/page.tsx
git commit -m "feat: add account selector UI with code banner"
```

---

### Task 10: Setup de Azure y verificación end-to-end

**Files:**
- Create: `.env.local.example`
- Modify: `README.md` (instrucciones de uso)

**Interfaces:**
- Consumes: toda la app.
- Produces: documentación de registro en Azure y `.env.local` para correr de verdad.

- [ ] **Step 1: Crear `.env.local.example`**

```
# ID de la app registrada en Azure (Application (client) ID)
AZURE_CLIENT_ID=

# Opcional: ruta del archivo de cuentas (por defecto accounts.json)
# ACCOUNTS_FILE=accounts.json

# Opcional: si se define, cifra accounts.json con esta clave
# STORE_ENCRYPTION_KEY=
```

- [ ] **Step 2: Documentar el setup en `README.md`**

Reemplazar el contenido por:

```markdown
# Correos Microsoft

App local para leer correos de varias cuentas personales de Microsoft, con foco en códigos de verificación (OTP).

## Registro en Azure (una sola vez)

1. Entra a https://portal.azure.com → **Microsoft Entra ID** → **App registrations** → **New registration**.
2. Nombre: el que quieras. **Supported account types:** "Personal Microsoft accounts only" (o la opción que incluye cuentas personales).
3. **Redirect URI:** tipo *Web*, valor `http://localhost:3000/api/auth/callback`.
4. Tras crear, copia el **Application (client) ID**.
5. En **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated** → agrega `Mail.Read`, `offline_access`, `User.Read`.
6. En **Authentication**, asegúrate de permitir el flujo de código (PKCE; no se necesita client secret).

## Configuración local

1. Copia `.env.local.example` a `.env.local` y pon tu `AZURE_CLIENT_ID`.
2. Instala dependencias: `pnpm install`.

## Uso

1. `pnpm dev` y abre http://localhost:3000.
2. Clic en **+ Agregar cuenta**, inicia sesión con una cuenta Microsoft y concede permisos.
3. La cuenta queda guardada; repite para cada cuenta.
4. Selecciona una cuenta en el combo para ver sus últimos correos (bandeja + no deseado). Los códigos detectados aparecen como badge; **Refrescar** vuelve a consultar.

## Tests

`pnpm test`
```

- [ ] **Step 3: Verificación manual end-to-end**

1. Run: `pnpm dev`
2. Abrir http://localhost:3000 → debe cargar sin cuentas.
3. Clic "+ Agregar cuenta" → completar login Microsoft → volver a la app con la cuenta en el combo.
4. Verificar que aparecen correos recientes y que un correo con código muestra el badge.
5. Abrir un correo con OTP → banner con el código y botón Copiar funcionan.
6. Confirmar que `accounts.json` existe y está en `.gitignore` (no aparece en `git status`).

Expected: flujo completo funciona; no se filtran secretos al control de versiones.

- [ ] **Step 4: Commit**

```bash
git add .env.local.example README.md
git commit -m "docs: add Azure setup and usage instructions"
```

---

## Notas de implementación

- Si `pnpm build` falla por `any` en strict mode de ESLint, los `any` usados en `graph.ts` y rutas están acotados a respuestas de Graph; si el lint del proyecto los rechaza, reemplazar por interfaces mínimas o `// eslint-disable-next-line` localizado. No cambiar la lógica.
- El primer login de cada cuenta requiere interacción del usuario en el navegador (no automatizable en tests).
- `accounts.json` se crea en la raíz del proyecto al agregar la primera cuenta.
