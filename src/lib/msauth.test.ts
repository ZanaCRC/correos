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
    expect(url.searchParams.get('prompt')).toBe('select_account');
  });
});
