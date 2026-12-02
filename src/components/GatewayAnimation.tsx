import { useId } from 'react';

/** Decorative only. Real admission QR codes are never animated. */
export default function GatewayAnimation({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 360 190" fill="none" aria-hidden="true" focusable="false"
      className={`gateway-scene ${className}`}>
      <defs>
        <linearGradient id={`${id}-arch`} x1="100" y1="20" x2="260" y2="165" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4b5fd" /><stop offset=".55" stopColor="#8b5cf6" /><stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id={`${id}-trail`}>
          <stop stopColor="#f59e0b" stopOpacity="0" /><stop offset="1" stopColor="#fbbf24" stopOpacity=".65" />
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="171" rx="148" ry="7" fill="#8b5cf6" opacity=".09" />
      <path d="M22 168H338" stroke="#6b4fa0" strokeWidth="2" strokeLinecap="round" />
      <path d="M90 166V54Q180 -12 270 54V166" stroke={`url(#${id}-arch)`} strokeWidth="3" />
      <path d="M100 164V60Q180 2 260 60V164" stroke="#6b4fa0" strokeWidth="1" opacity=".5" />
      <rect x="80" y="55" width="20" height="111" rx="4" fill="#221743" stroke="#8060b7" />
      <rect x="260" y="55" width="20" height="111" rx="4" fill="#221743" stroke="#8060b7" />
      <path d="M76 55L90 44L104 55M256 55L270 44L284 55" fill="#46306b" stroke="#8060b7" />
      <circle className="gateway-lantern" cx="90" cy="72" r="3" fill="#fbbf24" />
      <circle className="gateway-lantern" cx="270" cy="72" r="3" fill="#fbbf24" />
      <g className="gateway-door gateway-door-left">
        <path d="M101 165V68Q139 44 179 53V165Z" fill="#170e30" stroke="#9b7bd2" strokeWidth="1.5" />
        <path d="M115 157V73M132 157V65M149 157V60M166 157V59M104 105H176" stroke="#62458b" />
        <circle cx="169" cy="119" r="3" fill="#f59e0b" />
      </g>
      <g className="gateway-door gateway-door-right">
        <path d="M181 165V53Q221 44 259 68V165Z" fill="#170e30" stroke="#9b7bd2" strokeWidth="1.5" />
        <path d="M194 157V59M211 157V60M228 157V65M245 157V73M184 105H256" stroke="#62458b" />
        <circle cx="191" cy="119" r="3" fill="#f59e0b" />
      </g>
      <rect className="gateway-trail" x="102" y="111" width="148" height="12" rx="6" fill={`url(#${id}-trail)`} />
      <g className="gateway-ticket">
        <rect x="0" y="98" width="48" height="30" rx="5" fill="#f5f0ff" stroke="#a78bfa" strokeWidth="2" />
        <path d="M13 100V126" stroke="#8b5cf6" strokeDasharray="3 3" />
        <path d="M19 104H26V111H19ZM30 104H37V111H30ZM19 115H26V122H19Z" fill="#241541" />
        <path d="M30 115H34V119H30ZM35 119H39V123H35Z" fill="#241541" />
      </g>
      <path d="M180 17V25M176 21H184M55 102V108M52 105H58M312 71V77M309 74H315" stroke="#c4b5fd" strokeLinecap="round" opacity=".75" />
      <circle cx="126" cy="23" r="2" fill="#f59e0b" /><circle cx="235" cy="27" r="1.5" fill="#a78bfa" />
    </svg>
  );
}
