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
