import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { events } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Event, Registration } from '../types';
import type { ApiError } from '../api';
import { QRCodeSVG } from 'qrcode.react';
import { CalendarIcon, PinIcon } from '../components/GsIcons';

export default function RegisterPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [ev, setEv] = useState<Event | null>(null);
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!eventId) return;
    events.get(eventId)
      .then(data => {
        setEv(data.event);
        setRegistration(data.registration);
      })
      .catch(err => setError((err as ApiError).message))
      .finally(() => setLoading(false));
  }, [eventId]);

  async function handleRegister() {
    if (!eventId) return;
    if (!user) {
      // Preserve the current path through login
      const redirectTo = encodeURIComponent(location.pathname);
      navigate(`/login?redirect=${redirectTo}`);
      return;
    }
    if (user.role !== 'attendee') {
      setError('Use an attendee account to register for events. Organisers cannot register as attendees from the same account.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await events.register(eventId);
      setRegistration(data.registration);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;
  if (!ev) return <main className="register-page"><div className="register-card card"><p className="form-error">{error || 'Event not found.'}</p></div></main>;

  return (
    <main className="register-page">
      <header className="register-header">
        <Link to="/" className="brand">Gate<span>Sync</span></Link>
        {user && (
          <div className="header-right">
            <span className="header-user">{user.name}</span>
            {user.role === 'attendee' && <Link to="/tickets" className="btn btn-sm btn-secondary">My tickets</Link>}
          </div>
        )}
      </header>

      <div className="register-content">
        {/* Event details */}
        <section className="register-card card">
          <h1>{ev.title}</h1>
          <div className="event-details">
            <div className="event-details-row">
              <CalendarIcon size={16} style={{color: 'var(--violet)', flexShrink: 0}} />
              <span>
                {new Date(ev.date).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}
                {ev.time && ` at ${ev.time}`}
              </span>
            </div>
            {ev.venue && (
              <div className="event-details-row">
                <PinIcon size={16} style={{color: 'var(--violet)', flexShrink: 0}} />
                <span>{ev.venue}</span>
              </div>
            )}
            {ev.description && <p className="event-description">{ev.description}</p>}
          </div>

          <div className="event-availability">
            <span className={`badge ${ev.regOpen && ev.remaining > 0 ? 'badge-success' : 'badge-warning'}`}>
              {!ev.regOpen ? 'Registration closed' : ev.remaining <= 0 ? 'Fully booked' : `${ev.remaining} spots remaining`}
            </span>
          </div>
        </section>

        {/* Registration / ticket */}
        {registration ? (
          <section className="register-card">
            <div className="ticket-pass">
              <div className="ticket-pass-header">
                <div>
                  <span className="ticket-eyebrow">Admit One</span>
                  <p className="ticket-pass-title">{ev.title}</p>
                </div>
                <span className={`badge ${registration.checkedInAt ? 'badge-success' : 'badge-violet'}`}>
                  {registration.checkedInAt ? 'Checked in' : 'Registered'}
                </span>
              </div>
              <div className="ticket-pass-body">
                <div className="ticket-qr">
                  <QRCodeSVG value={registration.ticketId} size={200} marginSize={2} />
                </div>
                <code className="ticket-id">{registration.ticketId}</code>
                <div className={`ticket-status ${registration.checkedInAt ? 'admitted' : ''}`}>
                  {registration.checkedInAt ? (
                    <>
                      <strong>Checked in</strong>
                      <p>{registration.checkInGate} · {new Date(registration.checkedInAt).toLocaleString()}</p>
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
                <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print ticket</button>
                <Link to="/tickets" className="btn btn-secondary btn-sm">All my tickets</Link>
              </div>
            </div>
          </section>
        ) : (
          <section className="register-card card">
            {!ev.regOpen || ev.remaining <= 0 ? (
              <p className="text-muted">
                {!ev.regOpen ? 'Registration for this event is currently closed.' : 'This event is fully booked.'}
              </p>
            ) : !user ? (
              <>
                <h2>Register for this event</h2>
                <p className="text-muted">Create an attendee account or sign in to register.</p>
                {error && <p className="form-error" role="alert">{error}</p>}
                <div className="auth-cta">
                  <Link
                    to={`/signup?role=attendee&redirect=${encodeURIComponent(location.pathname)}`}
                    className="btn btn-primary"
                  >
                    Create account &amp; register
                  </Link>
                  <Link
                    to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
                    className="btn btn-secondary"
                  >
                    Sign in
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2>Register for this event</h2>
                <p className="text-muted">Registering as <strong>{user.name}</strong></p>
                {error && <p className="form-error" role="alert">{error}</p>}
                <button
                  className="btn btn-primary btn-block"
                  onClick={handleRegister}
                  disabled={busy}
                >
                  {busy ? 'Registering…' : 'Register & get my ticket'}
                </button>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
