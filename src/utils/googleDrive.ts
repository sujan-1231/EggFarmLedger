import { db } from '@/db/database';
import { getValidAccessToken, connectGoogle } from './googleAuth';
import type { BackupData } from './backup';

const FILE_NAME = 'egg-farm-backup.json';

async function authedFetch(url: string, token: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Google Drive request failed (${res.status})`);
  return res;
}

async function findBackupFile(token: string): Promise<{ id: string } | null> {
  const space = 'appDataFolder';
  const q = encodeURIComponent(`name = '${FILE_NAME}'`);
  const res = await authedFetch(
    `https://www.googleapis.com/drive/v3/files?spaces=${space}&q=${q}&fields=files(id,name)`,
    token
  );
  const json = await res.json();
  return json.files?.[0] ?? null;
}

async function ensureToken(): Promise<string> {
  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Your Google session has expired. Please reconnect your Google account and try again.');
  }
  return token;
}

export async function backupToDrive(): Promise<void> {
  const token = await ensureToken();

  const data: BackupData = {
    app: 'EggFarmLedger',
    version: 1,
    exportedAt: new Date().toISOString(),
    users: await db.users.toArray(),
    customers: await db.customers.toArray(),
    transactions: await db.transactions.toArray(),
  };

  const metadata = {
    name: FILE_NAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([JSON.stringify(data)], { type: 'application/json' }));

  const existing = await findBackupFile(token);
  if (existing) {
    // Google Drive multipart PATCH for content update
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Could not update backup on Google Drive (${res.status})`);
  } else {
    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Could not upload backup to Google Drive (${res.status})`);
  }
}

export async function restoreFromDrive(): Promise<{ customers: number; transactions: number }> {
  const token = await ensureToken();
  const file = await findBackupFile(token);
  if (!file) throw new Error('No backup found on Google Drive yet. Upload one first.');

  const res = await authedFetch(
    `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
    token
  );
  const data = await res.json();

  if (data.app !== 'EggFarmLedger') {
    throw new Error('This file is not an Egg Farm Ledger backup');
  }

  await db.transaction('rw', db.users, db.customers, db.transactions, async () => {
    for (const u of data.users ?? []) {
      const existing = await db.users.get(u.id);
      if (!existing) await db.users.put(u);
    }
    for (const c of data.customers ?? []) {
      const existing = await db.customers.get(c.id);
      if (!existing) await db.customers.put(c);
    }
    for (const t of data.transactions ?? []) {
      const existing = await db.transactions.get(t.id);
      if (!existing) await db.transactions.put(t);
    }
  });

  return {
    customers: data.customers?.length ?? 0,
    transactions: data.transactions?.length ?? 0,
  };
}
