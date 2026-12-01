# Implementation Plan: GateSync

## Overview

Implement GateSync as a React 18 + TypeScript + Vite PWA with IndexedDB persistence, Workbox service-worker offline support, QR-based record exchange, file-based fallback exchange, and a property-based test suite using Vitest + fast-check.

Tasks are ordered so that each step compiles and runs against the previous one. Infrastructure and types come first, then data persistence, then UI screens, then the exchange and merge features, and finally the test reporting pipeline.

---

## Tasks

- [x] 1. Verify prerequisites and scaffold the project
  - [x] 1.1 Verify Node.js ≥ 18 and npm ≥ 9 are installed
    - Run `node --version` and `npm --version`; fail fast with a clear message if either is absent or below the minimum
    - _Requirements: 3.1 (Vite + Workbox toolchain requires Node ≥ 18)_

  - [x] 1.2 Scaffold the Vite + React + TypeScript project
    - Run `npm create vite@latest gatesync -- --template react-ts` (or equivalent) inside the workspace
    - Install core runtime dependencies: `react-router-dom`, `idb`, `qrcode.react`, `html5-qrcode`
    - Install dev dependencies: `vite-plugin-pwa`, `workbox-precaching`, `workbox-routing`
    - Install test dependencies: `vitest`, `@vitest/coverage-v8`, `@testing-library/react`, `@testing-library/user-event`, `fake-indexeddb`, `fast-check`, `@fast-check/vitest`
    - Confirm `npm run build` exits 0
    - _Requirements: 2.1 (bundled event data), 3.1 (all assets in Vite build)_

  - [x] 1.3 Configure TypeScript strict mode and path aliases
    - Set `"strict": true` in `tsconfig.json`; add `@/` alias for `src/`
    - _Requirements: (supports all subsequent implementation)_

- [x] 2. Define core TypeScript types and the IndexedDB schema
  - [x] 2.1 Create `src/types.ts` with all shared interfaces
    - Declare `Event`, `Guest`, `DeviceConfig`, `CheckInRecord`, `ExchangePayload`, `MergeSummary`
    - Add `GateSyncDB` typed interface for `idb` `openDB`
    - _Requirements: 1.1, 2.1, 2.2, 6.2, 8.2_
    - _Design: Data Models → TypeScript Types_

  - [x] 2.2 Create `src/db.ts` — database initialisation and repository layer
    - Implement `openDB` call with version-1 upgrade creating all four object stores and indexes (`device_config`, `events`, `guests`, `checkin_records`) exactly as specified
    - Export typed `getDB()` singleton helper
    - _Requirements: 1.1, 1.6, 2.3, 6.3_
    - _Design: IndexedDB Schema_

  - [ ]* 2.3 Write property test: check-in record persistence round-trip (Property 1)
    - **Property 1: Check-in record persistence round-trip**
    - Use `fake-indexeddb` to open an in-memory `gatesync_db`; for any generated `CheckInRecord` write it then read it back and assert deep equality
    - **Validates: Requirements 6.2, 6.3, 13.1**
    - _Design: Correctness Properties → Property 1_

- [x] 3. Implement device configuration persistence
  - [x] 3.1 Create `src/repositories/deviceConfigRepo.ts`
    - `getDeviceConfig(): Promise<DeviceConfig | undefined>`
    - `saveDeviceConfig(config: DeviceConfig): Promise<void>`
    - Generate UUID v4 via `crypto.randomUUID()` when creating a new config
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6_
    - _Design: Data Models → DeviceConfig_

  - [ ]* 3.2 Write unit tests for device config repository
    - Verify that saving then reading returns the same value; verify UUID v4 format; verify whitespace-only gate names are rejected at the validation layer
    - _Requirements: 1.1, 1.3, 1.6_

- [x] 4. Bundle and load event and guest data
  - [x] 4.1 Create `src/data/event.json` — bundled fixture with one event and 20 guests
    - `eventId: "EVT-2025-GATESYNC"`, event name, date in YYYY-MM-DD, and exactly 20 `Guest` objects each with a unique `name` and `ticketId`
    - _Requirements: 2.1, 2.2_

  - [x] 4.2 Create `src/repositories/eventRepo.ts`
    - `initEventData(): Promise<void>` — if `events` store is empty, write the bundled event and all 20 guests; catch parse failures and throw a typed `BundleDataError`
    - `getEvent(): Promise<Event>`
    - `getAllGuests(): Promise<Guest[]>`
    - _Requirements: 2.3, 2.4, 2.5_
    - _Design: Database Upgrade Logic_

  - [ ]* 4.3 Write unit tests for event repository
    - Verify that calling `initEventData` twice leaves exactly one event and 20 guests; verify `BundleDataError` on corrupt input
    - _Requirements: 2.3, 2.4_

