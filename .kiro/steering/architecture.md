# GateSync — Architecture

## Stack

| Layer    | Technology |
|----------|-----------|
| Frontend | React 18, TypeScript, Vite 8 |
| Routing  | react-router-dom v7 (BrowserRouter, no hash) |
| Backend  | Node.js HTTP server (`node:http`), no Express |
| Database | PostgreSQL (`pg` pool) in production; Node.js built-in SQLite (`node:sqlite`) locally |
| DB layer | `server/db.mjs` — unified async adapter, `$N` placeholders, selected by `DATABASE_URL` |
| Auth     | PBKDF2 password hashing (`node:crypto`), HttpOnly session cookies |
| QR       | `html5-qrcode` (scan), `qrcode.react` (display) |
| Live     | Server-sent events (SSE) |
| Testing  | Vitest + Testing Library (frontend), `node:test` (server SQLite), `node:test` (pg integration) |

## Database adapter (`server/db.mjs`)

Exports `createDb({databaseUrl, dbPath})` → async adapter with `.get`, `.all`, `.run`, `.query`, `.transaction`, `.setup`, `.close`, `.dialect`.

- When `DATABASE_URL` is set → PostgreSQL via `pg.Pool` with SSL (`rejectUnauthorized: true`). Fails startup immediately on bad connection.
- When `DATABASE_URL` is absent → SQLite via `node:sqlite` `DatabaseSync`. Stored at `GATESYNC_DB_PATH` or `data/gatesync.sqlite`.

**SQL dialect:** PostgreSQL throughout (`$1` placeholders, `BOOLEAN` columns, `LOWER("email")` for case-insensitive UNIQUE). The SQLite adapter rewrites `$N → ?` and coerces `true/false → 1/0` at call time.

### Tables
- `users` — userId, name, email (case-insensitive unique), passwordHash, role, createdAt
- `events` — eventId, organiserId, title, description, date, time, venue, capacity, regOpen (BOOLEAN), createdAt
- `registrations` — regId, eventId, userId, ticketId (UNIQUE), checkedInAt, checkInGate, checkInStaff, registeredAt; UNIQUE(eventId,userId)
- `staff_invites` — token, eventId, createdBy, expiresAt, usedBy, revokedAt
- `event_staff` — (eventId, userId) composite PK

### Concurrency
- **Check-in**: `UPDATE registrations SET checkedInAt=$1 WHERE ticketId=$2 AND checkedInAt IS NULL` — atomic in both pg and SQLite.
- **Capacity**: `SELECT … FOR UPDATE` on the events row inside a transaction (pg); serialised SQLite write lock.

## Server (`server/index.mjs`)

Node HTTP server. All DB calls are `await`-ed through the adapter.

- `createGateSync()` is now `async` (must be awaited).
- SSEBroker manages per-event subscribers in a `Map<eventId, Set<res>>`.
- Sessions in a `Map` in memory (12-hour TTL). A restart logs everyone out.
- Rate limiting per IP per action, 60-second windows.
- Cross-origin check on every `/api/` request.

## Frontend (`src/`)

**Entry:** `main.tsx` → `App.tsx` → `BrowserRouter` + `AuthProvider` → routes

**Auth state:** `AuthContext` loads `/api/auth/me` on mount. `RequireAuth` guard redirects unauthenticated users to `/login?redirect=<current path>`.

**API client:** `src/api.ts` — typed wrappers around `fetch`. Throws `ApiError` on non-2xx.

**Screens:**
- `WelcomePage` — public landing
- `AuthPage` — shared signup/login form (mode prop)
- `OrgDashboard` — organiser event list
- `EventFormPage` — create/edit event (editMode prop)
- `EventManagePage` — registrations, invites, staff, SSE subscription
- `RegisterPage` — public event page + registration
- `AttendeeDashboard` — ticket list + ticket modal, SSE subscription
- `StaffCheckinPage` — dark theme, camera scan + manual entry, live feed
- `InviteAcceptPage` — accept staff invitation

## Dev server (`server/dev.mjs`)

Starts the backend on port 3001, then starts Vite. Passes `DATABASE_URL` through.
`vite.config.ts` proxy: `changeOrigin: false` (preserved).

## Offline demo (legacy)

The old offline IndexedDB demo files remain on disk but are not routed.
