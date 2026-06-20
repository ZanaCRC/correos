import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await store.removeAccount(id);
  return NextResponse.json({ ok: true });
}
