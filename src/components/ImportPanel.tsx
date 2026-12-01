import { useRef, useState } from 'react';
import { FrameCollector } from '../frameSplit';
import { merge } from '../merge';
import { countDistinctTickets } from '../repositories/checkInRepo';
import { useAppContext } from '../context/AppContext';
import CameraScanner from './CameraScanner';
import type { MergeSummary } from '../types';
export default function ImportPanel({eventId, onMergeComplete, onError}: {eventId: string; onMergeComplete: (s: MergeSummary) => void; onError: (s: string) => void}) {
  const collector = useRef(new FrameCollector());
  const busy = useRef(false);
  const completed = useRef('');
  const [progress, setProgress] = useState('Scan every frame from one export.');
  const [error, setError] = useState('');
  const {dispatch} = useAppContext();
  async function decode(text: string) {
    if (busy.current) return;
    let transfer = text;
    try { transfer = JSON.parse(text).transferId ?? text; } catch { /* collector reports invalid JSON */ }
    if (completed.current === transfer) return;
    try {
      const records = collector.current.add(text, eventId);
      setError('');
      setProgress(`Collected ${collector.current.count} / ${collector.current.total} frames`);
      if (records === null) return;
      busy.current = true;
      const summary = await merge(records);
      dispatch({type: 'SET_ATTENDANCE_COUNT', payload: await countDistinctTickets()});
      completed.current = transfer;
      collector.current.reset();
      setProgress('Import complete. You can scan another export.');
      onMergeComplete(summary);
    } catch (e) { const message = e instanceof Error ? e.message : 'Import failed.'; setError(message); onError(message); }
    finally { busy.current = false; }
  }
  return <div><CameraScanner onResult={text => void decode(text)}/><p role="status">{progress}</p>{error && <p role="alert">{error}</p>}<button className="btn btn-secondary" onClick={() => {collector.current.reset();completed.current='';setError('');setProgress('Frames cleared. Scan a complete export.');}}>Reset collected frames</button><p className="text-muted">No camera? Open Files to import a JSON export instead.</p></div>;
}
