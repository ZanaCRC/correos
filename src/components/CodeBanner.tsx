'use client';
import { CopyButton } from './CopyButton';

export function CodeBanner({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-surface">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-accent" />
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 pl-6">
        <div>
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.2em] text-accent">
            Código detectado
          </p>
          <p className="code-glow mt-1 font-mono text-4xl font-bold tracking-[0.2em] text-accent">
            {code}
          </p>
        </div>
        <CopyButton value={code} />
      </div>
    </div>
  );
}
