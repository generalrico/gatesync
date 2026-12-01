# Design Document

## Overview

GateSync is a mobile-first Progressive Web App (PWA) that enables event entrance teams to check in guests without an internet connection. The app runs on React 18 + TypeScript + Vite, persists all state in IndexedDB, and uses a Workbox-managed service worker to serve itself fully offline after one online load.

The first version supports one event, two devices, and 20 guests. Devices exchange check-in records with each other over QR codes generated locally — no server, no network. When QR scanning is impractical, volunteers can export and import JSON files directly.

### Key Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Offline storage | IndexedDB via `idb` wrapper | Structured queries, transaction support, no size limit vs. `localStorage` |
| Service worker tooling | `vite-plugin-pwa` with Workbox `injectManifest` strategy | Full control over SW logic while keeping precache manifest injection automatic |
| QR generation | `qrcode.react` (bundled) | Pure React component, no CDN, SVG output scales on any display |
| QR scanning | `html5-qrcode` (bundled) | Wraps ZXing, works on iOS and Android, supports camera fallback to file input |
| Property-based testing | `fast-check` + `@fast-check/vitest` | Well-maintained, integrates with Vitest's `test`/`it` API, shrinking on failure |
| State management | React Context + `useReducer` | Avoids a third-party store; simple enough for this scope |

---

## Architecture

```mermaid
graph TD
    subgraph Browser
        UI["React SPA (UI Layer)"]
        SW["Service Worker (Workbox)"]
        IDB["IndexedDB (Local_Store)"]
    end

    UI -->|read / write| IDB
    SW -->|precache assets| Cache["Cache Storage"]
    Browser -.->|served from cache| Cache

    UI -->|camera frames| Scanner["html5-qrcode"]
    UI -->|encode payload| QRGen["qrcode.react"]
    Scanner -->|decoded string| UI
    QRGen -->|SVG QR image| UI
```

### Layers

**Service Worker (offline shell)**
Installed by `vite-plugin-pwa` using the `injectManifest` strategy. At install time it precaches every asset listed in the Workbox-generated manifest and aborts if any fetch fails. On activation it deletes all caches except the current one, keeping at most one previous version alive during the transition window. All navigation requests are served from cache using a cache-first strategy.

**React SPA (application logic)**
A single-page app with a client-side router (`react-router-dom`). Screen transitions are in-memory — no full page reload occurs after first load. App-level state (device config, event data, attendance count) is held in a top-level React context backed by `useReducer`. Every write to context is immediately mirrored to IndexedDB.

**IndexedDB (Local_Store)**
A single database named `gatesync_db` at version 1. The `idb` npm package provides a typed, promise-based wrapper. All multi-step mutations run inside explicit transactions.

**QR Libraries**
Both `qrcode.react` and `html5-qrcode` are installed as npm dependencies and bundled by Vite at build time. No CDN URLs are used.

---

## Components and Interfaces

### Screen Map

```
App
├── SetupScreen          — first-launch gate name entry
├── CheckInScreen        — main tab; search + scan + attendance count
│   ├── GuestSearchPanel
│   ├── QRScanPanel
│   │   └── ManualEntryFallback
│   └── AttendanceWidget
├── ConfirmationModal    — confirm / cancel before writing record
├── ExchangeScreen
│   ├── ExportPanel      — QR frame carousel
│   └── ImportPanel      — QR frame scanner
├── FileExchangeScreen
│   ├── FileExportButton
│   └── FileImportButton
└── DuplicateReviewScreen — flagged records grouped by Ticket_ID
```

### Component Interface Summary

```typescript
// SetupScreen
interface SetupScreenProps {
  onComplete: (gateName: string) => void;
}

// GuestSearchPanel
interface GuestSearchPanelProps {
  onGuestSelected: (guest: Guest) => void;
}

// QRScanPanel
interface QRScanPanelProps {
  onTicketDecoded: (ticketId: string) => void;
  onPermissionDenied: () => void;
  onCameraUnavailable: () => void;
}

// ManualEntryFallback
interface ManualEntryFallbackProps {
  onSubmit: (ticketId: string) => void;
}

// ConfirmationModal
interface ConfirmationModalProps {
  guest: Guest;
  existingRecord: CheckInRecord | null;   // non-null triggers duplicate warning
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

// ExportPanel
interface ExportPanelProps {
  frames: string[];         // pre-computed JSON frame strings
  currentIndex: number;
  onNext: () => void;
  onPrev: () => void;
}

// ImportPanel
interface ImportPanelProps {
  onMergeComplete: (summary: MergeSummary) => void;
  onError: (message: string) => void;
}

// DuplicateReviewScreen — no props; reads flagged records from store

// AttendanceWidget — no props; reads attendance count from context
```

