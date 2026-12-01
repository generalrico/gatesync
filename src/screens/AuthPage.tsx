import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { auth } from '../api';
import { useAuth } from '../context/AuthContext';
import type { ApiError } from '../api';

type Mode = 'login' | 'signup';

export default function AuthPage({ mode }: { mode: Mode }) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const roleParam = params.get('role') === 'organiser' ? 'organiser' : 'attendee';
  const redirect = params.get('redirect') || '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'organiser' | 'attendee'>(roleParam);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Redirect if already signed in
  useEffect(() => {
    if (user) {
      navigateAfterAuth(user.role);
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  function navigateAfterAuth(userRole: string) {
    if (redirect) {
      navigate(decodeURIComponent(redirect), { replace: true });
    } else if (userRole === 'organiser') {
      navigate('/dashboard', { replace: true });
    } else {
      navigate('/tickets', { replace: true });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signup') {
        const data = await auth.signup(name.trim(), email.trim(), role, password);
        setUser(data.user);
        navigateAfterAuth(data.user.role);
      } else {
        const data = await auth.login(email.trim(), password);
        setUser(data.user);
        navigateAfterAuth(data.user.role);
      }
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  const isSignup = mode === 'signup';
  const redirectQuery = redirect ? `&redirect=${encodeURIComponent(redirect)}` : '';

  return (
    <main className="auth-page">
      <div className="auth-card card">
        <Link to="/" className="auth-brand">Gate<span>Sync</span></Link>

        <h1>{isSignup ? 'Create your account' : 'Sign in'}</h1>

        {isSignup && (
          <div className="role-toggle">
            <button
              type="button"
              className={`role-btn${role === 'organiser' ? ' active' : ''}`}
              onClick={() => setRole('organiser')}
            >
              Organise an event
            </button>
            <button
              type="button"
              className={`role-btn${role === 'attendee' ? ' active' : ''}`}
              onClick={() => setRole('attendee')}
            >
              Attend an event
            </button>
          </div>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} noValidate className="auth-form">
          {isSignup && (
            <label className="field-label">
              Full name
              <input
                className="input"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                maxLength={100}
                autoComplete="name"
                placeholder="Your full name"
              />
            </label>
          )}

          <label className="field-label">
            Email address
            <input
              className="input"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>

          <label className="field-label">
            Password
            <input
              className="input"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={isSignup ? 8 : 1}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              placeholder={isSignup ? 'At least 8 characters' : ''}
            />
          </label>

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : (isSignup ? 'Create account' : 'Sign in')}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? (
            <>Already have an account? <Link to={`/login?${redirectQuery}`}>Sign in</Link></>
          ) : (
            <>New to GateSync? <Link to={`/signup?role=${roleParam}${redirectQuery}`}>Create account</Link></>
          )}
        </p>
      </div>
    </main>
  );
}
