import { db } from '@/db/database';
import { getValidAccessToken, connectGoogle } from './googleAuth';
import { formatCurrency, formatDate } from './format';

async function ensureToken(): Promise<string> {
  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Your Google session has expired. Please reconnect your Google account and try again.');
  }
  return token;
}

export async function emailBackupToGmail(): Promise<void> {
  const token = await ensureToken();

  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!userInfoRes.ok) throw new Error('Could not fetch your Google profile');
  const userInfo = await userInfoRes.json();

  const customers = await db.customers.where('userId').equals(userInfo.sub).toArray();
  const txns = await db.transactions.where('userId').equals(userInfo.sub).toArray();

  const pendingMap = new Map<string, { name: string; trays: number; amount: number }>();
  for (const t of txns) {
    const entry = pendingMap.get(t.customerId) ?? { name: t.customerName, trays: 0, amount: 0 };
    entry.trays += t.netPendingTrays;
    entry.amount += t.netAmountPending;
    pendingMap.set(t.customerId, entry);
  }

  const totalTrays = Array.from(pendingMap.values()).reduce((s, p) => s + p.trays, 0);
  const totalAmount = Array.from(pendingMap.values()).reduce((s, p) => s + p.amount, 0);

  let pendingHtml = '';
  for (const p of pendingMap.values()) {
    pendingHtml += `<tr><td style="padding:6px 12px;border-bottom:1px solid #eee">${p.name}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">${p.trays}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">${formatCurrency(p.amount)}</td></tr>`;
  }

  const attachmentData: { customers: unknown[]; transactions: unknown[] } = {
    customers: await db.customers.toArray(),
    transactions: await db.transactions.toArray(),
  };

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px">
      <h2 style="color:#166534">Egg Farm Ledger — Pending Balances</h2>
      <p><strong>Total Trays to Come Back:</strong> ${totalTrays.toLocaleString('en-IN')}</p>
      <p><strong>Total Money to Collect:</strong> ${formatCurrency(totalAmount)}</p>
      ${pendingMap.size > 0 ? `
        <table style="border-collapse:collapse;width:100%;margin-top:16px">
          <thead><tr style="background:#f0fdf4"><th style="padding:8px 12px;text-align:left">Customer</th><th style="padding:8px 12px;text-align:right">Trays Pending</th><th style="padding:8px 12px;text-align:right">Amount Pending</th></tr></thead>
          <tbody>${pendingHtml}</tbody>
        </table>` : '<p>No pending balances — everything is settled!</p>'}
      <p style="margin-top:24px;color:#888;font-size:12px">Generated on ${formatDate(new Date().toISOString())} by Egg Farm Ledger. Full backup attached as JSON.</p>
    </div>`;

  const boundary = '----efl-backup-' + Date.now();
  const attachment = {
    filename: `egg-farm-backup-${new Date().toISOString().slice(0, 10)}.json`,
    mimeType: 'application/json',
  };

  const mime = [
    `To: ${userInfo.email}`,
    `Subject: Egg Farm Ledger Backup - ${formatDate(new Date().toISOString())}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    '',
    html,
    '',
    `--${boundary}`,
    `Content-Type: ${attachment.mimeType}; name="${attachment.filename}"`,
    'Content-Disposition: attachment; filename="egg-farm-backup.json"',
    'Content-Transfer-Encoding: base64',
    '',
    btoa(unescape(encodeURIComponent(JSON.stringify(attachmentData, null, 2)))),
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const message = mime;

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: btoa(unescape(encodeURIComponent(message))).replace(/-/g, '+').replace(/_/g, '/') }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Could not send the email (${res.status}). ${errText}`);
  }
}
