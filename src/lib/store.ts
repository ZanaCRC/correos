import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';

export interface Account {
  id: string;
  email: string;
  displayName: string;
  refreshToken: string;
  addedAt: string;
}

export interface Store {
  listAccounts(): Promise<Account[]>;
  getAccount(id: string): Promise<Account | undefined>;
  upsertAccount(account: Account): Promise<void>;
  removeAccount(id: string): Promise<void>;
}

function keyFrom(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

function encrypt(plain: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  });
}

function decrypt(raw: string, secret: string): string {
  const { iv, tag, data } = JSON.parse(raw);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

export function createStore(filePath: string, encryptionKey?: string): Store {
  async function readAll(): Promise<Account[]> {
    let raw: string;
    try {
      raw = await fs.readFile(filePath, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    if (!raw.trim()) return [];
    const json = encryptionKey ? decrypt(raw, encryptionKey) : raw;
    return JSON.parse(json) as Account[];
  }

  async function writeAll(accounts: Account[]): Promise<void> {
    const json = JSON.stringify(accounts, null, 2);
    const out = encryptionKey ? encrypt(json, encryptionKey) : json;
    await fs.writeFile(filePath, out, 'utf8');
  }

  return {
    listAccounts: () => readAll(),
    async getAccount(id) {
      return (await readAll()).find((a) => a.id === id);
    },
    async upsertAccount(account) {
      const all = await readAll();
      const i = all.findIndex((a) => a.id === account.id);
      if (i >= 0) all[i] = account;
      else all.push(account);
      await writeAll(all);
    },
    async removeAccount(id) {
      const all = await readAll();
      await writeAll(all.filter((a) => a.id !== id));
    },
  };
}

export const store = createStore(
  process.env.ACCOUNTS_FILE ?? 'accounts.json',
  process.env.STORE_ENCRYPTION_KEY || undefined,
);