- [x] 5. Implement the check-in records repository
  - [x] 5.1 Create `src/repositories/checkInRepo.ts`
    - `saveRecord(record: CheckInRecord): Promise<void>`
    - `getRecord(recordId: string): Promise<CheckInRecord | undefined>`
    - `getAllRecords(): Promise<CheckInRecord[]>`
    - `countDistinctTickets(): Promise<number>` — uses `by_ticket` index to deduplicate
    - `getFlaggedRecords(): Promise<CheckInRecord[]>` — uses `by_duplicate` index
    - Wrap every write in a transaction; propagate `StorageError` on failure
    - _Requirements: 6.2, 6.3, 6.6, 7.2, 11.2_
    - _Design: IndexedDB Schema, Error Handling → Storage Errors_

  - [ ]* 5.2 Write property test: attendance count equals distinct tickets (Property 8)
    - **Property 8: Attendance_Count equals distinct tickets**
    - For any array of `CheckInRecord` values written to `fake-indexeddb`, assert `countDistinctTickets()` equals `new Set(records.map(r => r.ticketId)).size`
    - **Validates: Requirements 7.2, 10.3**
    - _Design: Correctness Properties → Property 8_

- [x] 6. Implement guest search
  - [x] 6.1 Create `src/repositories/guestSearchRepo.ts`
    - `searchGuests(query: string): Promise<Guest[]>` �� cursor-scans the `by_name` index, filters case-insensitively, returns up to 50 results
    - _Requirements: 4.2, 4.3, 4.5_
    - _Design: IndexedDB Schema → `guests` store_

  - [ ]* 6.2 Write property test: guest name search containment (Property 9)
    - **Property 9: Guest name search containment**
    - Seed the guests store with the 20 bundled guests; for any non-empty query string, assert every result contains the query (case-insensitive) and no matching guest is absent
    - **Validates: Requirements 4.2**
    - _Design: Correctness Properties → Property 9_

- [x] 7. Checkpoint — core data layer complete
  - Ensure all tests pass with `npx vitest --run`; fix any failures before continuing.

- [x] 8. Implement the merge algorithm
  - [x] 8.1 Create `src/merge.ts`
    - `merge(incoming: CheckInRecord[]): Promise<MergeSummary>`
    - Open a single `readwrite` transaction on `checkin_records`
    - Skip records whose `recordId` already exists (idempotent insert)
    - Detect duplicates via `by_ticket` index: flag both the existing record(s) and the incoming record when `gateName` differs
    - Return `{ inserted, skipped }`
    - Abort on transaction failure (satisfies atomicity requirement)
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 11.1, 11.5_
    - _Design: Merge Algorithm_

  - [ ]* 8.2 Write property test: merge idempotence (Property 2)
    - **Property 2: Merge idempotence**
    - For any non-empty record array and repeat count 1–5, assert record count is the same after the Nth merge as after the first
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 13.2**
    - _Design: Correctness Properties → Property 2_

  - [ ]* 8.3 Write property test: merge order independence (Property 3)
    - **Property 3: Merge order independence**
    - For any two disjoint record arrays A and B, assert merging A→B yields the same record ID set as B→A
    - **Validates: Requirements 10.4**
    - _Design: Correctness Properties → Property 3_

  - [ ]* 8.4 Write property test: duplicate flag correctness (Property 5)
    - **Property 5: Duplicate_Flag correctness**
    - For any two records sharing `ticketId` but differing in `gateName`, after merge both records must have `duplicateFlag === true`
    - **Validates: Requirements 11.1, 11.5, 13.4**
    - _Design: Correctness Properties → Property 5_

  - [ ]* 8.5 Write unit tests for merge edge cases
    - Zero-record input returns `{ inserted: 0, skipped: 0 }` without touching the store
    - Event_ID mismatch in a record does not prevent insertion (mismatch is validated at import layer, not merge)
    - _Requirements: 10.6_

