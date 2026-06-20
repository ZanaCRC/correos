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

// Las apps registradas como plataforma "Web" en Azure son clientes confidenciales
// y Microsoft exige client_secret al canjear el código (AADSTS70002). Si la app se
// registra como cliente público, AZURE_CLIENT_SECRET queda sin definir y se usa solo PKCE.
function applyClientSecret(body: URLSearchParams): URLSearchParams {
  const secret = process.env.AZURE_CLIENT_SECRET;
  if (secret) body.set('client_secret', secret);
  return body;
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
    applyClientSecret(new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
      scope: SCOPES.join(' '),
    })),
    'exchange',
  );
}

export function refreshAccessToken(clientId: string, refreshToken: string): Promise<TokenResponse> {
  return postToken(
    applyClientSecret(new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: SCOPES.join(' '),
    })),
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
