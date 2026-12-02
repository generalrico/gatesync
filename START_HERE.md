# GateSync — Start here

GateSync is a multi-event registration and check-in platform. Organisers create events,
invite gate staff, and share registration links. Attendees register and receive QR tickets.
Gate staff scan or type ticket IDs at the door.

## Requirements

- **Node.js 22.13 or later** (Node 24 LTS recommended). Check: `node --version`
- **npm** (bundled with Node).

---

## Local development (SQLite)

No database setup required. SQLite is used automatically when `DATABASE_URL` is absent.

```powershell
cd "C:\Users\USER\OneDrive\Desktop\updated GS\GateSync"
npm.cmd ci
npm.cmd run dev
```

Open the URL printed in the terminal (usually **http://127.0.0.1:5173**).

---

## Production on Render + Neon PostgreSQL

### 1 — Add `DATABASE_URL` to your `.env`

Copy `.env.example` to `.env`:

```powershell
copy .env.example .env
```

Open `.env` in a text editor and add your Neon connection string:

```
DATABASE_URL=postgres://user:password@host/dbname?sslmode=require
GATESYNC_SECURE_COOKIES=1
```

**Keep `.env` out of source control.** It is already listed in `.gitignore`.

Do not add `DATABASE_URL` to `vite.config.ts` or any frontend file — it must
stay server-side only.

### 2 — Test the connection locally

```powershell
npm.cmd run build
npm.cmd start
```

If `DATABASE_URL` is set and valid, the server will connect to Neon and print
`GateSync ready on port 3001`. If the URL is wrong or Neon is unreachable, it
will print a clear error and exit — it will not fall back to SQLite silently.

Open **http://localhost:3001** to verify the app works end-to-end.

### 3 — Deploy to Render

1. Push your code to GitHub (without `.env`).
2. On Render, create a **Web Service** from the repository.
3. Set the build command: `npm ci && npm run build`
4. Set the start command: `npm start`
5. Add environment variables in the Render dashboard:
   - `DATABASE_URL` — your Neon connection string
   - `GATESYNC_SECURE_COOKIES` → `1`
   - `PORT` → Render sets this automatically; leave it unset or Render will override it.
6. Deploy. Tables are created automatically on first startup.

### 4 — PostgreSQL integration tests

Run these against a **dedicated test database** (not your production database):

```powershell
$env:GATESYNC_TEST_DATABASE_URL="postgres://user:password@host/testdb?sslmode=require"
npm.cmd run test:pg
```

Each test run uses unique email addresses so it is safe to run repeatedly.
No tables are dropped; test rows accumulate but do not affect production data.

---

## Run all tests

**Server tests** (SQLite, no database setup needed):

```powershell
npm.cmd run test:server
```

**Frontend component tests** (Vitest + jsdom):

```powershell
npm.cmd test -- --run
```

**PostgreSQL integration tests** (requires `GATESYNC_TEST_DATABASE_URL`):

```powershell
$env:GATESYNC_TEST_DATABASE_URL="postgres://..."
npm.cmd run test:pg
```

---

## Testing with two separate browser sessions

Open two different browsers (or one normal + one private window):

**Window A — Organiser**
1. Go to `http://127.0.0.1:5173` (dev) or `http://localhost:3001` (production build).
2. Sign up as an organiser, create an event, copy the registration link.
3. On the Manage page, click **Create invite link** and copy the staff invite link.

**Window B — Attendee or Staff**
1. Paste the registration link → create an attendee account → register.
   — OR — paste the staff invite link → create an organiser account → accept.
2. For staff: go to the check-in screen, enter a gate name, and check in the attendee.

Watch the Manage page (Window A) and the attendee ticket (Window B) update live
when a check-in happens.

---

## What is included

- Full account system (PBKDF2 password hashing, HttpOnly session cookies).
- Organiser dashboard: create, edit, open/close registration for multiple events.
- Per-event shareable registration links (`/register/:eventId`).
- Attendee accounts with QR ticket display and live status updates (SSE).
- Staff invitation links with 7-day expiry and owner revocation.
- Gate check-in screen: camera QR scan, manual ID entry, live check-in feed.
- Atomic simultaneous check-in prevention (single SQL `UPDATE … WHERE checkedInAt IS NULL`).
- Capacity-safe registration via `SELECT … FOR UPDATE` transaction (PostgreSQL) or
  serialised SQLite writes.
- PostgreSQL support via the `pg` package; SQLite used automatically for local dev.
- Safe schema creation (`CREATE TABLE IF NOT EXISTS`) — existing data is never deleted.

## Limitations

- No email delivery. Attendees access tickets by signing in.
- Offline operation is not supported; a live server is required.
- Sessions are stored in memory — a server restart logs everyone out.
