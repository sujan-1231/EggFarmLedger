const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/gmail.send';
const TOKEN_KEY = 'efl_google_token';
const STATE_KEY = 'efl_oauth_state';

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

function redirectUri(): string {
  return window.location.origin + window.location.pathname;
}

// Starts the OAuth 2.0 implicit flow by redirecting the whole page to Google.
// Google returns the access token in the URL hash fragment.
export function connectGoogle(): void {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('Google sign-in is not configured. Add VITE_GOOGLE_CLIENT_ID to the environment.');
  }
  if (!navigator.onLine) {
    throw new Error('You are offline. Connect to the internet to link your Google account.');
  }

  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPE,
    state,
    include_granted_scopes: 'true',
  });

  window.location.assign(`${AUTH_ENDPOINT}?${params.toString()}`);
}

// Checks the URL hash on return from Google. Returns null if this page load
// is not a Google redirect. Validates state, stores the token, fetches profile.
export async function completeRedirect(): Promise<{ info: GoogleUserInfo; token: TokenInfo } | null> {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const accessToken = hash.get('access_token');
  const state = hash.get('state');
  const error = hash.get('error');
  const expiresIn = hash.get('expires_in');

  if (!accessToken && !error) return null;

  // Strip the hash so refreshes don't re-process the token
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  const savedState = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);

  if (error) {
    throw new Error('Google sign-in was cancelled or failed. Please try again.');
  }

  if (!accessToken) throw new Error('Google sign-in did not return a token. Please try again.');

  if (!savedState || savedState !== state) {
    throw new Error('Sign-in could not be verified. Please try again.');
  }

  const token: TokenInfo = {
    token: accessToken,
    expiresAt: Date.now() + (Number(expiresIn) || 3600) * 1000,
  };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));

  const info = await fetchUserInfo(token.token);
  return { info, token };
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
