const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'efl_google_token';

export interface GoogleUserInfo {
  sub: string;
  name: string;
  email: string;
  picture: string;
}

export interface TokenInfo {
  token: string;
  expiresAt: number;
}

export function isGoogleConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${GIS_SRC}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
    document.head.appendChild(script);
  });
}

// Popup-based OAuth token flow using Google Identity Services.
// Resolves with the access token + user profile once the user consents.
export async function connectGoogle(): Promise<{ info: GoogleUserInfo; token: TokenInfo }> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('Google sign-in is not configured. Add VITE_GOOGLE_CLIENT_ID to the environment.');
  }
  if (!navigator.onLine) {
    throw new Error('You are offline. Connect to the internet to link your Google account.');
  }
  await loadGisScript();

  const token = await new Promise<TokenInfo>((resolve, reject) => {
    const client = window.google?.accounts?.oauth2;
    if (!client) {
      reject(new Error('Google Sign-In failed to load'));
      return;
    }
    const tokenClient = client.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      ux_mode: 'popup',
      callback: (res: { access_token?: string; expires_in?: number; error?: string; error_description?: string }) => {
        if (res.error || !res.access_token) {
          reject(new Error(res.error_description || res.error || 'Google sign-in failed'));
          return;
        }
        const saved: TokenInfo = {
          token: res.access_token,
          expiresAt: Date.now() + (res.expires_in ?? 3600) * 1000,
        };
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify(saved));
        resolve(saved);
      },
      error_callback: (err: { type?: string; message?: string }) => {
        reject(new Error(err.message || 'Google sign-in was cancelled or failed'));
      },
    });
    tokenClient.requestAccessToken();
  });

  const info = await fetchUserInfo(token.token);
  return { info, token };
}

// No-op kept so existing callers compile; the popup flow needs no redirect handling.
export async function completeRedirect(): Promise<{ info: GoogleUserInfo; token: TokenInfo } | null> {
  return null;
}

export async function fetchUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Could not fetch your Google profile');
  return res.json();
}

export async function getValidAccessToken(): Promise<string | null> {
  const raw = sessionStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  const token: TokenInfo = JSON.parse(raw);
  if (Date.now() >= token.expiresAt - 60_000) {
    sessionStorage.removeItem(TOKEN_KEY);
    return null;
  }
  return token.token;
}

export function disconnectGoogle(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

interface TokenClientResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            ux_mode?: string;
            callback: (response: TokenClientResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => TokenClient;
        };
      };
    };
  }
}
