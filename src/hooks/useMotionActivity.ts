import { useEffect, useRef, useState } from 'react';

/** One observer for the whole scene; no animation frames or polling. */
export function useMotionActivity<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [active, setActive] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let visible = true;
    const update = () => {
      setReduced(preference?.matches ?? false);
      setActive(visible && !document.hidden && !preference?.matches);
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(
      ([entry]) => { visible = entry.isIntersecting; update(); },
      { threshold: 0 },
    );
    observer?.observe(element);
    preference?.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      preference?.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return { ref, active, reduced };
}
