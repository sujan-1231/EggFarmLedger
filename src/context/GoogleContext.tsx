import { useState, useEffect, useCallback, createContext, useContext, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import { useAuth } from '@/context/AuthContext';
import { connectGoogle, completeRedirect, disconnectGoogle, isGoogleConfigured, type GoogleUserInfo } from '@/utils/googleAuth';

export type SyncStatus = 'local' | 'synced' | 'pending';

const SNAPSHOT_KEY = 'efl_last_sync_snapshot';

interface GoogleContextValue {
  profile: GoogleUserInfo | null;
  status: SyncStatus;
  configured: boolean;
  busy: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  markSynced: () => void;
}

const GoogleContext = createContext<GoogleContextValue | null>(null);

export function GoogleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<GoogleUserInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(() => localStorage.getItem(SNAPSHOT_KEY));

  // Finish the OAuth redirect if the page just came back from Google
  useEffect(() => {
    completeRedirect()
      .then((result) => {
        if (!result) return;
        if (user) {
          void db.users.update(user.id, {
            googleId: result.info.sub,
            googleName: result.info.name,
            googleEmail: result.info.email,
            googlePicture: result.info.picture,
          });
        }
        setProfile(result.info);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Google sign-in failed');
      });
    // Runs once on mount; user ref captured from first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore profile from the local user record on sign-in / reload
  useEffect(() => {
    if (user?.googleId && user.googleEmail) {
      setProfile({
        sub: user.googleId,
        name: user.googleName ?? user.googleEmail,
        email: user.googleEmail,
        picture: user.googlePicture ?? '',
      });
    } else if (profile) {
      setProfile(null);
    }
  }, [user?.id, user?.googleId, user?.googleEmail, user?.googleName, user?.googlePicture]);

  // Cheap fingerprint of the signed-in user's local data
  const snapshot = useLiveQuery(async () => {
    if (!user) return null;
    const [c, t] = await Promise.all([
      db.customers.where('userId').equals(user.id).count(),
      db.transactions.where('userId').equals(user.id).count(),
    ]);
    return `${c}:${t}`;
  }, [user?.id]);

  const connect = useCallback(async () => {
    setError(null);
    // Redirects the page to Google; execution does not continue past this
    connectGoogle();
  }, []);

  const disconnect = useCallback(() => {
    disconnectGoogle();
    if (user) {
      void db.users.update(user.id, {
        googleId: undefined,
        googleName: undefined,
        googleEmail: undefined,
        googlePicture: undefined,
      });
    }
    setProfile(null);
  }, [user]);

  const markSynced = useCallback(() => {
    if (snapshot) {
      localStorage.setItem(SNAPSHOT_KEY, snapshot);
      setLastSync(snapshot);
    }
  }, [snapshot]);

  let status: SyncStatus = 'local';
  if (profile) status = snapshot !== null && snapshot === lastSync ? 'synced' : 'pending';

  return (
    <GoogleContext.Provider
      value={{ profile, status, configured: isGoogleConfigured(), busy, connect, disconnect, markSynced }}
    >
      {error && <div className="hidden">{error}</div>}
      {children}
    </GoogleContext.Provider>
  );
}

export function useGoogle() {
  const ctx = useContext(GoogleContext);
  if (!ctx) throw new Error('useGoogle must be used within GoogleProvider');
  return ctx;
}
