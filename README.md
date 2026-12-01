# Live attendee and admin update

Start with [START_HERE.md](START_HERE.md) for the shared server, registration, QR tickets, and protected admin dashboard. [LIVE_UPDATE.md](LIVE_UPDATE.md) explains synchronization and validation. The original README below describes the separate offline demo.

# GateSync

Keep event check-in running when the internet disappears. Each gate stores check-ins locally, exchanges them by QR code or JSON file, and flags tickets used at different gates. No backend or account is required.

This is a working prototype using a bundled fictional event with 20 guest tickets. The original event ID is retained so earlier GateSync records remain compatible.

## Start on Windows

Extract the ZIP into a **new folder**. Open that folder in Kiro or VS Code, then use its terminal:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Your installed Node 26 works. Supported Node versions are 22.12+, 24, or 26+ as declared in `package.json`. On macOS/Linux use `npm` instead of `npm.cmd`.

Enter **Gate A** and search for Alice. Select the guest, confirm, and close the success dialog. Attendance should become 1. Selecting Alice again shows the original gate and timestamp and blocks another local admission. You can also enter `TKT-004` manually or use its QR code from Tickets.

## Offline mode

The development server does not install the offline service worker. To test offline loading, build and serve the production app:

```powershell
npm.cmd run build
npm.cmd run preview
```

Open the printed URL (normally `http://localhost:4173`). Wait for **Saved for offline use** before disconnecting. Reload, search and check in another guest, and navigate to QR exchange. All application scripts, the guest list and screens are precached. Records and gate identity are saved in IndexedDB.

Use HTTPS when deploying to phones: camera access and service workers require a secure context. `localhost` is suitable for testing on the same computer. A phone opening your laptop's plain HTTP LAN address cannot use all offline/camera capabilities.

## Two-gate demo

1. Open the same hosted HTTPS URL on two devices. On one laptop, Chrome and Edge (or separate browser profiles) can simulate two independent gates. Two tabs in one profile share storage and are **one device**.
2. Save Gate A on the first and Gate B on the second. Check Alice in independently on both. Check Clara in only at Gate B.
3. At Gate B, choose **Files → Download Records**. Transfer the JSON to Gate A and choose **Files → Select File to Import**. Attendance at Gate A becomes 2, and Review displays Alice's two gate records.
4. Import the same file again: 0 new, existing records skipped. Attendance stays 2.
5. For camera exchange, open **QR exchange → Export** at Gate B. At Gate A open **Import → Start camera**, then scan every numbered frame. Do not change the exporting device's records during one export. Use Reset collected frames before switching to another export.
6. Tickets provides all 20 printable QR tickets for testing admission scanning.

A QR snapshot has a unique transfer ID, bounded UTF-8 frames and consistent frame counts. Frames from different snapshots are rejected. Imported records are validated against the bundled event and guest list. A conflicting reused record ID aborts the whole import.

## Build and tests

```powershell
npm.cmd run test:run
npm.cmd run build
npm.cmd audit
```

`test:run` runs Vitest, React interaction tests, real IndexedDB operations in fake-indexeddb, and fast-check properties. It writes `report.md` and the ignored `test-results/vitest.json`. See `VALIDATION.md` for what was actually verified and what still needs real devices.

Optional browser automation is in `e2e/check-browser.cjs`. Install Playwright separately, install its Chromium browser, start `npm run preview`, then run `npm run test:e2e`. This script is included for reproducibility; its full two-context run was blocked by the build environment's browser-launch restrictions. Browser smoke checks were instead performed through an available browser.

## Hosting

Upload the **contents of `dist/`** to a static HTTPS host. Hash routes avoid server rewrite requirements. Serve `sw.js` with its normal JavaScript content type, without a permanent immutable cache header. The app is designed for the origin root. No API keys or environment variables are needed.

The ZIP includes a built `dist/` for convenience. Rebuild it whenever source changes. The source repo should exclude `node_modules/`, `dist/`, and generated caches using the supplied `.gitignore`.

## Limits

- Attendance is the number of unique tickets in this device's stored records, including imports. It is not a live global total.
- Offline gates cannot prevent the same ticket being admitted elsewhere before records are exchanged. Review makes those conflicts visible afterward; it does not delete evidence or automatically decide which admission was valid.
- Browser storage can be cleared or evicted. Export backup files during an event. Separate hosts, browser profiles and devices have separate data.
- Ticket QR codes and import files are not cryptographically signed. This demo assumes trusted volunteers and exchanges; it is not a production ticket-authentication system.
- Gate names are fixed after setup in this prototype. Clearing this site's storage resets both its gate configuration and local records. Export records before resetting.
- Camera interoperability, real two-device QR exchange and airplane-mode cold starts remain manual verification steps.

## Built with Kiro

Kiro produced the requirements, design and task breakdown in `.kiro/specs/gatesync/`, then scaffolded React/TypeScript/Vite, IndexedDB repositories, merge/frame algorithms and most initial screens. After Kiro credits ran low, ChatGPT/Codex completed and corrected the implementation, added tests and reports, and verified the build and browser flows. The original Kiro files and task metadata are preserved as development history; `COMPLETION.md` records the later work. The finished app does not require Kiro credits to run.

Libraries include React, React Router, idb, html5-qrcode, qrcode.react, Vite PWA/Workbox, Vitest, Testing Library and fast-check. Dependency licenses remain their respective owners' licenses. Project code is MIT licensed.