### Routing

| Path | Screen |
|---|---|
| `/setup` | SetupScreen |
| `/checkin` | CheckInScreen |
| `/exchange` | ExchangeScreen |
| `/files` | FileExchangeScreen |
| `/duplicates` | DuplicateReviewScreen |

The app redirects to `/setup` when Device_ID or Gate_Name is absent, otherwise to `/checkin`.

---

## Data Models

### TypeScript Types

```typescript
// ── Bundled static data ──────────────────────────────────────────────────────

interface Event {
  eventId: string;          // fixed at build time, e.g. "EVT-2025-GATESYNC"
  name: string;
  date: string;             // YYYY-MM-DD
  guests: Guest[];          // exactly 20 items
}

interface Guest {
  ticketId: string;         // stable, unique per guest
  name: string;             // unique within event
}

// ── Runtime records ──────────────────────────────────────────────────────────

interface DeviceConfig {
  deviceId: string;         // UUID v4, generated on first launch
  gateName: string;         // 1-50 non-whitespace-only characters
}

interface CheckInRecord {
  recordId: string;         // UUID v4, primary key
  ticketId: string;         // FK → Guest.ticketId
  deviceId: string;
  gateName: string;
  eventId: string;
  timestamp: string;        // ISO 8601 UTC, e.g. "2025-07-10T18:30:00.000Z"
  duplicateFlag: boolean;   // set during Merge when same Ticket_ID, different Gate_Name
}

// ── Exchange structures ──────────────────────────────────────────────────────

interface ExchangePayload {
  eventId: string;
  totalFrames: number;
  frameIndex: number;       // 0-based
  records: CheckInRecord[];
}

interface MergeSummary {
  inserted: number;
  skipped: number;
}
```

### IndexedDB Schema — `gatesync_db` v1

| Object store | Key path | Auto-increment | Indexes |
|---|---|---|---|
| `device_config` | `deviceId` | false | — |
| `events` | `eventId` | false | — |
| `guests` | `ticketId` | false | `by_name` on `name` |
| `checkin_records` | `recordId` | false | `by_ticket` on `ticketId`, `by_duplicate` on `duplicateFlag` |

**`device_config`** holds a single row. The app always reads the one row by key; there is no need for a secondary index.

**`events`** holds one row (the bundled event). It is loaded once during initialisation and never modified.

**`guests`** holds 20 rows. The `by_name` index supports case-insensitive name search via a full cursor scan (IndexedDB does not support `LIKE`; the cursor iterates all 20 records, which is fast enough).

**`checkin_records`** is the main mutable store.
- `by_ticket` lets the app quickly look up whether a Ticket_ID is already checked in (used before confirming check-in and during Merge duplicate detection).
- `by_duplicate` lets the Duplicate Review screen retrieve only flagged records without scanning the full store.

### Database Upgrade Logic

```typescript
// openDB call with upgrade callback
openDB<GateSyncDB>('gatesync_db', 1, {
  upgrade(db) {
    const config = db.createObjectStore('device_config', { keyPath: 'deviceId' });

    db.createObjectStore('events', { keyPath: 'eventId' });

    const guests = db.createObjectStore('guests', { keyPath: 'ticketId' });
    guests.createIndex('by_name', 'name', { unique: false });

    const records = db.createObjectStore('checkin_records', { keyPath: 'recordId' });
    records.createIndex('by_ticket', 'ticketId', { unique: false });
    records.createIndex('by_duplicate', 'duplicateFlag', { unique: false });
  },
});
```

---

## Service Worker Caching Strategy

### Strategy: `injectManifest`

