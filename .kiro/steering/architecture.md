# GateSync — Architecture

## Stack

| Layer    | Technology |
|----------|-----------|
| Frontend | React 18, TypeScript, Vite 8 |
| Routing  | react-router-dom v7 (BrowserRouter, no hash) |
| Backend  | Node.js HTTP server (`node:http`), no Express |
| Database | Node.js built-in SQLite (`node:sqlite`, `DatabaseSync`) |
| Auth     | PBKDF2 password hashing (`node:crypto`), HttpOnly session cookies |
| QR       | `html5-qrcode` (scan), `qrcode.react` (display) |
| Live     | Server-sent events (SSE) |
| Testing  | Vitest + Testing Library (frontend), `node:test` (server) |

## Server (`server/index.mjs`)

Single-file Node HTTP server. No framework dependencies.

**Key design decisions:**
- `DatabaseSync` (synchronous SQLite) keeps all DB calls straightforward.
- Atomic check-in: `UPDATE ... WHERE checkedInAt IS NULL` — only one concurrent request can flip the row.
- Capacity enforcement: `INSERT ... SELECT ... WHERE (SELECT COUNT(*) ...) < capacity` in one statement.
- SSEBroker class manages per-event EventSource subscribers in a `Map<eventId, Set<res>>`.
- Sessions stored in a `Map` in memory (expires after 12 hours). A server restart logs everyone out.
- Rate limiting per IP per action type, with 60-second windows.
- Cross-origin check on every `/api/` request.

**Tables:**
- `users` — userId, name, email, passwordHash, role, createdAt
- `events` — eventId, organiserId, title, description, date, time, venue, capacity, regOpen, createdAt
- `registrations` — regId, eventId, userId, ticketId (UNIQUE), checkedInAt, checkInGate, checkInStaff, registeredAt; UNIQUE(eventId, userId)
- `staff_invites` — token, eventId, createdBy, expiresAt, usedBy, revokedAt
- `event_staff` — (eventId, userId) composite PK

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

Starts the backend on port 3001, then starts Vite dev server which proxies `/api/*` to it.
`vite.config.ts` proxy: `changeOrigin: false` (preserved as required).

## Database path

Default: `data/gatesync.sqlite` relative to the project root.
Override via `GATESYNC_DB_PATH` environment variable.
`PRAGMA journal_mode=WAL` and `PRAGMA busy_timeout=5000` are set on open.

## Offline demo (legacy)

The old offline IndexedDB demo files (`CheckInScreen.tsx`, `ExchangeScreen.tsx`,
`FileExchangeScreen.tsx`, `DuplicateReviewScreen.tsx`, `AppContext.tsx`, repositories, etc.)
remain on disk but are not routed in the new `App.tsx`. They should not be deleted
in case they are needed for reference.
