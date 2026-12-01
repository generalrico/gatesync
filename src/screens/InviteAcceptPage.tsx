import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { invites } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Event } from '../types';
import type { ApiError } from '../api';

export default function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const { user } = useAuth();
  const [accepting, setAccepting] = useState(false);
  const [ev, setEv] = useState<Event | null>(null);
  const [error, setError] = useState('');

  async function handleAccept() {
    if (!token) return;
    setAccepting(true);
    setError('');
    try {
      const data = await invites.accept(token);
      setEv(data.event);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setAccepting(false);
    }
  }

  useEffect(() => {
    if (user && !accepting && !ev && !error) {
      void handleAccept();
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ev) {
    return (
      <main className="auth-page">
        <div className="auth-card card">
          <Link to="/" className="auth-brand">Gate<span>Sync</span></Link>
          <h1>You're now gate staff!</h1>
          <p>You've been added as gate staff for <strong>{ev.title}</strong>.</p>
          <div className="form-actions mt-4">
            <Link to={`/events/${ev.eventId}/checkin`} className="btn btn-primary">Go to check-in screen</Link>
            <Link to="/dashboard" className="btn btn-secondary">Dashboard</Link>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    const redirectTo = encodeURIComponent(`/invite/${token}`);
    return (
      <main className="auth-page">
        <div className="auth-card card">
          <Link to="/" className="auth-brand">Gate<span>Sync</span></Link>
          <h1>Staff invitation</h1>
          <p>Sign in or create an account to accept this invitation and become event gate staff.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions mt-4">
            <Link to={`/signup?role=organiser&redirect=${redirectTo}`} className="btn btn-primary">Create account</Link>
            <Link to={`/login?redirect=${redirectTo}`} className="btn btn-secondary">Sign in</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card card">
        <Link to="/" className="auth-brand">Gate<span>Sync</span></Link>
        <h1>Accepting invitation…</h1>
        {accepting && <div className="loading-state"><span className="spinner" /></div>}
        {error && (
          <>
            <p className="form-error" role="alert">{error}</p>
            <Link to="/dashboard" className="btn btn-secondary mt-4">Back to dashboard</Link>
          </>
        )}
      </div>
    </main>
  );
}
