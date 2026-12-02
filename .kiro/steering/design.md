# GateSync — Visual design

## Concept

"A haunted gateway, with every entrance accounted for."

GateSync uses a midnight theme — deep navy/indigo backgrounds, violet accents and
restrained amber highlights — to create a distinctive identity that works at night,
in a dim venue, and on small gate-staff phones.

The gate metaphor is expressed through:
- An illustrated SVG gateway on the landing page (a ticket passing through open doors).
- An open-gateway SVG icon for successful admission.
- A closed-gateway SVG icon for already-checked-in (duplicate) attempts.
- Violet left-border accents on hovered event cards (a narrow doorway motif).
- Dashed borders on admission tickets (perforation tearline).

## Colour roles

| Token | Value | Use |
|-------|-------|-----|
| `--midnight` | `#0d0b1e` | Page background |
| `--deep` | `#130e2b` | App header, check-in header |
| `--surface` | `#1a1435` | Card background |
| `--surface-mid` | `#221a42` | Elevated surface, table header |
| `--violet` | `#8b5cf6` | Primary actions, links, focus rings |
| `--amber` | `#f59e0b` | Ticket eyebrow label, door-handle details |
| `--success` / `--success-bg` | green | Admitted / checked-in state |
| `--warning` / `--warning-bg` | amber | Already-checked-in (duplicate) state |
| `--danger` / `--danger-bg` | rose | Invalid ticket / error state |

Semantic colours (success, warning, danger) are intentionally distinct from each other
at first glance, not just by hue — they differ in brightness and saturation so they
read clearly under poor venue lighting.

## Gate-operation priorities

1. **The check-in screen is a dark canvas.** Background `#07050f`, cards `#100c24`.
   Gate staff use it in dim environments. No white backgrounds on this screen.

2. **Result states are unambiguous at a glance:**
   - Open-gateway SVG + green background = admitted.
   - Closed-gateway SVG + amber background = already in.
   - Warning triangle + rose background = error / unknown ticket.
   The result card occupies the full card width at the top of the screen,
   directly below the gate-name input.

3. **Touch targets are at least 44 × 44 px.** The manual-entry input and
   "Check in" button sit side by side and span the full card width.

4. **No animations that delay scanning.** `prefers-reduced-motion` strips all
   transitions to 0.01 ms. The camera feed never autoplays; the staff taps
   "Open camera" explicitly.

5. **Connection state is always visible** on the check-in screen via the
   `connection-dot` indicator in the header and the feed's connection-status bar.

## Admission ticket design

The `ticket-pass` component mimics a physical admission ticket:
- **Header** (darker band): event name, "Admit One" eyebrow in amber, status badge.
- **Body** (mid surface): QR code on a solid white background, ticket ID in monospace.
- **Status strip**: blue-tinted for "Ready for entry", green for "Checked in".
- **Footer** (darker band): Print and navigation actions.
- Dashed borders between sections simulate a perforation tearline.

The QR code is always black on white, regardless of theme, so scanners work reliably.

## SVG icons (`src/components/GsIcons.tsx`)

All icons are inline SVG on a 24 × 24 viewBox using `currentColor`.
No external icon font, no emoji, no image files.

| Export | Purpose |
|--------|---------|
| `HeroGateway` | 120 × 80 hero illustration (landing page) |
| `GateOpenSVG` | 48 × 48 — successful admission result |
| `GateClosedSVG` | 48 × 48 — already-checked-in result |
| `GatewayOpenIcon` | 24 × 24 inline icon |
| `GatewayClosedIcon` | 24 × 24 inline icon |
| `TicketIcon` | General ticket concept |
| `WarningIcon` | Error / invalid ticket |
| `CalendarIcon` | Event date |
| `PinIcon` | Event venue |
| `UsersIcon` | Staff / attendees |
| `CheckCircleIcon` | Confirmation / success |
| `LinkIcon` | Copy link |
| `QrIcon` | QR code concept |
| `DisconnectedIcon` | Offline / disconnected |

## Accessibility

- All colour combinations meet WCAG AA contrast (4.5 : 1 for text, 3 : 1 for UI
  components) against their respective backgrounds.
- `:focus-visible` uses a 2 px violet outline with 3 px offset on every interactive
  element, never `outline: none`.
- Touch targets are min 44 × 44 px; check-in buttons are larger (full-width rows).
- `prefers-reduced-motion` disables all CSS transitions and animations.
- SVG icons are `aria-hidden="true"` with adjacent text labels; they never carry
  meaning without a visible label.
- Error, warning and success states are communicated by colour AND text AND icon shape.

## What the theme does not do

- No autoplay audio or video.
- No flashing or blinking elements.
- No Halloween wordplay in functional labels (buttons, errors, field names).
- No emoji as the sole means of communicating status.
- The midnight theme applies only to UI chrome; the QR code stays black-on-white.

## Motion implementation — December 2026

The homepage now uses `GatewayAnimation` (360×190 SVG) rather than the static
`HeroGateway`. CSS transforms animate hinged doors and a decorative ticket over
nine seconds, with a short amber trail. It never represents a real admission.
`StarField` and a slowly drifting radial glow supply the ambient movement.

`useMotionActivity` shares one IntersectionObserver for the scene, listens for
visibility and reduced-motion changes, and cleans up on unmount. Users can pause
and resume the loop. Reduced motion supplies a static open-gateway composition.
No SMIL is used: CSS reduced-motion and animation-play-state control every loop.

Fine pointers get a frame-throttled card spotlight, with media-query checks and
listener/frame cleanup. Hover lifts and sweeps are limited to hover-capable
pointers; keyboard users retain focus outlines and focus-within card borders.
Form/card entrances run on mount. Stable React keys avoid replaying the whole
page during live updates. Check-in feedback is visible immediately; only its
illustration receives a short animation. Real QR codes remain static.

CopyButton waits for clipboard success before confirming; rejected writes show
an actionable message. Tests cover delayed success, failure, pause/resume,
offscreen visibility, tab visibility, reduced-motion changes and cleanup.

Visual review remains necessary: automated tests do not certify contrast,
layout at every viewport, or the appearance of intermediate animation frames.
