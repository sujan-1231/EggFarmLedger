import { useState } from 'react';
import { useGoogle } from '@/context/GoogleContext';
import { backupToDrive, restoreFromDrive } from '@/utils/googleDrive';
import { emailBackupToGmail } from '@/utils/gmailBackup';
import {
  X, CloudUpload, CloudDownload, Mail, Link2, Unlink, Loader2,
  UserCircle2, ShieldCheck, CloudOff, Cloud, RefreshCw,
} from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  showToast: (type: 'success' | 'error', msg: string) => void;
}

export function AccountPanel({ open, onClose, showToast }: Props) {
  const { profile, configured, busy, connect, disconnect } = useGoogle();
  const [working, setWorking] = useState<string | null>(null);

  if (!open) return null;

  async function handleConnect() {
    try {
      await connect();
      showToast('success', 'Google account connected');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not connect Google account');
    }
  }

  async function run(label: string, fn: () => Promise<void>, successMsg: string) {
    setWorking(label);
    try {
      await fn();
      showToast('success', successMsg);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-stone-800">Account &amp; Cloud Backup</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-stone-400 hover:bg-stone-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!configured && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-800 flex gap-2">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
            Google sign-in needs a Google Client ID to be set up first (VITE_GOOGLE_CLIENT_ID).
          </div>
        )}

        {profile ? (
          <div className="rounded-xl border border-green-100 bg-green-50/60 p-4">
            <div className="flex items-center gap-3">
              {profile.picture ? (
                <img src={profile.picture} alt="" className="w-12 h-12 rounded-full border-2 border-green-200" />
              ) : (
                <UserCircle2 className="w-12 h-12 text-green-500" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-stone-800 truncate">{profile.name}</p>
                <p className="text-sm text-stone-500 truncate">{profile.email}</p>
                <p className="text-xs text-stone-400 truncate mt-0.5">Google ID: {profile.sub}</p>
              </div>
            </div>
            <button
              onClick={() => { disconnect(); showToast('success', 'Google account disconnected'); }}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
            >
              <Unlink className="w-4 h-4" /> Disconnect Google Account
            </button>
          </div>
        ) : (
          <button
            onClick={handleConnect}
            disabled={!configured || busy}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold shadow-lg shadow-green-200 hover:from-green-600 hover:to-emerald-700 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Link2 className="w-5 h-5" />}
            {busy ? 'Connecting…' : 'Connect Google Account'}
          </button>
        )}

        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-stone-400 uppercase tracking-wide">Cloud Backup (Google Drive)</p>
          <button
            onClick={() => profile && run('drive-up', async () => { await backupToDrive(); }, 'Backup saved to Google Drive')}
            disabled={!profile || working !== null}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-700 text-sm font-medium hover:bg-green-50 hover:border-green-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {working === 'drive-up' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            Backup to Google Drive
          </button>
          <button
            onClick={() => profile && run('drive-down', async () => { const r = await restoreFromDrive(); showToast('success', `Restored ${r.transactions} transactions, ${r.customers} customers from Google Drive`); }, '')}
            disabled={!profile || working !== null}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-700 text-sm font-medium hover:bg-green-50 hover:border-green-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {working === 'drive-down' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />}
            Restore from Google Drive
          </button>

          <p className="text-xs font-semibold text-stone-400 uppercase tracking-wide pt-2">Email Backup (Gmail)</p>
          <button
            onClick={() => profile && run('gmail', async () => { await emailBackupToGmail(); }, 'Backup email sent to your Gmail')}
            disabled={!profile || working !== null}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-700 text-sm font-medium hover:bg-green-50 hover:border-green-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {working === 'gmail' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            Email Backup to My Gmail
          </button>
        </div>

        <p className="text-xs text-stone-400 leading-relaxed">
          Your records always live on this device first. Cloud actions copy them to your own Google account using your login — nothing is stored on any other server.
        </p>
      </div>
    </div>
  );
}

export function SyncBadge({ onClick }: { onClick: () => void }) {
  const { profile, status } = useGoogle();

  const config = {
    local: { icon: CloudOff, text: 'Offline / Local Only', cls: 'bg-stone-100 text-stone-500' },
    synced: { icon: Cloud, text: `Synced with ${profile?.email ?? ''}`, cls: 'bg-green-100 text-green-700' },
    pending: { icon: RefreshCw, text: 'Sync Pending', cls: 'bg-amber-100 text-amber-700' },
  }[status];

  const Icon = config.icon;
  return (
    <button
      onClick={onClick}
      title="Account & cloud backup"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors hover:opacity-80 ${config.cls} max-w-[180px] sm:max-w-none`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${status === 'pending' ? 'animate-spin-slow' : ''}`} />
      <span className="truncate">{config.text}</span>
    </button>
  );
}
