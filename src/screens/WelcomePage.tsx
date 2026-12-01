import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function WelcomePage() {
  const { user } = useAuth();

  return (
    <main className="welcome-page">
      <div className="welcome-hero">
        <div className="welcome-brand">Gate<span>Sync</span></div>
        <h1>Event registration and check-in, done right.</h1>
        <p className="welcome-sub">
          Create events, share registration links, scan QR tickets at the gate —
          all from one platform.
        </p>
        {user ? (
          <div className="welcome-actions">
            {user.role === 'organiser' ? (
              <Link to="/dashboard" className="btn btn-primary btn-lg">Go to dashboard</Link>
            ) : (
              <Link to="/tickets" className="btn btn-primary btn-lg">My tickets</Link>
            )}
          </div>
        ) : (
          <div className="welcome-actions">
            <Link to="/signup?role=organiser" className="btn btn-primary btn-lg">Organise an event</Link>
            <Link to="/signup?role=attendee" className="btn btn-outline btn-lg">Attend an event</Link>
          </div>
        )}
      </div>

      <div className="welcome-features">
        <div className="feature-card">
          <div className="feature-icon">📋</div>
          <h3>Create events</h3>
          <p>Set up your event with a title, venue, date and capacity. Share a unique registration link with attendees.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🎟</div>
          <h3>QR tickets</h3>
          <p>Attendees receive a unique QR code ticket after registering. No email needed — view it in-browser.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">⚡</div>
          <h3>Fast check-in</h3>
          <p>Gate staff scan or enter ticket IDs. Live updates keep all devices in sync. Duplicate entries are blocked.</p>
        </div>
      </div>

      {!user && (
        <div className="welcome-auth-links">
          Already have an account? <Link to="/login">Sign in</Link>
        </div>
      )}
    </main>
  );
}
