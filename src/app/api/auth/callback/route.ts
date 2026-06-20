import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForToken, requireClientId } from '@/lib/token';
import { GRAPH_BASE } from '@/lib/msauth';
import { store } from '@/lib/store';

// Redirige a la home con un codigo de error legible por la UI. El detalle real
// se registra en el servidor; no se expone en la URL para no filtrarlo al historial.
function fail(request: NextRequest, code: string, detail: unknown) {
  console.error(`[auth] ${code}:`, detail);
  return NextResponse.redirect(new URL(`/?error=${code}`, request.url));
}

export async function GET(request: NextRequest) {
  const clientId = requireClientId();
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');

  const cookieStore = await cookies();
  const verifier = cookieStore.get('pkce_verifier')?.value;
  const savedState = cookieStore.get('oauth_state')?.value;

  const oauthError = request.nextUrl.searchParams.get('error');
  if (oauthError) {
    return fail(request, 'ms', `${oauthError}: ${request.nextUrl.searchParams.get('error_description')}`);
  }
  if (!code || !verifier || !state || state !== savedState) {
    return fail(request, 'validation', {
      hasCode: !!code, hasVerifier: !!verifier, hasState: !!state, stateMatch: state === savedState,
    });
  }

  try {
    const tokens = await exchangeCodeForToken(clientId, code, verifier);

    const meRes = await fetch(`${GRAPH_BASE}/me?$select=id,displayName,mail,userPrincipalName`, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!meRes.ok) throw new Error(`profile fetch failed: ${meRes.status} ${await meRes.text()}`);
    const me = await meRes.json();

    if (!me.id || !tokens.refresh_token) {
      throw new Error(`missing id or refresh token (id=${me.id}, hasRefresh=${!!tokens.refresh_token})`);
    }

    await store.upsertAccount({
      id: me.id,
      email: me.mail ?? me.userPrincipalName ?? '',
      displayName: me.displayName ?? me.mail ?? 'Cuenta',
      refreshToken: tokens.refresh_token,
      addedAt: new Date().toISOString(),
    });

    const res = NextResponse.redirect(new URL('/', request.url));
    res.cookies.delete('pkce_verifier');
    res.cookies.delete('oauth_state');
    return res;
  } catch (e) {
    return fail(request, 'exchange', e instanceof Error ? e.message : String(e));
  }
}
