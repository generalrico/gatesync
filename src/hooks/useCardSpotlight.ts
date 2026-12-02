import { useRef, useEffect } from 'react';

/** Enhance fine pointers only, with at most one style update per frame. */
export function useCardSpotlight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia) return;
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      el.style.removeProperty('--spotlight-x');
      el.style.removeProperty('--spotlight-y');
    };
    const move = (event: PointerEvent) => {
      if (!pointer.matches || reduced.matches || event.pointerType === 'touch') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`);
        el.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`);
      });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', reset);
    reduced.addEventListener('change', reset);
    pointer.addEventListener('change', reset);
    return () => {
      reset();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', reset);
      reduced.removeEventListener('change', reset);
      pointer.removeEventListener('change', reset);
    };
  }, []);
  return ref;
}
