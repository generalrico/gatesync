# GateSync — Start here

GateSync is a multi-event registration and check-in platform. Organisers create events and
invite gate staff. Attendees register and receive QR tickets. Gate staff scan tickets at the
door. All changes appear live across every connected browser tab.

## Requirements

- **Node.js 22.13 or later** (Node 24 LTS recommended). Check: `node --version`
- **npm** (bundled with Node).

## First-time setup

Open a terminal, change into the `GateSync` folder, then run:

```powershell
cd "C:\Users\USER\OneDrive\Desktop\updated GS\GateSync"
npm.cmd ci
```

No `.env` file is required to run locally — the server starts without one.
If you want to customise the database path or enable secure cookies for HTTPS
hosting, copy `.env.example` to `.env` and edit it:

```powershell
copy .env.example .env
```

## Run in development

```powershell
npm.cmd run dev
```

Open the URL printed in the terminal (usually **http://127.0.0.1:5173**).

The dev server proxies API calls to the backend at port 3001.

## Run the production build locally

```powershell
npm.cmd run build
npm.cmd start
```

Open **http://localhost:3001**.

## How to use the platform

### Organiser flow

1. Open the app, click **Organise an event**, and create an account.
2. Click **+ New event** and fill in the event details.
3. From the event's **Manage** page, copy the **registration link** and share it
   with attendees.
4. To add gate staff: click **Create invite link** on the Manage page, copy the
   link, and send it to your staff member.

### Attendee flow

1. Open the registration link the organiser shared.
2. Click **Create account & register** (or sign in if you already have an account).
3. Your QR ticket appears immediately. Tap it from **My tickets** at any time.
4. At the event, show the QR code or ticket ID at the gate.

### Gate staff flow

1. Open the staff invitation link the organiser sent you.
2. Create an account (or sign in), then accept the invitation.
3. You are taken to the **Check-in screen** for that event.
4. Enter your gate name, then use the camera or type a ticket ID to check guests in.

## Testing with two separate browser sessions

The simplest way is to use two different browsers, or one normal and one
private/incognito window (private windows have separate cookies):

**Session A — Organiser**
1. Open Chrome (normal window) and go to `http://127.0.0.1:5173`.
2. Sign up as an organiser, create an event, copy the registration link.
3. On the event Manage page, create a staff invite link.

**Session B — Attendee or Staff**
1. Open Edge (or a Chrome incognito window).
2. Paste the registration link to register as an attendee.
   — OR — paste the staff invite link, create an account, accept the invitation.
3. For staff: go to the check-in screen and scan the attendee's ticket.

Watch the organiser's Manage page and the attendee's ticket page update live
(within about one second) when a check-in happens.

## Run tests

**Server tests** (Node built-in test runner, no browser needed):

```powershell
npm.cmd run test:server
```

**Frontend component tests** (Vitest + jsdom):

```powershell
npm.cmd test -- --run
```

Both test suites should pass with no failures before you use the platform.

## What is included

- Full account system with PBKDF2 password hashing and server-side sessions.
- Organiser dashboard: create, edit, and manage multiple events.
- Per-event shareable registration links.
- Attendee accounts with QR ticket display and live status updates.
- Staff invitation system with expiry and revocation.
- Gate check-in screen: camera QR scan, manual ID entry, live check-in feed.
- Atomic simultaneous check-in prevention enforced in SQLite.
- Server-sent events (SSE) for real-time updates across all connected clients.
- SQLite persistence with WAL mode and foreign keys.

## Production hosting notes

Deploy as a Node app:
- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Set `GATESYNC_SECURE_COOKIES=1` when behind HTTPS.
- Set `GATESYNC_DB_PATH` to a path on a persistent disk so data survives redeployments.
- Run a single Node process (SSE subscriptions are in-process).

## Limitations in this version

- No email delivery. Attendees access their tickets by signing in to the platform.
- Fully disconnected (offline) operation is not supported; a live server connection
  is required for registration and check-in.
- The old offline demo screens (IndexedDB, fictional guests, QR exchange between gates)
  have been removed from the main navigation. Their source files remain in
  `src/screens/CheckInScreen.tsx`, `src/screens/ExchangeScreen.tsx`, etc.
  for reference but are no longer routed.
