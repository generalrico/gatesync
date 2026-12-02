import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { events, auth } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Event, Registration } from '../types';
import type { ApiError } from '../api';
import QRScanPanel from '../components/QRScanPanel';
import { GateOpenSVG, GateClosedSVG, WarningIcon } from '../components/GsIcons';

type CheckInResult = {
  registration: Registration & { name: string };
  alreadyCheckedIn: boolean;
};

export default function StaffCheckinPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [ev, setEv] = useState<Event | null>(null);
  const [gateName, setGateName] = useState(() => localStorage.getItem(`gs-gate-${eventId}`) || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [manualId, setManualId] = useState('');
  const [connected, setConnected] = useState(false);
  const [recentCheckins, setRecentCheckins] = useState<(CheckInResult['registration'])[]>([]);
  const checkinRef = useRef(false);

  useEffect(() => {
    if (!eventId) return;
    events.get(eventId)
      .then(data => setEv(data.event))
      .catch(err => {
        const e = err as ApiError;
        setError(e.message);
        if (e.status === 403 || e.status === 401) navigate('/dashboard');
      })
      .finally(() => setLoading(false));
  }, [eventId, navigate]);

  // SSE for real-time checkin feed
  useEffect(() => {
    if (!eventId) return;
    const es = new EventSource(`/api/events/${eventId}/stream`);
    es.addEventListener('open', () => setConnected(true));
    es.addEventListener('error', () => setConnected(false));
    es.addEventListener('checkin', (e: MessageEvent) => {
      const data = JSON.parse(e.data) as { registration: Registration & { name: string } };
      setRecentCheckins(prev => [data.registration, ...prev.slice(0, 9)]);
    });
    return () => { es.close(); setConnected(false); };
  }, [eventId]);

  const saveGateName = (name: string) => {
    setGateName(name);
    if (eventId) localStorage.setItem(`gs-gate-${eventId}`, name);
  };

  const doCheckin = useCallback(async (ticketId: string) => {
    if (!eventId || !gateName.trim() || checkinRef.current) return;
    if (!ticketId.trim()) return;
    checkinRef.current = true;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await events.checkin(eventId, ticketId.trim().toUpperCase(), gateName.trim());
      setResult(data);
      setScanning(false);
      setManualId('');
    } catch (err) {
      setError((err as ApiError).message);
      setResult(null);
    } finally {
      checkinRef.current = false;
      setBusy(false);
    }
  }, [eventId, gateName]);

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    void doCheckin(manualId);
  }

  async function handleLogout() {
    await auth.logout().catch(() => {});
    setUser(null);
    navigate('/');
  }

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;
  if (!ev) return (
    <div className="page-layout">
      <main className="page-content">
        <p className="form-error">{error || 'Event not found.'}</p>
        <Link to="/dashboard">← Dashboard</Link>
      </main>
    </div>
  );

  const gateReady = gateName.trim().length > 0;

  return (
    <div className="page-layout checkin-layout">
      <header className="app-header checkin-header">
        <div className="header-left">
          <Link to="/dashboard" className="brand">Gate<span>Sync</span></Link>
          <div className="checkin-event-name">{ev.title}</div>
        </div>
        <div className="header-right">
          <span className={`connection-dot ${connected ? 'connected' : ''}`} title={connected ? 'Live' : 'Reconnecting'} />
          <span className="header-user">{user?.name}</span>
          <button className="btn btn-sm btn-outline-light" onClick={handleLogout}>Sign out</button>
        </div>
      </header>

      <main className="checkin-main">
        {/* Gate name */}
        <div className="gate-setup card">
          <label className="field-label">
            Gate name
            <input
              className="input"
              type="text"
              value={gateName}
              onChange={e => saveGateName(e.target.value)}
              placeholder="e.g. Main Entrance, Gate A"
              maxLength={50}
            />
          </label>
          {!gateReady && <p className="field-hint text-warning">Enter a gate name to start checking in.</p>}
        </div>

        {/* Result display */}
        {result && (
          <div role="status" className={`checkin-result card ${result.alreadyCheckedIn ? 'result-warning' : 'result-success'}`}>
            <div className="result-icon">
              {result.alreadyCheckedIn
                ? <GateClosedSVG />
                : <GateOpenSVG />
              }
            </div>
            <div className="result-info">
              <strong className="result-name">{result.registration.name}</strong>
              <code className="result-ticket">{result.registration.ticketId}</code>
              {result.alreadyCheckedIn ? (
                <p className={`result-status warning-text`}>
                  Already checked in · {result.registration.checkInGate} · {result.registration.checkedInAt ? new Date(result.registration.checkedInAt).toLocaleString() : ''}
                </p>
              ) : (
                <p className={`result-status success-text`}>
                  Checked in at {gateName} · {result.registration.checkedInAt ? new Date(result.registration.checkedInAt).toLocaleTimeString() : ''}
                </p>
              )}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setResult(null)}>Clear</button>
          </div>
        )}

        {error && (
          <div className="checkin-result result-error card">
            <div className="result-icon"><WarningIcon size={40} style={{color: 'var(--danger-text)'}} /></div>
            <div className="result-info">
              <strong className="result-name" style={{color: 'var(--danger-text)'}}>Not admitted</strong>
              <p className="result-status" role="alert">{error}</p>
            </div>
          </div>
        )}

        {/* QR scan */}
        <div className="card checkin-scanner">
          <div className="scanner-header">
            <h2>Scan ticket</h2>
            <button
              className={`btn btn-sm ${scanning ? 'btn-secondary' : 'btn-teal'}`}
              onClick={() => setScanning(!scanning)}
              disabled={!gateReady || busy}
            >
              {scanning ? 'Close camera' : 'Open camera'}
            </button>
          </div>
          {scanning && gateReady && (
            <QRScanPanel onTicketFound={id => { void doCheckin(id); }} />
          )}
        </div>

        {/* Manual entry */}
        <div className="card">
          <h2>Manual ticket ID</h2>
          <form onSubmit={handleManualSubmit} className="manual-form">
            <input
              className="input"
              type="text"
              value={manualId}
              onChange={e => setManualId(e.target.value.toUpperCase())}
              placeholder="TKT-…"
              maxLength={100}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              disabled={!gateReady || busy}
            />
            <button
              className="btn btn-primary"
              type="submit"
              disabled={!gateReady || !manualId.trim() || busy}
            >
              {busy ? 'Checking…' : 'Check in'}
            </button>
          </form>
        </div>

        {/* Live feed */}
        <div className="card checkin-feed">
          <h2>Recent check-ins</h2>
          <p role="status" className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
            {connected ? '● Live feed active' : '○ Reconnecting to live feed…'}
          </p>
          {recentCheckins.length === 0 ? (
            <p className="text-muted">No check-ins yet during this session.</p>
          ) : (
            <div className="feed-list">
              {recentCheckins.map(r => (
                <div key={r.regId + r.checkedInAt} className="feed-item">
                  <strong>{r.name}</strong>
                  <span>{r.checkInGate}</span>
                  <small>{r.checkedInAt ? new Date(r.checkedInAt).toLocaleTimeString() : ''}</small>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
