import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { attendee, auth } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Registration } from '../types';
import { QRCodeSVG } from 'qrcode.react';

export default function AttendeeDashboard() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Registration | null>(null);
  const [connected, setConnected] = useState(false);
  const eventSources = useRef<Map<string, EventSource>>(new Map());

  const load = useCallback(async () => {
    try {
      const data = await attendee.myRegistrations();
      setRegistrations(data.registrations);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Subscribe to SSE streams for each registered event
  useEffect(() => {
    const cleanup = () => {
      for (const es of eventSources.current.values()) es.close();
      eventSources.current.clear();
    };
    cleanup();
    for (const reg of registrations) {
      const es = new EventSource(`/api/events/${reg.eventId}/stream`);
      es.addEventListener('open', () => setConnected(true));
      es.addEventListener('error', () => setConnected(false));
      es.addEventListener('checkin', (e: MessageEvent) => {
        const { registration } = JSON.parse(e.data) as { registration: Registration };
        setRegistrations(prev => prev.map(r => r.regId === registration.regId ? { ...r, ...registration } : r));
        setSelected(prev => prev?.regId === registration.regId ? { ...prev, ...registration } : prev);
      });
      eventSources.current.set(reg.eventId, es);
    }
    if (registrations.length > 0) setConnected(true);
    return cleanup;
  }, [registrations.map(r => r.eventId).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLogout() {
    await auth.logout().catch(() => {});
    setUser(null);
    navigate('/');
  }

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;

  return (
    <div className="page-layout">
      <header className="app-header">
        <Link to="/" className="brand">Gate<span>Sync</span></Link>
        <div className="header-right">
          <span className="header-user">{user?.name}</span>
          <button className="btn btn-sm btn-outline-light" onClick={handleLogout}>Sign out</button>
        </div>
      </header>

      <main className="page-content">
        <div className="page-header">
          <div>
            <h1>My tickets</h1>
            <p className="text-muted">Your registered events and tickets</p>
          </div>
        </div>

        {registrations.length > 0 && (
          <p role="status" className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
            {connected ? '● Live — ticket status updates automatically' : '○ Reconnecting…'}
          </p>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        {registrations.length === 0 ? (
          <div className="empty-state">
            <p>You haven't registered for any events yet.</p>
            <p className="text-muted">Open an event registration link to get started.</p>
          </div>
        ) : (
          <div className="ticket-list">
            {registrations.map(reg => (
              <article key={reg.regId} className="ticket-card card" onClick={() => setSelected(reg)}>
                <div className="ticket-card-header">
                  <div>
                    <h2>{reg.eventTitle || reg.eventId}</h2>
                    {reg.eventDate && (
                      <p className="event-meta">
                        {new Date(reg.eventDate).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'})}
                        {reg.eventTime && ` at ${reg.eventTime}`}
                        {reg.eventVenue && ` · ${reg.eventVenue}`}
                      </p>
                    )}
                  </div>
                  <span className={`badge ${reg.checkedInAt ? 'badge-success' : 'badge-info'}`}>
                    {reg.checkedInAt ? 'Checked in' : 'Registered'}
                  </span>
                </div>
                <div className="ticket-card-footer">
                  <code className="ticket-id-sm">{reg.ticketId}</code>
                  <span className="text-muted text-sm">Tap to view ticket →</span>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Ticket modal */}
        {selected && (
          <div className="modal-overlay" onClick={() => setSelected(null)}>
            <div className="modal-content ticket-modal" onClick={e => e.stopPropagation()}>
              <button className="modal-close" aria-label="Close ticket" onClick={() => setSelected(null)}>✕</button>
              <div className="ticket-pass" style={{width: '100%', maxWidth: 360}}>
                <div className="ticket-pass-header">
                  <div>
                    <span className="ticket-eyebrow">Admit One</span>
                    <p className="ticket-pass-title">{selected.eventTitle || selected.eventId}</p>
                  </div>
                  <span className={`badge ${selected.checkedInAt ? 'badge-success' : 'badge-info'}`}>
                    {selected.checkedInAt ? 'Checked in' : 'Valid'}
                  </span>
                </div>
                <div className="ticket-pass-body">
                  {selected.eventDate && (
                    <p className="event-meta" style={{fontSize: '.85rem'}}>
                      {new Date(selected.eventDate).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}
                      {selected.eventTime && ` · ${selected.eventTime}`}
                    </p>
                  )}
                  <div className="ticket-qr">
                    <QRCodeSVG value={selected.ticketId} size={200} marginSize={2} />
                  </div>
                  <code className="ticket-id">{selected.ticketId}</code>
                  <div className={`ticket-status ${selected.checkedInAt ? 'admitted' : ''}`}>
                    {selected.checkedInAt ? (
                      <>
                        <strong>Checked in</strong>
                        <p>{selected.checkInGate} · {new Date(selected.checkedInAt).toLocaleString()}</p>
                      </>
                    ) : (
                      <>
                        <strong>Ready for entry</strong>
                        <p>Show this QR code or ticket ID at the gate.</p>
                      </>
                    )}
                  </div>
                </div>
                <div className="ticket-pass-footer">
                  <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print</button>
                  <Link to={`/register/${selected.eventId}`} className="btn btn-secondary btn-sm">View event</Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