- [x] 9. Implement QR frame splitting and reassembly
  - [x] 9.1 Create `src/frameSplit.ts`
    - `splitIntoFrames(records: CheckInRecord[], eventId: string): string[]` — binary-search approach; `TextEncoder` byte-length check; `FRAME_SIZE_LIMIT = 2953`
    - `reassembleFrames(frameJsons: string[]): CheckInRecord[]` — parse all frames, sort by `frameIndex`, concat `records` arrays
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.6, 9.2_
    - _Design: Exchange Payload JSON Schema and QR Frame Splitting_

  - [ ]* 9.2 Write property test: QR frame splitting round-trip (Property 6)
    - **Property 6: QR frame splitting round-trip**
    - For any array of `CheckInRecord` values, `reassembleFrames(splitIntoFrames(records, eventId))` must deep-equal the original array
    - **Validates: Requirements 8.2, 8.3, 9.2**
    - _Design: Correctness Properties → Property 6_

  - [ ]* 9.3 Write property test: frame size invariant (Property 7)
    - **Property 7: Frame size invariant**
    - For any non-empty record array, every frame string's UTF-8 byte length must be ≤ 2953
    - **Validates: Requirements 8.3**
    - _Design: Correctness Properties → Property 7_

  - [ ]* 9.4 Write unit tests for frame splitting edge cases
    - Empty record list produces exactly one frame
    - Payload at exactly 2 953 bytes is not split; payload at 2 954 bytes is split into two
    - _Requirements: 8.3_

- [x] 10. Checkpoint — algorithms complete
  - Ensure all tests pass with `npx vitest --run`; fix any failures before continuing.

- [x] 11. Implement import validation
  - [x] 11.1 Create `src/importValidation.ts`
    - `validatePayload(raw: unknown, localEventId: string): Result<ExchangePayload, ValidationError>`
    - Check: `eventId` present and matches local; `totalFrames` positive integer; `frameIndex` valid; `records` array; each record has all six required fields with correct types
    - Return typed `ValidationError` with a `field` property on failure
    - _Requirements: 9.3, 9.4, 12.3, 12.4_
    - _Design: Exchange Payload JSON Schema → Validation rules_

  - [ ]* 11.2 Write property test: Event_ID mismatch rejection (Property 4)
    - **Property 4: Event_ID mismatch rejection**
    - For any non-empty record array and any string that is not `LOCAL_EVENT_ID`, `validatePayload` must return an error and the store must remain unchanged
    - **Validates: Requirements 9.3, 12.3, 13.3**
    - _Design: Correctness Properties → Property 4_

  - [ ]* 11.3 Write unit tests for import validation
    - Malformed JSON produces a typed error naming the failing field
    - File size > 10 MB is rejected before parsing
    - _Requirements: 9.4, 12.4_

- [x] 12. Set up React application shell and routing
  - [x] 12.1 Create `src/App.tsx` with `react-router-dom` routes
    - Define routes: `/setup`, `/checkin`, `/exchange`, `/files`, `/duplicates`
    - Redirect to `/setup` when `DeviceConfig` is absent; otherwise redirect to `/checkin`
    - _Requirements: 1.4, 1.5_
    - _Design: Routing table_

  - [x] 12.2 Create `src/context/AppContext.tsx`
    - `AppState`: `deviceConfig`, `event`, `attendanceCount`
    - `useReducer`-backed context; every dispatch that mutates state also persists to IndexedDB
    - Export `useAppContext()` hook and `AppProvider`
    - _Requirements: 1.4, 7.1, 7.3_
    - _Design: Architecture → React SPA_

- [x] 13. Implement SetupScreen
  - [x] 13.1 Create `src/screens/SetupScreen.tsx`
    - Gate-name text field, submit button
    - Reject empty or whitespace-only names with inline error (Requirement 1.3)
    - On valid submit: generate `deviceId`, persist `DeviceConfig`, dispatch to context, navigate to `/checkin`
    - _Requirements: 1.1, 1.2, 1.3_
    - _Design: SetupScreen component interface_

  - [ ]* 13.2 Write unit tests for SetupScreen
    - Whitespace-only name shows validation error and does not navigate
    - Valid name persists config and navigates to `/checkin`
    - _Requirements: 1.2, 1.3_

