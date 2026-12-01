# Live registration and entry

The attendee portal is `/#/` (also `/#/attendee`). The protected admin portal is `/#/admin`. The existing offline tools remain under `/#/checkin`, `/#/exchange`, `/#/files`, `/#/duplicates`, and `/#/tickets`.

The Node server serves the built frontend and JSON API from one origin. SQLite owns live registrations and check-ins. Each connected page reads its authorized state every second after the preceding request completes. This is automatic polling rather than WebSocket push. Disconnected devices show their last known state and reconnect automatically; offline live check-ins are never claimed as successful.

A camera scan and manual ticket entry use the same protected check-in endpoint. Its conditional SQL update admits a ticket only when it has no existing entry timestamp. Concurrent requests from different gates return the same original timestamp and preserve the first gate. Repeat scans display "Already checked in" and do not inflate totals.

Attendee recovery keys are stored as hashes in the database; the original key is returned only at registration. Ticket QR codes contain a random ticket ID, not personal details or the recovery key. A saved attendee credential can read only its own ticket. Roster reads and check-in writes require an HttpOnly, SameSite admin-session cookie. Admin sessions expire after 12 hours and on server restart. Use HTTPS and the secure-cookie setting when hosted. Keep `.env`, SQLite files and ticket recovery keys private.

Live records deliberately do not merge with the older offline demonstration dataset. Staff should use the live dashboard for registered attendees. Integrating offline admission later requires a reconciliation flow for conflicting admissions.

## Validation

- Production TypeScript/Vite build passed. All 28 frontend/import tests passed (including two new live UI tests).
- Node integration test: protected routes, registration validation, duplicate emails, ticket ownership, registration visibility, simultaneous admissions at two gates, unknown tickets, cross-origin writes, logout and database persistence after restart.
- Live UI integration tests use a shared mock API and camera callback to exercise registration and automatic attendee/admin status updates.
- Browser workflow script included in `e2e/live-browser.cjs`: separate attendee and admin sessions, registration, manual entry, automatic status updates, another gate, repeat admission, export, reload, disconnect/reconnect, ticket recovery, mobile width and logout.

Browser execution was blocked by the workspace's Chromium restrictions. The supported preview also failed to start. Therefore real-browser appearance, phone-camera scanning, and physical-device networking remain unverified here. Run the included browser script in an environment that supports Chromium, then test a physical phone with HTTPS.
