import {useEffect, useState} from 'react';
import {getAllRecords} from '../repositories/checkInRepo';
import {useAppContext} from '../context/AppContext';
import type {CheckInRecord} from '../types';
export default function DuplicateReviewScreen() {
  const {state} = useAppContext();
  const [records, setRecords] = useState<CheckInRecord[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {void getAllRecords().then(setRecords).catch(() => setError('Could not read check-in records.')).finally(() => setLoading(false));}, []);
  const flagged = new Set(records.filter(r => r.duplicateFlag).map(r => r.ticketId));
  return <main className="screen"><h1>Duplicate review</h1><p className="text-muted">Same ticket, different gates. Both records are kept for your team to investigate.</p>
    {error && <p role="alert">{error}</p>}
    <div className="card"><strong className="review-count">{flagged.size}</strong><span> {flagged.size === 1 ? 'ticket needs' : 'tickets need'} review</span><p>{records.length} records · {new Set(records.map(r => r.ticketId)).size} unique guests</p></div>
    {loading ? <p>Reading records…</p> : !flagged.size && <p className="empty-state">No cross-gate duplicates found in this device’s records.</p>}
    {[...flagged].map(ticket => <section className="card duplicate-card" key={ticket}><span className="badge badge-warning">Cross-gate check-in</span><h2>{state.event?.guests.find(g => g.ticketId === ticket)?.name ?? ticket}</h2><p className="text-muted">{ticket}</p>{records.filter(r => r.ticketId === ticket).map(r => <div className="record-line" key={r.recordId}><strong>{r.gateName}</strong><time dateTime={r.timestamp}>{new Date(r.timestamp).toLocaleString()}</time><small>Device {r.deviceId.slice(0,8)}</small></div>)}</section>)}
    <p className="local-notice">Exchange records with every gate before treating this as a combined event total. Offline gates cannot detect each other’s check-ins until exchange.</p>
  </main>;
}
