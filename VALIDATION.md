> Live attendee/admin update: see START_HERE.md and LIVE_UPDATE.md. The notes below describe the earlier offline demo.

# GateSync validation

Verified on 19 November 2026 in the build environment.

## Automated checks

- `npm run test:run`: 26 tests pass. The generated report.md lists every case.
- Tests exercise persisted check-ins, concurrent local admission protection, unique attendance, merge idempotence, cross-gate flags, order-independent results, atomic rollback on record-ID conflicts, wrong-event/unknown-ticket rejection, bounded Unicode QR frames, repeated frame scans, missing frames, mixed snapshots, and confirmation cancel/manual entry/repeat check-in UI behavior.
- `npm run build`: production compilation and service-worker precaching succeed.
- `npm audit`: 0 known vulnerabilities after dependency updates and explicit glob/minimatch overrides, at the time checked. This is a point-in-time dependency report.

## Browser smoke checks actually performed

Through a browser against the production build:

- Created Gate A and saw the offline-cache-ready status.
- Checked in Alice through search and confirmation.
- Selected Alice again: original gate/time shown, repeat confirmation disabled.
- Checked in David by entering TKT-004 manually.
- Opened QR export and saw a rendered frame.
- Imported a synthetic Gate B file containing Alice and Clara: 2 records inserted.
- Reimported the same file: 0 new, 2 skipped.
- Opened Review: Alice's Gate A and Gate B records both displayed.
- Reloaded the page: review and stored attendance persisted; attendance showed 3 unique guests across 4 records.

## Still to verify manually

- Actual camera scanning of printed/displayed tickets on target devices.
- All frames exchanged between two physical devices, including camera denial and re-enabling permission.
- Production cold reload and check-in in airplane mode, after the offline-ready status.
- Phone-sized layout on target hardware and install-to-home-screen behavior.
- Long shift operation, storage quota failure behavior, and installed-app updates across releases.

The included Playwright browser regression script was not completed automatically: Chromium launch was blocked by the environment's socket restrictions. Its two-browser-context/offline checks must not be described as passed.
