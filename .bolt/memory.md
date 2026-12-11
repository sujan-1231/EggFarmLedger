# Project memory

## Product intent & audience

- App: "Egg Farm Ledger" — local-first multi-user web app for an egg farm to track daily transactions with dealers/shops.
- Audience: The user's uncle and other operators who need a simple, offline, reliable ledger on phone or desktop.
- Core promise: 100% offline capability, no custom backend. Storage via Dexie.js (IndexedDB); optional cloud features talk directly to Google APIs from the browser.

## Brand personality & voice

- Warm, approachable, farm-friendly tone. Clean and trustworthy rather than corporate.
- Helper-style UX for non-technical users (uncle-friendly); friendly error messages instead of failures.

## Visual design & UX direction

- Fresh green/emerald farm aesthetic.
- Currency: Indian Rupee (₹) with Indian number formatting throughout.
- Layout: sticky header; desktop tab bar; mobile bottom navigation for the four tabs. Backup/Restore actions in header (desktop) and bottom nav (mobile).
- Tables and summary cards are primary UI patterns (recent entries, pending totals, customer lists, history).
- Form auto-calculation: Bill Amount, Net Pending Trays, Net Amount Pending update live as the user types.
- Account panel modal (opened via sync status badge) holds Google connect/disconnect, Drive backup/restore, and Gmail email backup actions.
- Sync status badge in header: "Offline / Local Only" (grey), "Synced with [email]" (green), "Sync Pending" (amber when data changed since last backup).
- Icons from lucide-react; Tailwind classes; `@/` path alias for imports.

## Decisions, constraints & rationale

- Stack: Vite + React + Tailwind + Dexie.js. No UI/icon packages beyond lucide-react.
- Google OAuth: **redirect-based OAuth 2.0 token flow** (auth endpoint), replacing the GIS popup `requestAccessToken` flow, which is blocked in iOS WebView. Connect redirects to Google with a random state; on return the app reads the token from the URL, verifies state, fetches profile, and links it to the local account.
- Client ID from `VITE_GOOGLE_CLIENT_ID` env var; no secrets in code or memory. App web address must be in "Authorized JavaScript origins" (not just redirect URIs) for the client ID in Google Cloud Console.
- Because re-connecting now redirects the page, silent re-auth in Drive/Gmail helpers was removed; expired sessions prompt the user to reconnect ("please reconnect" message) instead of failing silently.
- Google identity (profile picture, name, Gmail, `sub` ID) bound to the local Dexie.js user profile; connection persists across reloads.
- Drive sync: `drive.file`/`drive.appdata` scope; serializes current user's customers + transactions to `egg-farm-backup.json` via Drive REST API. Restore is additive only (skips existing records, never overwrites).
- Gmail backup: `gmail.send` scope; formatted pending-balance summary with full JSON backup attached, sent to connected Gmail.
- Offline-first: cloud actions degrade gracefully with friendly messages when offline; Dexie remains source of truth.
- Auth: local sign-up/login with SHA-256 password hashing stored in-browser; no server auth.
- Data isolation: every customer/transaction tagged with `userId`; accounts fully separate per user.
- Transaction fields: customer, date, trays given, eggs per tray, current rate, trays returned, amount paid today, optional note; derived fields auto-calculated.
- Pending view aggregates per-customer + totals; history has search, month filter, delete.
- Implementation notes: Dexie change-event API unavailable → sync-pending detection uses data snapshot comparison.
- Build/typecheck verified clean after OAuth refactor.

## Open questions & assumptions

- Assumed a single shared device with multiple local user accounts (no multi-device sync except via manual Drive backup/restore).
- Assumed rate is per egg; bill amount = trays given × eggs per tray × rate, reduced by amount paid today — exact formulas not confirmed by user.
- No role/permission model beyond per-user data isolation; Drive file is per-user appData folder.
- Unconfirmed whether the app URL is in Authorized JavaScript origins in Google Cloud Console (required for the redirect flow).
- Redirect flow means the user leaves the page during connect — reconnect prompts after session expiry are expected UX, not bugs.