- [x] 14. Implement CheckInScreen — search flow
  - [x] 14.1 Create `src/screens/CheckInScreen.tsx` with `GuestSearchPanel`
    - Text input that calls `searchGuests` on each keystroke (≥ 1 char)
    - Display result list; show "no matching guest" message on empty results
    - On guest selection, open `ConfirmationModal`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
    - _Design: GuestSearchPanel component interface_

  - [x] 14.2 Create `src/components/AttendanceWidget.tsx`
    - Display `attendanceCount` from context with the device-only notice
    - Updates within 1 second of a new record being saved (context dispatch triggers re-render)
    - _Requirements: 7.1, 7.3, 7.4, 7.5_
    - _Design: AttendanceWidget component interface_

  - [x] 14.3 Create `src/components/ConfirmationModal.tsx`
    - Show guest name and ticket ID
    - If `existingRecord` is non-null, display duplicate warning with gate name and timestamp
    - Confirm button calls `onConfirm`; cancel calls `onCancel` and discards state
    - Persist record on confirm; show success or error message per result
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
    - _Design: ConfirmationModal component interface_

  - [ ]* 14.4 Write unit tests for CheckInScreen
    - Cancelling modal does not create a record
    - Successful confirm increments attendance count in context
    - Storage write failure shows error and does not advance to success screen
    - _Requirements: 6.5, 6.6, 6.7_

- [x] 15. Implement QR scan flow
  - [x] 15.1 Create `src/components/QRScanPanel.tsx`
    - Mount `Html5Qrcode` on a `div#qr-reader`; call `start({ facingMode: 'environment' }, { fps: 10, qrbox: 250 }, ...)`
    - On decode: validate Ticket_ID format (1–64 alphanumeric) then look up guest; handle not-found and already-checked-in cases with error messages
    - On `NotAllowedError`: show camera-required message + `ManualEntryFallback`
    - On any other init error: auto-show `ManualEntryFallback`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_
    - _Design: QR Scan Libraries → `html5-qrcode`_

  - [x] 15.2 Create `src/components/ManualEntryFallback.tsx`
    - Text input + submit; validate 1–64 alphanumeric characters; treat valid submission identically to a successful QR scan
    - _Requirements: 5.6, 5.7, 5.8_
    - _Design: ManualEntryFallback component interface_

  - [ ]* 15.3 Write unit tests for QR scan and manual entry
    - Non-alphanumeric ticket ID shows validation error
    - Unknown ticket ID shows "not recognised" error
    - Already-checked-in ticket shows "already checked in" error and does not open modal
    - _Requirements: 5.3, 5.4, 5.5, 5.8_

- [x] 16. Checkpoint — check-in flow complete
  - Ensure all tests pass with `npx vitest --run`; fix any failures before continuing.

- [x] 17. Implement QR export screen
  - [x] 17.1 Create `src/screens/ExchangeScreen.tsx` with `ExportPanel`
    - Load all records from `checkInRepo`; call `splitIntoFrames`; render `QRCodeSVG` at 300 px with level `"L"`
    - Show frame counter (e.g. "Frame 2 / 4") and prev/next controls; wrap at boundaries
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
    - _Design: ExportPanel component interface, QR Generation_

- [x] 18. Implement QR import screen
  - [x] 18.1 Create `src/components/ImportPanel.tsx`
    - Mount `Html5Qrcode` for frame scanning; call `validatePayload` on each decoded frame
    - Reject `eventId` mismatches with error + session reset
    - Deduplicate frames silently; display collected/total counter
    - When all frames collected, call `merge`; display `MergeSummary`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 10.5_
    - _Design: ImportPanel component interface_

  - [ ]* 18.2 Write unit tests for ImportPanel
    - Event_ID mismatch resets session and shows error
    - Duplicate frame is silently skipped; counter unchanged
    - All-frames-collected triggers merge and shows summary
    - _Requirements: 9.3, 9.5, 9.6_

- [x] 19. Implement file export and import
  - [x] 19.1 Create `src/screens/FileExchangeScreen.tsx` with `FileExportButton` and `FileImportButton`
    - Export: serialise all records to JSON; construct filename `gatesync-{eventId}-{utcTimestamp}.json`; trigger `URL.createObjectURL` download
    - Import: `<input type="file">` capped at 10 MB; read as text; call `validatePayload` then `merge`; show summary or validation error
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_
    - _Design: FileExchangeScreen, Error Handling → File Import Validation Errors_

  - [ ]* 19.2 Write unit tests for file import
    - File > 10 MB is rejected before parsing
    - Event_ID mismatch shows error and leaves store unchanged
    - Malformed JSON shows field-level validation error
    - _Requirements: 12.2, 12.3, 12.4_

