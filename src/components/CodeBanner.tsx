'use client';
import { CopyButton } from './CopyButton';

export function CodeBanner({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
      <div>
        <p className="text-xs uppercase tracking-wide text-emerald-700">Código detectado</p>
        <p className="font-mono text-3xl font-bold tracking-widest text-emerald-900">{code}</p>
      </div>
      <CopyButton value={code} />
    </div>
  );
}