`vite-plugin-pwa` is configured with `strategies: 'injectManifest'` and a hand-written service worker at `src/sw.ts`. Vite replaces the placeholder `self.__WB_MANIFEST` with the full precache manifest (array of `{ url, revision }` objects) at build time.

```typescript
// src/sw.ts (simplified)
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope;

// Install: fetch and cache every asset; abort if any fails.
// Workbox throws and prevents activation if precaching fails.
precacheAndRoute(self.__WB_MANIFEST);

// Activate: remove caches for every prior version.
cleanupOutdatedCaches();

// Navigation fallback: serve index.html from cache for all document requests.
// Workbox registerRoute with NavigationRoute handles this automatically
// when precaching includes the app shell (index.html).
```

### Cache Versioning

Workbox appends a content hash to every cached URL. When a new build is deployed the manifest contains new revision strings. On activation the new SW calls `cleanupOutdatedCaches()`, which deletes every Workbox-managed cache whose name does not match the current precache cache name. At most two versions co-exist: the outgoing (still active in open tabs) and the incoming (waiting to activate).

### Install Failure Handling

Workbox's `precacheAndRoute` resolves only after all assets are fetched and stored. If any asset returns a network error or non-2xx response, the install event's promise rejects. The browser marks the SW installation as failed and the old SW (if any) remains active. The app detects the failed-install case by listening for `navigator.serviceWorker.register()` rejection and displays an error banner.

### Assets Precached

All files produced by Vite in `dist/`: `index.html`, all JS chunks (including `html5-qrcode` and `qrcode.react` bundles), all CSS, the web app manifest, and icon files. The bundled guest data (a JSON module imported at build time) is included as part of the JS bundle.

---

## Exchange Payload JSON Schema and QR Frame Splitting

### Exchange Payload Schema

```jsonc
{
  "eventId": "EVT-2025-GATESYNC",   // string — must match local Event_ID
  "totalFrames": 2,                  // integer ≥ 1
  "frameIndex": 0,                   // integer, 0-based, 0 ≤ frameIndex < totalFrames
  "records": [                       // array of Check-In_Records for this frame
    {
      "recordId": "uuid-v4",
      "ticketId": "TKT-001",
      "deviceId": "uuid-v4",
      "gateName": "Gate A",
      "eventId": "EVT-2025-GATESYNC",
      "timestamp": "2025-07-10T18:30:00.000Z",
      "duplicateFlag": false
    }
  ]
}
```

**Validation rules applied on import:**
- `eventId` present and matches local event ID.
- `totalFrames` is a positive integer.
- `frameIndex` is a non-negative integer less than `totalFrames`.
- `records` is an array (may be empty).
- Each record has all six required fields (`recordId`, `ticketId`, `deviceId`, `gateName`, `eventId`, `timestamp`) with the correct types.

### Frame Splitting Algorithm

```
FRAME_SIZE_LIMIT = 2953 bytes (QR version 40, error correction L, byte mode)

function splitIntoFrames(records: CheckInRecord[], eventId: string): string[] {
  if records is empty:
    return [JSON.stringify({ eventId, totalFrames: 1, frameIndex: 0, records: [] })]

  // Binary search for the largest batch that fits in one frame
  let frames: string[] = []
  let remaining = records[:]

  while remaining is not empty:
    // Find the largest prefix of `remaining` whose JSON frame fits ≤ 2953 bytes
    lo = 1, hi = remaining.length
    while lo < hi:
      mid = ceil((lo + hi + 1) / 2)
      candidate = JSON.stringify({
        eventId,
        totalFrames: PLACEHOLDER,   // will be patched after all slices known
        frameIndex: PLACEHOLDER,
        records: remaining[0..mid]
      })
      if byteLength(candidate) ≤ FRAME_SIZE_LIMIT:
        lo = mid
      else:
        hi = mid - 1
    slice = remaining[0..lo]
    frames.push(slice)
    remaining = remaining[lo..]

  // Patch totalFrames and frameIndex into each frame string
  total = frames.length
  return frames.map((slice, i) =>
    JSON.stringify({ eventId, totalFrames: total, frameIndex: i, records: slice })
  )
}
```

The byte length is computed with `new TextEncoder().encode(str).length` to correctly handle any multi-byte UTF-8 characters in guest names.

