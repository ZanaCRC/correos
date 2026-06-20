'use client';
import { useCallback, useEffect, useState } from 'react';
import type { MessageSummary, MessageFull } from '@/lib/graph';
import { CodeBanner } from '@/components/CodeBanner';
import { CopyButton } from '@/components/CopyButton';

interface AccountLite {
  id: string;
  email: string;
  displayName: string;
}

const AUTH_ERRORS: Record<string, string> = {
  exchange: 'No se pudo agregar la cuenta: Microsoft rechazó el inicio de sesión.',
  validation: 'La sesión de inicio caducó. Intenta agregar la cuenta de nuevo.',
  ms: 'Microsoft canceló el permiso. Vuelve a intentarlo y acepta los permisos.',
  auth: 'No se pudo agregar la cuenta. Intenta de nuevo.',
};

export default function Home() {
  const [accounts, setAccounts] = useState<AccountLite[]>([]);
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [detail, setDetail] = useState<MessageFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('error');
    if (code) {
      const reason = params.get('reason');
      setAuthError((AUTH_ERRORS[code] ?? 'No se pudo agregar la cuenta.') + (reason ? ` (${reason})` : ''));
      window.history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    fetch('/api/accounts')
      .then((r) => r.json())
      .then((data: AccountLite[]) => {
        setAccounts(data);
        if (data.length > 0) setSelected(data[0].id);
      })
      .catch(() => setError('No se pudieron cargar las cuentas.'));
  }, []);

  const loadMessages = useCallback(async (accountId: string) => {
    if (!accountId) return;
    setLoading(true);
    setError('');
    setDetail(null);
    try {
      const res = await fetch(`/api/messages?account=${encodeURIComponent(accountId)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? 'Error');
      setMessages(await res.json());
    } catch (e) {
      setError('No se pudieron cargar los correos. ' + (e as Error).message);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) loadMessages(selected);
  }, [selected, loadMessages]);

  const openMessage = useCallback(
    async (id: string) => {
      setError('');
      try {
        const res = await fetch(`/api/messages/${id}?account=${encodeURIComponent(selected)}`);
        if (!res.ok) throw new Error((await res.json()).error ?? 'Error');
        setDetail(await res.json());
      } catch (e) {
        setError('No se pudo abrir el correo. ' + (e as Error).message);
      }
    },
    [selected],
  );

  const withCode = messages.filter((m) => m.code).length;

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 sm:px-6">
      <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-ground/85 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="mr-auto flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface-2 ring-1 ring-line">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Correos</p>
            <p className="text-[0.7rem] text-muted">códigos de verificación</p>
          </div>
        </div>

        {accounts.length > 0 && (
          <div className="relative">
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              aria-label="Cuenta"
              className="max-w-[15rem] appearance-none truncate rounded-lg border border-line bg-surface py-2 pl-3 pr-9 text-sm text-text hover:border-accent-2/60 focus:border-accent-2"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName} · {a.email}
                </option>
              ))}
            </select>
            <Chevron />
          </div>
        )}

        {accounts.length > 0 && (
          <button
            type="button"
            onClick={() => loadMessages(selected)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <RefreshGlyph spinning={loading} />
            Refrescar
          </button>
        )}

        <a
          href="/api/auth/login"
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent-2 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5a78f0]"
        >
          <span className="text-base leading-none">+</span>
          Agregar cuenta
        </a>
      </header>

      <main className="flex-1 py-5">
        {authError && (
          <Banner tone="danger" onClose={() => setAuthError('')}>
            {authError}
          </Banner>
        )}
        {error && <Banner tone="danger" onClose={() => setError('')}>{error}</Banner>}

        {accounts.length === 0 ? (
          <EmptyAccounts />
        ) : detail ? (
          <article className="space-y-4">
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-text"
            >
              <span aria-hidden="true">←</span> Volver
            </button>
            <CodeBanner code={detail.code} />
            <div>
              <h1 className="text-lg font-semibold">{detail.subject || '(sin asunto)'}</h1>
              <p className="mt-0.5 font-mono text-sm text-muted">
                {detail.from} · {formatWhen(detail.receivedDateTime)}
              </p>
            </div>
            <iframe
              title="Contenido del correo"
              sandbox=""
              srcDoc={detail.bodyHtml}
              className="h-[62vh] w-full rounded-xl border border-line bg-white"
            />
          </article>
        ) : (
          <>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-sm font-medium text-muted">Recientes</h2>
              {!loading && messages.length > 0 && (
                <span className="font-mono text-xs text-muted">
                  {messages.length} mensajes{withCode > 0 ? ` · ${withCode} con código` : ''}
                </span>
              )}
            </div>

            {loading ? (
              <SkeletonList />
            ) : messages.length === 0 ? (
              <EmptyMessages />
            ) : (
              <ul className="space-y-2">
                {messages.map((m) => (
                  <li key={m.id}>
                    <div className="group flex items-stretch gap-3 rounded-xl border border-line bg-surface transition-colors hover:border-line/0 hover:bg-surface-2">
                      <button
                        type="button"
                        onClick={() => openMessage(m.id)}
                        className="flex-1 rounded-xl px-4 py-3 text-left"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate font-medium">{m.subject || '(sin asunto)'}</p>
                          <span className="shrink-0 font-mono text-xs text-muted">
                            {formatWhen(m.receivedDateTime)}
                          </span>
                        </div>
                        <p className="mt-0.5 flex items-center gap-2 truncate font-mono text-xs text-muted">
                          {m.from || 'remitente desconocido'}
                          {m.folder === 'junk' && (
                            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.65rem] text-muted ring-1 ring-line">
                              no deseado
                            </span>
                          )}
                        </p>
                      </button>

                      {m.code && (
                        <div className="flex items-center gap-2 border-l border-line py-3 pl-3 pr-3">
                          <code className="code-glow font-mono text-lg font-bold tracking-[0.15em] text-accent">
                            {m.code}
                          </code>
                          <CopyButton value={m.code} variant="ghost" />
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Banner({
  tone,
  onClose,
  children,
}: {
  tone: 'danger';
  onClose: () => void;
  children: React.ReactNode;
}) {
  void tone;
  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
      <p className="flex-1">{children}</p>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="text-danger/70 hover:text-danger">
        ✕
      </button>
    </div>
  );
}

function EmptyAccounts() {
  return (
    <div className="mt-10 rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-surface-2 ring-1 ring-line">
        <span className="h-3 w-3 rounded-full bg-accent" />
      </div>
      <h2 className="text-base font-semibold">Aún no hay cuentas</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        Agrega tu primera cuenta de Microsoft para ver sus correos y capturar los códigos de
        verificación.
      </p>
      <a
        href="/api/auth/login"
        className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-accent-2 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5a78f0]"
      >
        <span className="text-base leading-none">+</span>
        Agregar cuenta
      </a>
    </div>
  );
}

function EmptyMessages() {
  return (
    <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center text-sm text-muted">
      No hay correos recientes en esta cuenta.
    </div>
  );
}

function SkeletonList() {
  return (
    <ul className="space-y-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <li
          key={i}
          className="h-[68px] animate-pulse rounded-xl border border-line bg-surface"
          style={{ opacity: 1 - i * 0.12 }}
        />
      ))}
    </ul>
  );
}

function Chevron() {
  return (
    <svg
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RefreshGlyph({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={spinning ? 'animate-spin' : ''}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: '2-digit', month: 'short' }) +
        ' ' +
        d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
