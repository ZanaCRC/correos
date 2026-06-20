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

export default function Home() {
  const [accounts, setAccounts] = useState<AccountLite[]>([]);
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [detail, setDetail] = useState<MessageFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/accounts')
      .then((r) => r.json())
      .then((data: AccountLite[]) => {
        setAccounts(data);
        if (data.length > 0) setSelected(data[0].id);
      })
      .catch(() => setError('No se pudieron cargar las cuentas'));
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
      setError((e as Error).message);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) loadMessages(selected);
  }, [selected, loadMessages]);

  async function openMessage(id: string) {
    setError('');
    try {
      const res = await fetch(`/api/messages/${id}?account=${encodeURIComponent(selected)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? 'Error');
      setDetail(await res.json());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-bold">Correos Microsoft</h1>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded border px-3 py-2"
        >
          {accounts.length === 0 && <option value="">Sin cuentas</option>}
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.displayName} ({a.email})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => loadMessages(selected)}
          className="rounded border px-3 py-2 hover:bg-gray-50"
        >
          Refrescar
        </button>
        <a
          href="/api/auth/login"
          className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700"
        >
          + Agregar cuenta
        </a>
      </header>

      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {loading && <p className="text-gray-500">Cargando...</p>}

      {detail ? (
        <article className="space-y-4">
          <button type="button" onClick={() => setDetail(null)} className="text-sm text-blue-600">
            ← Volver
          </button>
          <CodeBanner code={detail.code} />
          <div>
            <h2 className="text-lg font-semibold">{detail.subject}</h2>
            <p className="text-sm text-gray-500">{detail.from}</p>
          </div>
          <iframe
            title="contenido"
            sandbox=""
            srcDoc={detail.bodyHtml}
            className="h-[60vh] w-full rounded border"
          />
        </article>
      ) : (
        <ul className="divide-y rounded border">
          {messages.map((m) => (
            <li key={m.id} className="flex items-center gap-3 p-3 hover:bg-gray-50">
              <button type="button" onClick={() => openMessage(m.id)} className="flex-1 text-left">
                <p className="font-medium">{m.subject || '(sin asunto)'}</p>
                <p className="text-sm text-gray-500">
                  {m.from} · {new Date(m.receivedDateTime).toLocaleString()}
                  {m.folder === 'junk' && ' · No deseado'}
                </p>
              </button>
              {m.code && (
                <span className="flex items-center gap-2">
                  <code className="rounded bg-emerald-100 px-2 py-1 font-mono text-emerald-800">
                    {m.code}
                  </code>
                  <CopyButton value={m.code} label="Copiar" />
                </span>
              )}
            </li>
          ))}
          {!loading && messages.length === 0 && selected && (
            <li className="p-4 text-gray-500">No hay correos recientes.</li>
          )}
        </ul>
      )}
    </main>
  );
}