Since the first version has 20 guests and each `CheckInRecord` serialises to roughly 200–250 bytes, the worst case (~5 000 bytes for 20 records) produces at most 2 frames. The algorithm is general and handles any future expansion.

---

## Merge Algorithm

### Idempotent Insert by Record_ID

```
function merge(incoming: CheckInRecord[]): MergeSummary {
  inserted = 0
  skipped = 0

  open a readwrite transaction on 'checkin_records'

  for each record in incoming:
    existing = transaction.get('checkin_records', record.recordId)
    if existing is not null:
      skipped++
      continue

    // Duplicate detection: look for any existing record with the same
    // Ticket_ID but a different Gate_Name
    sameTicket = transaction.index('by_ticket').getAll(record.ticketId)
    differentGate = sameTicket.filter(r => r.gateName !== record.gateName)

    if differentGate is not empty:
      // Flag the incoming record
      record.duplicateFlag = true

      // Flag all existing records for the same ticket that aren't already flagged
      for each existing in differentGate:
        if not existing.duplicateFlag:
          existing.duplicateFlag = true
          transaction.put('checkin_records', existing)   // within same transaction

    transaction.put('checkin_records', record)
    inserted++

  await transaction.done   // commits atomically; aborts on error

  return { inserted, skipped }
}
```

**Idempotence guarantee**: A record is inserted only when its `recordId` is absent. Re-running the same merge skips every record that was already inserted. The attendance count after any number of merges with the same set equals the count after one merge.

**Atomicity guarantee**: The duplicate-flag updates and the new record insertion happen inside a single IndexedDB transaction. If the transaction aborts (e.g., disk quota exceeded), neither the flag updates nor the insertion persist — satisfying Requirement 11.5.

**Attendance count**: After each merge the app recomputes Attendance_Count by counting distinct `ticketId` values in the `checkin_records` store using the `by_ticket` index (one `getAllKeys` call deduplicates via a `Set`).

---

## QR Scan Libraries

### Scanning — `html5-qrcode`

