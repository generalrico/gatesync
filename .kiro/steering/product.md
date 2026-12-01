# GateSync — Product overview

GateSync is an online event registration and check-in platform.

## User roles

- **Organiser** — creates and manages events, invites gate staff, views registrations.
- **Attendee** — registers for events via a shareable link, receives a QR ticket, presents it at the gate.
- **Gate staff** — accepts an invitation from an organiser, uses the check-in screen to admit guests.

## Core flows

### Account creation
Users sign up with name, email, password and a role choice ("Organise an event" / "Attend an event").
Passwords are stored as PBKDF2 salted hashes. Sessions use HttpOnly cookies.

### Organiser dashboard
- Create, edit and list events (title, description, date, time, venue, capacity, registration open/closed).
- Each event has a shareable registration link: `/register/:eventId`.
- Manage page shows registrations, check-in counts and remaining capacity.
- Create and revoke staff invitation links (expire after 7 days).

### Event registration
- Visiting `/register/:eventId` shows event details and a register button.
- Unauthenticated visitors are directed to sign up or log in; the event link is preserved through auth.
- Duplicate registration per account+event is blocked. Capacity is enforced atomically in SQLite.
- After registration, the attendee receives a unique QR ticket and readable ticket ID.

### Gate staff
- Staff invitation links: `/invite/:token`. Must be authenticated to accept.
- Invitations expire and can be revoked. Arbitrary users cannot gain access by guessing an event ID.
- Staff access is limited to the invited event.

### Check-in
- Staff select their gate name on the check-in screen.
- Support: camera QR scan, manual ticket ID entry.
- Server verifies the ticket belongs to the event and uses an atomic SQL UPDATE to prevent simultaneous double admission.
- Result shows guest name and ticket status. "Already checked in" with original time and gate on repeated attempts.

### Live updates
- Server-sent events (SSE) stream: `/api/events/:eventId/stream`.
- Organiser manage page and check-in screens update automatically when registrations or check-ins occur.
- Attendee ticket status updates live.
- Disconnection state is shown to the user.

## Interface areas
1. Welcome page — public
2. Signup / login — `/signup`, `/login`
3. Organiser dashboard — `/dashboard`
4. Event creation / edit — `/events/new`, `/events/:id/edit`
5. Event manage page — `/events/:id/manage`
6. Public registration page — `/register/:id`
7. Attendee ticket dashboard — `/tickets`
8. Staff check-in screen — `/events/:id/checkin`
9. Invite acceptance — `/invite/:token`

## Visual style
Navy (#1a2744), white and teal (#0d9488). Clean, readable, mobile-friendly.
Check-in screen uses a dark theme for gate use in dim environments.
