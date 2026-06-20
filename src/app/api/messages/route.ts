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
