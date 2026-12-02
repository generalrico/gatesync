# GateSync automated test report

Generated: 2026-12-02T08:59:14.118Z

Tests: 40 passed, 0 failed, 0 pending.

| Test | Result |
| --- | --- |
| AuthPage — signup renders signup form with role toggle | passed |
| AuthPage — signup submits signup and navigates to ticket dashboard on success | passed |
| AuthPage — signup shows error on signup failure | passed |
| AuthPage — login renders login form without name field | passed |
| AuthPage — login shows error on wrong credentials | passed |
| Registration link preservation login page passes redirect param through to the signup link | passed |
| Registration link preservation after login navigates to redirect path | passed |
| AuthContext reports user as null when not authenticated | passed |
| AuthContext reports logged-in user from /api/auth/me | passed |
| StaffCheckinPage — manual ticket entry typing then clearing a ticket ID without submitting makes no checkin call | passed |
| StaffCheckinPage — manual ticket entry checks in a valid ticket once; second submission shows Already checked in | passed |
| StaffCheckinPage — manual ticket entry shows an error and no success result when the ticket is unknown | passed |
| Persistent check-in and merge persists records, deduplicates imports, and counts unique tickets | passed |
| Persistent check-in and merge preserves both gates, flags all observations and keeps one attendance per ticket | passed |
| Persistent check-in and merge serializes concurrent local check-ins so one ticket cannot be admitted twice | passed |
| Persistent check-in and merge does not flag different observations from one gate | passed |
| Persistent check-in and merge rolls back the whole batch on a conflicting existing record ID | passed |
| Persistent check-in and merge rejects invalid incoming records before any write | passed |
| Persistent check-in and merge is idempotent for arbitrary valid batches | passed |
| Persistent check-in and merge converges regardless of cross-gate import order | passed |
| QR exchange integrity round trips arbitrary batches within the byte budget even with Unicode gate names | passed |
| QR exchange integrity waits for all frames and ignores repeated scans | passed |
| QR exchange integrity rejects mixed exports and clears the partial collection | passed |
| QR exchange integrity rejects oversize records instead of generating an unreadable frame | passed |
| Import validation accepts a complete legacy file export | passed |
| Import validation rejects malformed input {"eventId":"other"} | passed |
| Import validation rejects malformed input {"totalFrames":0} | passed |
| Import validation rejects malformed input {"frameIndex":1} | passed |
| Import validation rejects malformed input {"records":null} | passed |
| Import validation rejects malformed input {"records":[{"recordId":"a","ticketId":"TKT-999","gateName":"Gate A","deviceId":"device-Gate A","eventId":"EVT-2025-GATESYNC","timestamp":"2026-11-19T12:00:00.000Z","duplicateFlag":false}]} | passed |
| Import validation rejects malformed input {"records":[{"recordId":"a","ticketId":"TKT-001","gateName":"Gate A","deviceId":"device-Gate A","eventId":"other","timestamp":"2026-11-19T12:00:00.000Z","duplicateFlag":false}]} | passed |
| Import validation rejects malformed input {"records":[{"recordId":"a","ticketId":"TKT-001","gateName":"Gate A","deviceId":"device-Gate A","eventId":"EVT-2025-GATESYNC","timestamp":"yesterday","duplicateFlag":false}]} | passed |
| Import validation rejects malformed input {"records":[{"recordId":"a","ticketId":"TKT-001","gateName":"","deviceId":"device-Gate A","eventId":"EVT-2025-GATESYNC","timestamp":"2026-11-19T12:00:00.000Z","duplicateFlag":false}]} | passed |
| Import validation rejects malformed input {"records":[{"recordId":"a","ticketId":"TKT-001","gateName":"Gate A","deviceId":"device-Gate A","eventId":"EVT-2025-GATESYNC","timestamp":"2026-11-19T12:00:00.000Z","duplicateFlag":"false"}]} | passed |
| Import validation rejects multi-frame data without a snapshot identity | passed |
| registers an attendee, shows them in admin, and updates the ticket after a camera callback | passed |
| shows a disconnection and recovers an existing ticket on the next automatic refresh | passed |
| pauses when offscreen or hidden, honours reduced motion, and releases observers | passed |
| shows Copied only after the clipboard write succeeds | passed |
| reports clipboard failure without claiming the link was copied | passed |

This report covers automated data integrity tests. Browser smoke checks and physical-device checks are documented in VALIDATION.md.