- [ ] 20. Implement DuplicateReviewScreen
  - [ ] 20.1 Create `src/screens/DuplicateReviewScreen.tsx`
    - Load flagged records via `getFlaggedRecords()`; group by `ticketId`
    - Each group shows ticket ID, gate name, and UTC timestamp for every record in the group
    - Show "no conflicts found" message when list is empty
    - _Requirements: 11.2, 11.3, 11.4_
    - _Design: DuplicateReviewScreen_

- [ ] 21. Configure the service worker
  - [ ] 21.1 Create `src/sw.ts` and configure `vite-plugin-pwa` in `vite.config.ts`
    - Use `strategies: 'injectManifest'`; call `precacheAndRoute(self.__WB_MANIFEST)` and `cleanupOutdatedCaches()`
    - Configure `vite-plugin-pwa` with `registerType: 'autoUpdate'` and `injectRegister: 'auto'`
    - In `src/main.tsx`, register the SW and listen for the `redundant` state event; display a full-screen error banner if install fails
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
    - _Design: Service Worker Caching Strategy_

  - [ ]* 21.2 Write unit tests for SW registration error handling
    - Simulate a `statechange` event with `state = 'redundant'`; assert the error banner is rendered
    - _Requirements: 3.2_

- [~] 22. Checkpoint — all screens and service worker complete
  - Ensure all tests pass with `npx vitest --run`; fix any failures before continuing.

- [ ] 23. Implement the test report pipeline
  - [~] 23.1 Configure Vitest JSON reporter output
    - In `vitest.config.ts`, add `reporters: ['default', 'json']` and `outputFile: 'test-results/results.json'`
    - _Requirements: 13.5_
    - _Design: Testing Strategy → Test Report Format_

  - [~] 23.2 Create `scripts/generate-report.ts`
    - Read `test-results/results.json`; write `test-results/report.md` with the Markdown table of automated tests (name, status ✅/❌, duration)
    - Append the static Manual Tests section with M-1 (QR Export/Import between two devices) and M-2 (Full offline operation) exactly as specified in the design
    - Register the script as a Vitest `globalTeardown` in `vitest.config.ts`
    - _Requirements: 13.5, 13.6, 13.7_
    - _Design: Test Report Format_

  - [ ]* 23.3 Write unit tests for the report generator
    - Given a minimal `results.json` fixture, assert `report.md` contains the expected table rows and the manual-test section headings
    - _Requirements: 13.5, 13.6_

- [~] 24. Final checkpoint — full suite passes
  - Run `npx vitest --run --reporter=json --outputFile=test-results/results.json` and confirm all tests pass
  - Run `npx vite build` and confirm the build exits 0
  - Confirm `test-results/report.md` has been generated with all automated checks listed and the manual-test section present
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements and design sections for traceability
- Checkpoints at tasks 7, 10, 16, 22, and 24 keep partial implementations runnable
- Property tests (Properties 1–9) validate universal correctness invariants; unit tests cover specific examples and edge cases
- `fake-indexeddb` is used in all repository tests so they run in Node without a browser
- The service worker cannot be fully exercised in Vitest unit tests; manual tests M-1 and M-2 cover two-device and offline scenarios

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3", "3.1", "4.1"] },
    { "id": 4, "tasks": ["3.2", "4.2"] },
    { "id": 5, "tasks": ["4.3", "5.1"] },
    { "id": 6, "tasks": ["5.2", "6.1"] },
    { "id": 7, "tasks": ["6.2", "8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3", "8.4", "8.5", "9.1", "11.1"] },
    { "id": 9, "tasks": ["9.2", "9.3", "9.4", "11.2", "11.3", "12.1"] },
    { "id": 10, "tasks": ["12.2", "13.1"] },
    { "id": 11, "tasks": ["13.2", "14.1"] },
    { "id": 12, "tasks": ["14.2", "14.3", "15.1"] },
    { "id": 13, "tasks": ["14.4", "15.2"] },
    { "id": 14, "tasks": ["15.3", "17.1"] },
    { "id": 15, "tasks": ["18.1"] },
    { "id": 16, "tasks": ["18.2", "19.1"] },
    { "id": 17, "tasks": ["19.2", "20.1", "21.1"] },
    { "id": 18, "tasks": ["21.2"] },
    { "id": 19, "tasks": ["23.1"] },
    { "id": 20, "tasks": ["23.2"] },
    { "id": 21, "tasks": ["23.3"] }
  ]
}
```
