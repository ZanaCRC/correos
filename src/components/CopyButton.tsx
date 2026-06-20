'use client';
import { useState } from 'react';

export function CopyButton({
  value,
  label = 'Copiar',
  variant = 'solid',
}: {
  value: string;
  label?: string;
  variant?: 'solid' | 'ghost';
}) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const base =
    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors';
  const styles =
    variant === 'solid'
      ? 'bg-accent text-[#1a1206] hover:bg-[#ffc658]'
      : 'border border-line text-text hover:bg-surface-2';

  return (
    <button type="button" onClick={onCopy} className={`${base} ${styles}`} aria-live="polite">
      <CopyGlyph done={copied} />
      {copied ? 'Copiado' : label}
    </button>
  );
}

function CopyGlyph({ done }: { done: boolean }) {
  if (done) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
