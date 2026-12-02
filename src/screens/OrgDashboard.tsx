import { useEffect, useState, useCallback } from 'react';import { Link, useNavigate } from 'react-router-dom';
import { events, auth } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Event } from '../types';
import { useCardSpotlight } from '../hooks/useCardSpotlight';
import CopyButton from '../components/CopyButton';
import { TicketIcon } from '../components/GsIcons';

export default function OrgDashboard() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [eventList, setEventList] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await events.list();
      setEventList(data.events);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function handleLogout() {
    await auth.logout().catch(() => {});
    setUser(null);
    navigate('/');
  }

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
            <h1>Your events</h1>
            <p className="text-muted">Manage events and check-in for {user?.name}</p>
          </div>
          <Link to="/events/new" className="btn btn-primary">+ New event</Link>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        {loading ? (
          <div className="loading-state"><span className="spinner" /> Loading events…</div>
        ) : eventList.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <TicketIcon size={56} />
            </div>
            <p>You have no events yet.</p>
            <Link to="/events/new" className="btn btn-primary">Create your first event</Link>
          </div>
        ) : (
          <div className="event-list">
            {eventList.map(ev => (
              <EventCard
                key={ev.eventId}
                event={ev}
                isOwner={ev.organiserId === user?.userId}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function EventCard({ event: ev, isOwner }: { event: Event; isOwner: boolean }) {
  const ref = useCardSpotlight<HTMLElement>();
  const checkinPct = ev.registeredCount > 0 ? Math.round((ev.checkedInCount / ev.registeredCount) * 100) : 0;

  return (
    <article ref={ref} className="event-card card has-spotlight">
      <div className="event-card-header">
        <div>
          <h2>{ev.title}</h2>
          <p className="event-meta">
            {new Date(ev.date).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'})}
            {ev.time && <> · {ev.time}</>}
            {ev.venue && <> · {ev.venue}</>}
          </p>
        </div>
        <span className={`badge ${ev.regOpen ? 'badge-success' : 'badge-muted'}`}>
          {ev.regOpen ? 'Registration open' : 'Registration closed'}
        </span>
      </div>

      <div className="event-stats">
        <div className="stat">
          <strong>{ev.registeredCount}</strong>
          <span>Registered</span>
        </div>
        <div className="stat">
          <strong>{ev.checkedInCount}</strong>
          <span>Checked in</span>
        </div>
        <div className="stat">
          <strong>{ev.remaining}</strong>
          <span>Remaining</span>
        </div>
        <div className="stat">
          <strong>{checkinPct}%</strong>
          <span>Arrived</span>
        </div>
      </div>
      {ev.registeredCount > 0 && (
        <div className="progress-bar" aria-label={`${checkinPct}% of registered guests have arrived`}>
          <div className="progress-bar-fill" style={{width: `${checkinPct}%`}} />
        </div>
      )}

      <div className="event-card-actions">
        <Link to={`/events/${ev.eventId}/manage`} className="btn btn-primary btn-sm">
          Manage
        </Link>
        <Link to={`/events/${ev.eventId}/checkin`} className="btn btn-teal btn-sm">
          Check-in screen
        </Link>
        <CopyButton label="Copy reg link" text={`${window.location.origin}/register/${ev.eventId}`} />
        {isOwner && (
          <Link to={`/events/${ev.eventId}/edit`} className="btn btn-secondary btn-sm">
            Edit
          </Link>
        )}
      </div>
    </article>
  );
}
