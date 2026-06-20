import { GRAPH_BASE } from './msauth';
import { getAccessToken } from './token';
import { extractCode } from './otp';

export interface MessageSummary {
  id: string;
  subject: string;
  from: string;
  receivedDateTime: string;
  bodyPreview: string;
  isRead: boolean;
  folder: 'inbox' | 'junk';
  code: string | null;
}

export interface MessageFull extends MessageSummary {
  bodyHtml: string;
}

const LIST_QUERY =
  '$select=id,subject,from,receivedDateTime,bodyPreview,isRead&$top=15&$orderby=receivedDateTime desc';

async function graphGet(accessToken: string, path: string): Promise<{ value?: unknown[] } & Record<string, unknown>> {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Graph error ${res.status}: ${await res.text()}`);
  return res.json();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, ' ');
}

function toSummary(m: any, folder: 'inbox' | 'junk'): MessageSummary {
  return {
    id: m.id,
    subject: m.subject ?? '',
    from: m.from?.emailAddress?.address ?? '',
    receivedDateTime: m.receivedDateTime,
    bodyPreview: m.bodyPreview ?? '',
    isRead: !!m.isRead,
    folder,
    code: extractCode(m.subject ?? '', m.bodyPreview ?? ''),
  };
}

export async function listMessages(accountId: string): Promise<MessageSummary[]> {
  const token = await getAccessToken(accountId);
  const [inbox, junk] = await Promise.all([
    graphGet(token, `/me/mailFolders/inbox/messages?${LIST_QUERY}`),
    graphGet(token, `/me/mailFolders/junkemail/messages?${LIST_QUERY}`),
  ]);
  const all: MessageSummary[] = [
    ...((inbox.value as any[]) ?? []).map((m) => toSummary(m, 'inbox')),
    ...((junk.value as any[]) ?? []).map((m) => toSummary(m, 'junk')),
  ];
  all.sort((a, b) => b.receivedDateTime.localeCompare(a.receivedDateTime));
  return all.slice(0, 15);
}

export async function getMessage(accountId: string, id: string): Promise<MessageFull> {
  const token = await getAccessToken(accountId);
  const m: any = await graphGet(
    token,
    `/me/messages/${id}?$select=id,subject,from,receivedDateTime,bodyPreview,isRead,body`,
  );
  const isHtml = m.body?.contentType === 'html';
  const rawContent: string = m.body?.content ?? '';
  const bodyHtml = isHtml ? rawContent : `<pre>${escapeHtml(rawContent)}</pre>`;
  const textForCode = isHtml ? stripHtml(rawContent) : rawContent;
  return {
    ...toSummary(m, 'inbox'),
    code: extractCode(m.subject ?? '', textForCode),
    bodyHtml,
  };
}
