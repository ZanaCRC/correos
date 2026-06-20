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