[html5-qrcode](https://github.com/mebjas/html5-qrcode) wraps the ZXing decoding engine and exposes a `Html5Qrcode` class that accepts a DOM element ID, opens the rear camera on mobile, and fires a callback with the decoded string on each successful frame.

```typescript
import { Html5Qrcode } from 'html5-qrcode';

const scanner = new Html5Qrcode('qr-reader');

scanner.start(
  { facingMode: 'environment' },
  { fps: 10, qrbox: 250 },
  (decodedText) => handleDecoded(decodedText),
  (errorMessage) => { /* frame errors ignored */ }
).catch((err) => {
  if (err.name === 'NotAllowedError') onPermissionDenied();
  else onCameraUnavailable();
});
```

The library is installed as an npm dependency (`html5-qrcode`) and bundled by Vite. No runtime CDN fetch occurs.

### Generation — `qrcode.react`

[qrcode.react](https://github.com/zpao/qrcode.react) renders a QR code as an inline SVG from a string value.

```tsx
import { QRCodeSVG } from 'qrcode.react';

<QRCodeSVG
  value={frameJson}
  level="L"            // error correction L → maximum data capacity
  size={300}           // 300 CSS px; well above the 250 px minimum
/>
```

Both libraries are listed in `package.json` and are part of the Vite build, satisfying the offline bundling requirement.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Check-in record persistence round-trip

*For any* valid `CheckInRecord`, writing it to the Local_Store and then re-reading it by its `recordId` should return an equivalent record with all fields intact.

**Validates: Requirements 6.2, 6.3**

---

### Property 2: Merge idempotence

*For any* non-empty set of `CheckInRecord` values and any number of consecutive merges ≥ 1 using that same set, the Local_Store should contain the same set of distinct `recordId` values and the Attendance_Count should be the same after every merge.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 13.2**

---

### Property 3: Merge order independence

*For any* two disjoint subsets A and B of `CheckInRecord` values, merging A then B should produce the same Local_Store state as merging B then A.

**Validates: Requirements 10.4**

---

### Property 4: Event_ID mismatch rejection

*For any* `ExchangePayload` whose `eventId` does not equal the local Event_ID, the import operation should leave the Local_Store record count unchanged and return an error result.

**Validates: Requirements 9.3, 12.3, 13.3**

---

### Property 5: Duplicate_Flag correctness

*For any* two `CheckInRecord` values sharing the same `ticketId` but carrying different `gateName` values, after both records are present in the Local_Store both records should have `duplicateFlag` set to `true`.

**Validates: Requirements 11.1, 13.4**

---

### Property 6: QR frame splitting round-trip

*For any* array of `CheckInRecord` values, splitting into frames and then reassembling all frames should produce a payload whose `records` array equals the original array.

**Validates: Requirements 8.2, 8.3, 9.2**

---

### Property 7: Frame size invariant

*For any* array of `CheckInRecord` values, every frame produced by the splitting algorithm should have a UTF-8 byte length ≤ 2 953.

**Validates: Requirements 8.3**

---

### Property 8: Attendance_Count equals distinct tickets

*For any* Local_Store state, the value returned by the Attendance_Count derivation function should equal the size of the set of distinct `ticketId` values across all records in the store.

**Validates: Requirements 7.2, 10.3**

---

### Property 9: Guest name search containment

*For any* non-empty search string, every guest returned by the search function should have a `name` that contains the search string under case-insensitive comparison, and every guest whose name contains the string should appear in the results.

**Validates: Requirements 4.2**

---

## Error Handling

### Storage Errors
Any IndexedDB operation that throws is caught at the repository layer. The calling component receives a `Result<T, StorageError>` discriminated union. Write failures on check-in display an error message and do not advance to the success screen (Requirement 6.6). Merge failures abort the transaction, leaving the store unchanged.

### Service Worker Install Failure
If `workbox-precaching` rejects during SW install, the browser fires a `statechange` event on the `ServiceWorkerRegistration` with state `'redundant'`. The app's SW registration code detects this and shows a full-screen error banner instructing the user to reload with a network connection (Requirement 3.2).

### Camera / Permission Errors
`html5-qrcode`'s `start()` rejection is mapped to two cases:
- `NotAllowedError` → show camera-required explanation + manual entry field (Requirement 5.6).
- Any other error → auto-show manual entry field (Requirement 5.7).

### QR Import Validation Errors
Each validation failure in the import pipeline produces a typed error object with a `field` property naming the missing or invalid field, displayed verbatim to the volunteer (Requirements 9.3, 9.4, 12.4).

### File Import Validation Errors
File size is checked before parsing (max 10 MB). The JSON is then parsed inside a try/catch; structural validation runs the same schema checks as QR import (Requirement 12.3, 12.4).

### Bundled Data Missing
If `import eventData from './data/event.json'` resolves to an unexpected shape at runtime (e.g., a corrupt build), the app initialisation catches the parse failure and displays an error screen preventing further operation (Requirement 2.4).

---

## Testing Strategy

### Framework and Libraries

| Tool | Role |
|---|---|
| Vitest | Test runner |
| `@fast-check/vitest` | Integrates fast-check with Vitest's `test`/`it` API |
| `fast-check` | Arbitrary generators and property runner |
| `fake-indexeddb` | In-memory IndexedDB implementation for unit tests |
| `@testing-library/react` | Component rendering and user event simulation |
| `vitest-localstorage-mock` | localStorage mock (used for SW registration side effects) |

### Test File Structure

```
src/
  __tests__/
    unit/
      db.test.ts            — IndexedDB repository layer (fake-indexeddb)
      merge.test.ts         — Merge algorithm unit + property tests
      frameSplit.test.ts    — QR frame splitting property tests
      search.test.ts        — Guest name search property tests
      attendance.test.ts    — Attendance_Count derivation tests
    integration/
      checkin-flow.test.ts  — React component end-to-end via RTL
      fileImport.test.ts    — File import validation
    reports/
      manual-tests.md       — Written section for two-device tests (see below)
```

### Unit Tests

Unit tests cover specific examples and edge cases:
- Empty guest list produces Attendance_Count of 0.
- Cancelling the confirmation modal does not create a record.
- An Event_ID mismatch on file import returns an error without touching the store.
- Malformed JSON in a QR frame returns a typed validation error.
- Gate name containing only whitespace is rejected.
- A QR frame at exactly 2 953 bytes is accepted; one at 2 954 bytes triggers splitting.

### Property Tests (fast-check)

Each property test runs a minimum of 100 iterations. The test comment tags follow the format `Feature: gatesync, Property N: <text>`.

**Property 1 — Check-in record persistence round-trip**
```typescript
// Feature: gatesync, Property 1: check-in record persistence round-trip
test.prop([arbitraryCheckInRecord()])(
  'writing then reading a record returns an equivalent record',
  async (record) => {
    await db.put('checkin_records', record);
    const fetched = await db.get('checkin_records', record.recordId);
    expect(fetched).toEqual(record);
  }
);
```

**Property 2 — Merge idempotence**
```typescript
// Feature: gatesync, Property 2: merge idempotence
test.prop([fc.array(arbitraryCheckInRecord(), { minLength: 1 }), fc.integer({ min: 1, max: 5 })])(
  'merging the same set N times yields the same record count',
  async (records, n) => {
    for (let i = 0; i < n; i++) await merge(records);
    const count1 = await countRecords();
    await merge(records);
    const count2 = await countRecords();
    expect(count2).toEqual(count1);
  }
);
```

**Property 3 — Merge order independence**
```typescript
// Feature: gatesync, Property 3: merge order independence
test.prop([
  fc.array(arbitraryCheckInRecord(), { minLength: 1 }),
  fc.array(arbitraryCheckInRecord(), { minLength: 1 }),
])(
  'merging A then B equals merging B then A',
  async (a, b) => {
    // Ensure disjoint record IDs
    const bWithFreshIds = b.map(r => ({ ...r, recordId: fc.sample(fc.uuid(), 1)[0] }));
    await merge(a); await merge(bWithFreshIds);
    const stateAB = await getAllRecordIds();
    await resetDB();
    await merge(bWithFreshIds); await merge(a);
    const stateBA = await getAllRecordIds();
    expect(new Set(stateAB)).toEqual(new Set(stateBA));
  }
);
```

**Property 4 — Event_ID mismatch rejection**
```typescript
// Feature: gatesync, Property 4: event_id mismatch rejection
test.prop([
  fc.array(arbitraryCheckInRecord(), { minLength: 1 }),
  fc.string({ minLength: 1 }).filter(s => s !== LOCAL_EVENT_ID),
])(
  'payload with wrong eventId leaves store unchanged',
  async (records, wrongId) => {
    const before = await countRecords();
    const result = await importPayload({ eventId: wrongId, records });
    expect(result.ok).toBe(false);
    expect(await countRecords()).toEqual(before);
  }
);
```

**Property 5 — Duplicate_Flag correctness**
```typescript
// Feature: gatesync, Property 5: duplicate_flag correctness
test.prop([
  arbitraryCheckInRecord(),
  arbitraryCheckInRecord(),
])(
  'two records with same ticketId but different gateNames both get flagged',
  async (r1, r2) => {
    const sharedTicket = r1.ticketId;
    const rec1 = { ...r1, duplicateFlag: false };
    const rec2 = { ...r2, ticketId: sharedTicket, gateName: r1.gateName + '_B', duplicateFlag: false };
    await merge([rec1, rec2]);
    const stored = await db.getAll('checkin_records');
    const related = stored.filter(r => r.ticketId === sharedTicket);
    expect(related.every(r => r.duplicateFlag)).toBe(true);
  }
);
```

**Property 6 — QR frame splitting round-trip**
```typescript
// Feature: gatesync, Property 6: QR frame splitting round-trip
test.prop([fc.array(arbitraryCheckInRecord())])(
  'split then reassemble returns original records',
  (records) => {
    const frames = splitIntoFrames(records, LOCAL_EVENT_ID);
    const allParsed = frames.flatMap(f => JSON.parse(f).records as CheckInRecord[]);
    expect(allParsed).toEqual(records);
  }
);
```

**Property 7 — Frame size invariant**
```typescript
// Feature: gatesync, Property 7: frame size invariant
test.prop([fc.array(arbitraryCheckInRecord(), { minLength: 1 })])(
  'every frame is ≤ 2953 bytes',
  (records) => {
    const frames = splitIntoFrames(records, LOCAL_EVENT_ID);
    for (const frame of frames) {
      expect(new TextEncoder().encode(frame).length).toBeLessThanOrEqual(2953);
    }
  }
);
```

**Property 8 — Attendance_Count equals distinct tickets**
```typescript
// Feature: gatesync, Property 8: attendance count equals distinct tickets
test.prop([fc.array(arbitraryCheckInRecord())])(
  'attendance count equals number of distinct ticketIds',
  async (records) => {
    for (const r of records) await db.put('checkin_records', r);
    const count = await computeAttendanceCount();
    const distinct = new Set(records.map(r => r.ticketId)).size;
    expect(count).toEqual(distinct);
  }
);
```

**Property 9 — Guest name search containment**
```typescript
// Feature: gatesync, Property 9: guest name search containment
test.prop([fc.string({ minLength: 1 })])(
  'every result contains the search string (case-insensitive)',
  async (query) => {
    const results = await searchGuests(query);
    const lower = query.toLowerCase();
    expect(results.every(g => g.name.toLowerCase().includes(lower))).toBe(true);
  }
);
```

### Arbitrary Generators

```typescript
function arbitraryCheckInRecord(): fc.Arbitrary<CheckInRecord> {
  return fc.record({
    recordId: fc.uuid(),
    ticketId: fc.string({ minLength: 1, maxLength: 64 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
    deviceId: fc.uuid(),
    gateName: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    eventId: fc.constant(LOCAL_EVENT_ID),
    timestamp: fc.date().map(d => d.toISOString()),
    duplicateFlag: fc.boolean(),
  });
}
```

### Test Report Format

The Vitest run produces two outputs:

1. **Machine-readable**: `test-results/results.json` — Vitest's built-in JSON reporter output (`vitest --reporter=json --outputFile=test-results/results.json`). Contains each test suite, test name, status (`passed`/`failed`/`skipped`), duration, and any failure message with stack trace.

2. **Human-readable**: `test-results/report.md` — Generated by a small post-processing script (`scripts/generate-report.ts`) that reads `results.json` and writes a Markdown file in the following format:

```markdown
# GateSync Test Report
Generated: <ISO timestamp>

## Automated Tests

| Test | Status | Duration |
|---|---|---|
| db › writing then reading a record returns an equivalent record | ✅ PASS | 12 ms |
| merge › merging the same set N times yields the same record count | ✅ PASS | 340 ms |
| ... | | |

**Total: N passed, 0 failed**

---

## Manual Tests (Two-Device Scenarios)

The following checks cannot be run automatically and require two physical devices
each running GateSync on a local file server without an active internet connection.

### Manual Test M-1: QR Export / Import between two devices

**Purpose**: Verify that Device B can scan all QR frames exported by Device A and
that Device B's check-in records merge correctly into Device A's Local_Store.

**Steps**:
1. On Device A, check in guest "Alice Smith" (Ticket_ID: TKT-001).
2. On Device A, navigate to Exchange → Export. Note the number of QR frames displayed.
3. On Device B, navigate to Exchange → Import. Scan every QR frame shown on Device A.
4. After the last frame is scanned, verify that Device B displays a merge summary
   showing at least 1 record inserted.
5. On Device B, verify that the Attendance_Count has increased by 1.
6. **Pass criteria**: Device B shows TKT-001 in its record list with Gate_Name matching Device A.
7. **Fail criteria**: Any error message, incorrect record count, or missing record.

### Manual Test M-2: Full offline operation after first load

**Purpose**: Verify that the app loads and all core operations work with no network.

**Steps**:
1. Load the app on a device with a network connection. Confirm the service worker
   installs (browser DevTools → Application → Service Workers shows "activated and running").
2. Disconnect the device from all networks (enable Airplane Mode).
3. Close and reopen the browser tab.
4. Verify the app loads within 3 seconds showing the check-in screen.
5. Search for a guest by name. Confirm results appear.
6. Check in one guest by scanning their QR ticket.
7. Verify the Attendance_Count increments.
8. Navigate to Exchange → Export and confirm QR frames are displayed.
9. **Pass criteria**: All operations in steps 4–8 complete without network requests.
10. **Fail criteria**: Any screen shows a network error or fails to load.
```

The report generation script is run automatically as a Vitest `globalSetup` teardown hook so `report.md` is always up to date after each test run.
