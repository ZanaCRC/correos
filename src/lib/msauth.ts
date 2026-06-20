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
    // Fuerza el selector de cuenta: sin esto, Microsoft reusa la sesion activa (SSO)
    // y no deja agregar una cuenta distinta.
    prompt: 'select_account',
  });
  return `${AUTH_BASE}/authorize?${params.toString()}`;
}
