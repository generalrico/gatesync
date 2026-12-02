# GateSync motion update — 2 December 2026

## Install this update on your Windows laptop

1. Extract this ZIP into a new folder. Open the extracted `GateSync-share` folder.
2. Close the running GateSync development terminal with Ctrl+C.
3. Copy the **contents** of `GateSync-share` into your existing project folder:
   `C:\Users\USER\OneDrive\Desktop\updated GS\GateSync`
   Choose **Replace files in the destination**. Enable **View > Show > Hidden items**
   in File Explorer so `.kiro` is included.
4. Keep your existing `.env`, `.git`, `node_modules` and root `data` folder.
   Those private/local folders are not in this ZIP. Do not delete your project.
5. Open a terminal inside your original `GateSync` folder and run:

   ```powershell
   npm.cmd run dev
   ```

6. Open the Local URL printed by Vite. Use Ctrl+Shift+R to refresh.
   If port 3001 is occupied, stop the earlier GateSync terminal with Ctrl+C.
   If you closed that terminal, inspect the listener before stopping a process:

   ```powershell
   Get-NetTCPConnection -LocalPort 3001 -State Listen | Select-Object OwningProcess
   Get-Process -Id THE_PROCESS_ID
   ```

   After confirming that PID belongs to the earlier GateSync Node process:

   ```powershell
   Stop-Process -Id THE_PROCESS_ID
   npm.cmd run dev
   ```

## What changed

- Nine-second illustrated gateway loop: a ticket approaches, gates open, ticket
  passes through an amber trail, gates close and the scene resets.
- Drifting violet light and small fireflies on the homepage. A Pause animation
  control stops the decorative scene. The scene also pauses when hidden/offscreen;
  reduced-motion preferences show a static open gateway instead.
- Buttons lift, glow and sweep on hover, compress on press, and retain clear
  keyboard focus. Event/feature cards lift and follow fine-pointer movement with
  a restrained spotlight. Touch devices skip pointer tracking.
- Short entrances for cards/forms, animated progress changes, a single success
  gate opening, duplicate emphasis and a brief highlight for new feed rows.
- Clipboard confirmation now appears only after the browser actually copies the
  link. Failures show a manual-copy message.
- Actual ticket QR codes remain static, black on white.

No package dependencies, backend, database schema, API or authentication changes.
The uploaded `.kiro` history and earlier screens are retained.

## Validation

- `npm run test:server`: 17 passed.
- `npm run test:run`: 40 passed (37 existing, 3 new).
- `npm run build`: passed; existing PWA deprecation warning remains non-blocking.
- Real Neon integration tests were not run: no database credentials were supplied.
- Browser visual QA could not run because the managed preview timed out. Review
  the homepage, dashboard, event form and check-in screen locally on your laptop
  and phone before publishing.

## Publish after reviewing

From your original project folder:

```powershell
npm.cmd run build
git status
git add src .kiro MOTION_UPDATE.md report.md
git diff --cached --stat
git commit -m "Add GateSync gateway animation and interactive motion"
git push
```

Your existing Render service can then deploy the commit. Do not add `.env` or
credentials to Git. This update has not been pushed or deployed for you.
