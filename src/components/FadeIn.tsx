/**
 * FadeIn
 *
 * Mounts children with a fade-and-rise entrance animation.
 * - Uses CSS animation (no JS, no rAF)
 * - prefers-reduced-motion: global CSS collapses durations to .01ms
 * - `delay` controls stagger for lists of cards
 */

import { type ReactNode } from 'react';

interface FadeInProps {
  children: ReactNode;
  delay?: number;   // ms, default 0
  className?: string;
}

export default function FadeIn({ children, delay = 0, className }: FadeInProps) {
  return (
    <div
      className={className}
      style={{
        animationName: 'fadeRise',
        animationDuration: '0.35s',
        animationDelay: `${delay}ms`,
        animationTimingFunction: 'cubic-bezier(0.22,1,0.36,1)',
        animationFillMode: 'both',
      }}
    >
      {children}
    </div>
  );
}
