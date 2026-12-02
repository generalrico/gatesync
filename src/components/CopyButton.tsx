import { useEffect, useRef, useState } from 'react';

export default function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);
  useEffect(() => { setState('idle'); clearTimeout(timer.current); }, [text]);
  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      if (!mounted.current) return;
      setState('copied');
    } catch {
      if (!mounted.current) return;
      setState('error');
    }
    timer.current = setTimeout(() => setState('idle'), 3000);
  }
  return (
    <span className="copy-control">
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copy()}>
        {state === 'copied' ? 'Copied!' : label}
      </button>
      <span role="status" className={state === 'error' ? 'copy-error' : 'sr-only'}>
        {state === 'copied' ? 'Link copied to clipboard.' : state === 'error' ? 'Could not copy. Select and copy the link manually.' : ''}
      </span>
    </span>
  );
}
