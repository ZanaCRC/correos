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

  try {
    const tokens = await exchangeCodeForToken(clientId, code, verifier);

    const meRes = await fetch(`${GRAPH_BASE}/me?$select=id,displayName,mail,userPrincipalName`, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!meRes.ok) throw new Error('profile fetch failed: ' + meRes.status);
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
  } catch {
    return NextResponse.redirect(new URL('/?error=auth', request.url));
  }
}
