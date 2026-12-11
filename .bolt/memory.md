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
- Google auth: **GIS popup token flow** — auth file uses `google.accounts.oauth2.initTokenClient` (client ID from `VITE_GOOGLE_CLIENT_ID`, scope `drive.file`, `ux_mode: 'popup'`), saves `res.access_token` in the callback, and calls `requestAccessToken()` on button click. This replaced an earlier redirect-based OAuth flow (which itself had replaced a prior GIS popup flow, so popup was reverted back to).
- **Known loose end:** only the auth file was changed; the surrounding context still assumes redirect behavior — profile binding and Drive/Gmail buttons may not activate until context is wired to consume the popup callback result. User was offered a follow-up to fix this.
- No page navigation on connect (popup flow), so silent token handling is possible again; expired/failed sessions surface reconnect prompts to the user rather than failing silently.
- Google identity (profile picture, name, Gmail, `sub` ID) is intended to be bound to the local Dexie.js user profile; persistence across reloads depends on the pending context wiring above.
- Drive sync: `drive.file` scope; serializes current user's customers + transactions to `egg-farm-backup.json` via Drive REST API. Restore is additive only (skips existing records, never overwrites).
- Gmail backup: `gmail.send` scope; formatted pending-balance summary with full JSON backup attached, sent to connected Gmail.
- Offline-first: cloud actions degrade gracefully with friendly messages when offline; Dexie remains source of truth.
- Auth: local sign-up/login with SHA-256 password hashing stored in-browser; no server auth.
- Data isolation: every customer/transaction tagged with `userId`; accounts fully separate per user.
- Transaction fields: customer, date, trays given, eggs per tray, current rate, trays returned, amount paid today, optional note; derived fields auto-calculated.
- Pending view aggregates per-customer + totals; history has search, month filter, delete.
- Implementation notes: Dexie change-event API unavailable → sync-pending detection uses data snapshot comparison.
- Build/typecheck verified clean after the auth refactor.

## Open questions & assumptions

- Assumed a single shared device with multiple local user accounts (no multi-device sync except via manual Drive backup/restore).
- Assumed rate is per egg; bill amount = trays given × eggs per tray × rate, reduced by amount paid today — exact formulas not confirmed by user.
- No role/permission model beyond per-user data isolation; Drive file is per-user appData folder.
- Unresolved: whether the auth context will be updated to wire the popup token result to profile binding and Drive/Gmail actions (currently mid-refactor).
- Note: iOS WebView once blocked the GIS popup flow, which motivated the redirect approach; it was reverted at the user's request — confirm popup works on the target device.