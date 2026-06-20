import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function GET() {
  const accounts = await store.listAccounts();
  return NextResponse.json(
    accounts.map(({ id, email, displayName }) => ({ id, email, displayName })),
  );
}
