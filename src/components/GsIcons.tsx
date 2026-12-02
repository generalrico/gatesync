/**
 * GateSync icon set — lightweight inline SVG components.
 *
 * All icons are drawn on a 24×24 viewBox unless noted.
 * No external dependencies, no emoji, no image files.
 * Colours are intentionally left as `currentColor` so they
 * inherit from CSS; only the QR frame uses explicit fills.
 */

import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function icon(path: string, opts?: { viewBox?: string; fill?: string }) {
  return function Icon({ size = 24, ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={opts?.viewBox ?? '0 0 24 24'}
        fill={opts?.fill ?? 'none'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {/* eslint-disable-next-line react/no-danger */}
        <g dangerouslySetInnerHTML={{ __html: path }} />
      </svg>
    );
  };
}

// ── Admission gateway — open arch with open doors ──────────────────────────
// Used for successful check-in.
export const GatewayOpenIcon = icon(
  `<path d="M3 21V8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13"/>
   <path d="M3 21h18"/>
   <path d="M9 21V13h6v8"/>
   <path d="M9 10V8"/>
   <path d="M15 10V8"/>
   <path d="M12 3v2"/>
   <path d="M7 6 12 3l5 3"/>`,
);

// ── Gateway — closed doors ──────────────────────────────────────────────────
// Used for already-checked-in (duplicate) attempts.
export const GatewayClosedIcon = icon(
  `<path d="M3 21V8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13"/>
   <path d="M3 21h18"/>
   <rect x="8" y="12" width="4" height="9" rx=".5"/>
   <rect x="12" y="12" width="4" height="9" rx=".5"/>
   <path d="M12 16v1"/>
   <path d="M7 6 12 3l5 3"/>`,
);

// ── Ticket ─────────────────────────────────────────────────────────────────
export const TicketIcon = icon(
  `<path d="M2 9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9Z"/>
   <line x1="9" y1="7" x2="9" y2="17" strokeDasharray="2 2"/>`,
);

// ── Warning triangle ────────────────────────────────────────────────────────
export const WarningIcon = icon(
  `<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/>
   <line x1="12" y1="9" x2="12" y2="13"/>
   <line x1="12" y1="17" x2="12.01" y2="17"/>`,
);

// ── Disconnect / no-signal ─────────────────────────────────────────────────
export const DisconnectedIcon = icon(
  `<line x1="1" y1="1" x2="23" y2="23"/>
   <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/>
   <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/>
   <path d="M10.71 5.05A16 16 0 0 1 22.56 9"/>
   <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/>
   <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
   <line x1="12" y1="20" x2="12.01" y2="20"/>`,
);

// ── Check mark circle ──────────────────────────────────────────────────────
export const CheckCircleIcon = icon(
  `<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
   <polyline points="22 4 12 14.01 9 11.01"/>`,
);

// ── QR placeholder (used in loading state) ────────────────────────────────
export const QrIcon = icon(
  `<rect x="3" y="3" width="7" height="7"/>
   <rect x="14" y="3" width="7" height="7"/>
   <rect x="3" y="14" width="7" height="7"/>
   <rect x="5" y="5" width="3" height="3" fill="currentColor" stroke="none"/>
   <rect x="16" y="5" width="3" height="3" fill="currentColor" stroke="none"/>
   <rect x="5" y="16" width="3" height="3" fill="currentColor" stroke="none"/>
   <line x1="14" y1="14" x2="14" y2="14"/>
   <line x1="17" y1="14" x2="17" y2="14"/>
   <line x1="20" y1="14" x2="20" y2="14"/>
   <line x1="14" y1="17" x2="14" y2="17"/>
   <line x1="17" y1="17" x2="20" y2="17"/>
   <line x1="20" y1="20" x2="20" y2="20"/>
   <line x1="14" y1="20" x2="17" y2="20"/>`,
);

// ── Calendar ───────────────────────────────────────────────────────────────
export const CalendarIcon = icon(
  `<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
   <line x1="16" y1="2" x2="16" y2="6"/>
   <line x1="8" y1="2" x2="8" y2="6"/>
   <line x1="3" y1="10" x2="21" y2="10"/>`,
);

// ── Location pin ───────────────────────────────────────────────────────────
export const PinIcon = icon(
  `<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z"/>
   <circle cx="12" cy="10" r="3"/>`,
);

// ── Users / staff ──────────────────────────────────────────────────────────
export const UsersIcon = icon(
  `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
   <circle cx="9" cy="7" r="4"/>
   <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
   <path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
);

// ── Link / copy ────────────────────────────────────────────────────────────
export const LinkIcon = icon(
  `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
   <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`,
);

// ── Large illustrated gateway for the hero ─────────────────────────────────
// 120×80 viewBox — used at display size in WelcomePage
export function HeroGateway({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 80"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ width: '100%', maxWidth: 340, height: 'auto' }}
    >
      {/* Ground */}
      <rect x="0" y="72" width="120" height="2" fill="#6b4fa0" opacity="0.4" rx="1" />

      {/* Left pillar */}
      <rect x="10" y="20" width="14" height="52" rx="2" fill="#2d1f5e" stroke="#6b4fa0" strokeWidth="1" />
      {/* Left pillar cap */}
      <path d="M8 20 Q17 14 26 20" fill="#6b4fa0" />

      {/* Right pillar */}
      <rect x="96" y="20" width="14" height="52" rx="2" fill="#2d1f5e" stroke="#6b4fa0" strokeWidth="1" />
      {/* Right pillar cap */}
      <path d="M94 20 Q103 14 112 20" fill="#6b4fa0" />

      {/* Arch */}
      <path d="M24 20 Q60 -4 96 20" fill="none" stroke="#8b5cf6" strokeWidth="2" />

      {/* Left door — open outward */}
      <g transform="rotate(-35, 24, 72)">
        <rect x="24" y="30" width="20" height="42" rx="1" fill="#1a0f3c" stroke="#6b4fa0" strokeWidth="1" />
        <circle cx="41" cy="52" r="1.5" fill="#f59e0b" />
      </g>

      {/* Right door — open outward */}
      <g transform="rotate(35, 96, 72)">
        <rect x="76" y="30" width="20" height="42" rx="1" fill="#1a0f3c" stroke="#6b4fa0" strokeWidth="1" />
        <circle cx="79" cy="52" r="1.5" fill="#f59e0b" />
      </g>

      {/* Ticket passing through */}
      <g transform="translate(48, 44)">
        <rect x="0" y="0" width="24" height="14" rx="2" fill="#f8f4ff" stroke="#8b5cf6" strokeWidth="1" />
        <line x1="7" y1="0" x2="7" y2="14" stroke="#8b5cf6" strokeWidth=".8" strokeDasharray="2 1.5" />
        {/* Mini QR pattern */}
        <rect x="9" y="3" width="3" height="3" rx=".3" fill="#1a0f3c" />
        <rect x="13" y="3" width="3" height="3" rx=".3" fill="#1a0f3c" />
        <rect x="9" y="7" width="3" height="3" rx=".3" fill="#1a0f3c" />
        <rect x="13" y="7" width="1.5" height="1.5" rx=".2" fill="#1a0f3c" />
        <rect x="15.5" y="7" width="1.5" height="1.5" rx=".2" fill="#1a0f3c" />
        <rect x="13" y="9.5" width="3" height="1.5" rx=".2" fill="#1a0f3c" />
        {/* Motion arrow */}
        <path d="M-6 7 L-1 7 M-3 5 L-1 7 L-3 9" stroke="#8b5cf6" strokeWidth=".8" fill="none" />
      </g>

      {/* Stars / decorative dots */}
      <circle cx="58" cy="8" r="1" fill="#f59e0b" opacity="0.9" />
      <circle cx="30" cy="12" r=".7" fill="#8b5cf6" opacity="0.7" />
      <circle cx="88" cy="10" r=".7" fill="#8b5cf6" opacity="0.7" />
      <circle cx="45" cy="6" r=".5" fill="#f59e0b" opacity="0.5" />
      <circle cx="73" cy="5" r=".5" fill="#f59e0b" opacity="0.5" />
    </svg>
  );
}

// ── Smaller gate icon for check-in result states ────────────────────────────
export function GateOpenSVG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}
      style={{ width: 56, height: 56, flexShrink: 0 }}>
      <rect x="2" y="8" width="6" height="34" rx="1" fill="#14532d" stroke="#22c55e" strokeWidth="1" />
      <rect x="40" y="8" width="6" height="34" rx="1" fill="#14532d" stroke="#22c55e" strokeWidth="1" />
      <path d="M8 8 Q24 1 40 8" fill="none" stroke="#22c55e" strokeWidth="1.5" />
      <g className="result-door-left" transform="rotate(-40, 8, 42)">
        <rect x="8" y="14" width="10" height="28" rx="1" fill="#052e16" stroke="#22c55e" strokeWidth="1" />
      </g>
      <g className="result-door-right" transform="rotate(40, 40, 42)">
        <rect x="30" y="14" width="10" height="28" rx="1" fill="#052e16" stroke="#22c55e" strokeWidth="1" />
      </g>
      <path d="M20 24 L28 24 M24 20 L28 24 L24 28" stroke="#22c55e" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GateClosedSVG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}
      style={{ width: 56, height: 56, flexShrink: 0 }}>
      <rect x="2" y="8" width="6" height="34" rx="1" fill="#451a03" stroke="#f59e0b" strokeWidth="1" />
      <rect x="40" y="8" width="6" height="34" rx="1" fill="#451a03" stroke="#f59e0b" strokeWidth="1" />
      <path d="M8 8 Q24 1 40 8" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
      <rect x="8" y="14" width="15" height="28" rx="1" fill="#291500" stroke="#f59e0b" strokeWidth="1" />
      <rect x="25" y="14" width="15" height="28" rx="1" fill="#291500" stroke="#f59e0b" strokeWidth="1" />
      <circle cx="23" cy="28" r="1.5" fill="#f59e0b" />
      <circle cx="25" cy="28" r="1.5" fill="#f59e0b" />
    </svg>
  );
}
