import { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { events } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Event, Registration, StaffInvite, StaffMember } from '../types';

export default function EventManagePage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ev, setEv] = useState<Event | null>(null);
  const [regs, setRegs] = useState<(Registration & { name: string; email: string })[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [connected, setConnected] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState('');

  const isOwner = ev?.organiserId === user?.userId;
  const inviteLink = (token: string) => `${window.location.origin}/invite/${token}`;

  const load = useCallback(async () => {
    if (!eventId) return;
    try {
      const [evData, regData] = await Promise.all([
        events.get(eventId),
        events.registrations(eventId),
      ]);
      setEv(evData.event);
      setRegs(regData.registrations);
      if (evData.event.organiserId === user?.userId) {
        const [invData, staffData] = await Promise.all([
          events.listInvites(eventId),
          events.listStaff(eventId),
        ]);
        setInvites(invData.invites);
        setStaff(staffData.staff);
      }
    } catch (err) {
      setError((err as Error).message);
      if ((err as { status?: number }).status === 403) navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  }, [eventId, user, navigate]);

  useEffect(() => { void load(); }, [load]);

  // SSE live updates
  useEffect(() => {
    if (!eventId) return;
    const es = new EventSource(`/api/events/${eventId}/stream`);
    es.addEventListener('open', () => setConnected(true));
    es.addEventListener('error', () => setConnected(false));
    es.addEventListener('registration', () => { void load(); });
    es.addEventListener('checkin', () => { void load(); });
    es.addEventListener('event-updated', () => { void load(); });
    return () => { es.close(); setConnected(false); };
  }, [eventId, load]);

  async function createInvite() {
    if (!eventId) return;
    try {
      await events.createInvite(eventId);
      const data = await events.listInvites(eventId);
      setInvites(data.invites);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function revokeInvite(token: string) {
    if (!eventId) return;
    try {
      await events.revokeInvite(eventId, token);
      const data = await events.listInvites(eventId);
      setInvites(data.invites);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function copyInvite(token: string) {
    void navigator.clipboard.writeText(inviteLink(token));
    setCopiedInvite(token);
    setTimeout(() => setCopiedInvite(''), 2000);
  }

  function exportCSV() {
    const fields = ['ticketId', 'name', 'email', 'registeredAt', 'checkedInAt', 'checkInGate', 'checkInStaff'] as const;
    const quote = (v: unknown) => { let s = String(v ?? ''); if (/^[=+@\-\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const csv = [fields.join(','), ...regs.map(r => fields.map(k => quote(r[k])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv'}));
    const a = document.createElement('a'); a.href = url; a.download = `gatesync-${eventId}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const filtered = regs.filter(r =>
    `${r.name} ${r.email} ${r.ticketId}`.toLowerCase().includes(query.toLowerCase())
  );

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;
  if (!ev) return <div className="page-content"><p className="form-error">{error || 'Event not found.'}</p></div>;

  return (
    <div className="page-layout">
      <header className="app-header">
        <Link to="/dashboard" className="brand">Gate<span>Sync</span></Link>
        <div className="header-right">
          <span className="header-user">{user?.name}</span>
        </div>
      </header>

      <main className="page-content">
        <div className="page-header">
          <div>
            <Link to="/dashboard" className="breadcrumb-link">← Dashboard</Link>
            <h1>{ev.title}</h1>
            <p className="event-meta">
              {new Date(ev.date).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}
              {ev.time && <> · {ev.time}</>}
              {ev.venue && <> · {ev.venue}</>}
            </p>
          </div>
          <div className="header-actions">
            {isOwner && <Link to={`/events/${eventId}/edit`} className="btn btn-secondary btn-sm">Edit event</Link>}
            <Link to={`/events/${eventId}/checkin`} className="btn btn-teal btn-sm">Check-in screen</Link>
          </div>
        </div>

        <p role="status" className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
          {connected ? '● Live — updates automatically' : '○ Reconnecting…'}
        </p>

        {error && <p className="form-error" role="alert">{error}</p>}

        {/* Stats */}
        <div className="stats-grid">
          <div className="stat-card card">
            <strong>{ev.registeredCount}</strong>
            <span>Registered</span>
          </div>
          <div className="stat-card card">
            <strong>{ev.checkedInCount}</strong>
            <span>Checked in</span>
          </div>
          <div className="stat-card card">
            <strong>{ev.registeredCount - ev.checkedInCount}</strong>
            <span>Expected</span>
          </div>
          <div className="stat-card card">
            <strong>{ev.remaining}</strong>
            <span>Spots left</span>
          </div>
        </div>

        {/* Registration link */}
        <section className="card section-card">
          <h2>Registration link</h2>
          <p className="text-muted">Share this link with attendees.</p>
          <div className="copy-row">
            <code className="copy-url">{`${window.location.origin}/register/${eventId}`}</code>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => void navigator.clipboard.writeText(`${window.location.origin}/register/${eventId}`)}
            >
              Copy
            </button>
          </div>
          <p className={`badge ${ev.regOpen ? 'badge-success' : 'badge-muted'} mt-2`}>
            {ev.regOpen ? 'Registration is open' : 'Registration is closed'}
          </p>
        </section>

        {/* Guest list */}
        <section className="card section-card">
          <div className="section-header">
            <h2>Registrations ({regs.length})</h2>
            <button className="btn btn-secondary btn-sm" onClick={exportCSV}>Export CSV</button>
          </div>
          <input
            className="input"
            type="search"
            placeholder="Search by name, email or ticket ID…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Ticket ID</th>
                  <th>Registered</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.regId}>
                    <td>
                      <strong>{r.name}</strong>
                      <small>{r.email}</small>
                    </td>
                    <td><code>{r.ticketId}</code></td>
                    <td>{new Date(r.registeredAt).toLocaleString()}</td>
                    <td>
                      {r.checkedInAt ? (
                        <span className="badge badge-success">
                          Checked in · {r.checkInGate} · {new Date(r.checkedInAt).toLocaleTimeString()}
                        </span>
                      ) : (
                        <span className="badge badge-muted">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={4} className="table-empty">{regs.length ? 'No matching guests.' : 'No registrations yet.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Staff invitations (owner only) */}
        {isOwner && (
          <section className="card section-card">
            <div className="section-header">
              <h2>Gate staff</h2>
              <button className="btn btn-primary btn-sm" onClick={createInvite}>Create invite link</button>
            </div>
            <p className="text-muted">Staff must create an account or sign in before accepting an invitation.</p>

            {invites.length > 0 && (
              <div className="invite-list">
                {invites.map(inv => (
                  <div key={inv.token} className={`invite-row ${inv.revokedAt ? 'invite-revoked' : ''}`}>
                    <div className="invite-info">
                      <code className="invite-token">{inviteLink(inv.token)}</code>
                      <small>
                        Expires {new Date(inv.expiresAt).toLocaleDateString()}
                        {inv.usedByName && <> · Used by {inv.usedByName}</>}
                        {inv.revokedAt && <> · <span className="text-danger">Revoked</span></>}
                      </small>
                    </div>
                    {!inv.revokedAt && (
                      <div className="invite-actions">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => copyInvite(inv.token)}
                        >
                          {copiedInvite === inv.token ? 'Copied!' : 'Copy'}
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => revokeInvite(inv.token)}
                        >
                          Revoke
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {staff.length > 0 && (
              <div className="staff-list">
                <h3>Active staff ({staff.length})</h3>
                {staff.map(s => (
                  <div key={s.userId} className="staff-row">
                    <strong>{s.name}</strong>
                    <small>{s.email} · Added {new Date(s.addedAt).toLocaleDateString()}</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
