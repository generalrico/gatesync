import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { type ReactNode, useState } from 'react';
import GatewayAnimation from '../components/GatewayAnimation';
import StarField from '../components/StarField';
import FadeIn from '../components/FadeIn';
import { useMotionActivity } from '../hooks/useMotionActivity';
import { useCardSpotlight } from '../hooks/useCardSpotlight';
import { TicketIcon, UsersIcon, CheckCircleIcon } from '../components/GsIcons';

export default function WelcomePage() {
  const { user } = useAuth();
  const { ref, active, reduced } = useMotionActivity<HTMLDivElement>();
  const [paused, setPaused] = useState(false);

  return (
    <main className="welcome-page">
      <div ref={ref} className="welcome-hero" data-motion={active && !paused ? 'running' : 'paused'}>
        <StarField />
        <GatewayAnimation className="welcome-gateway" />

        <div className="welcome-brand">Gate<span>Sync</span></div>
        <h1>Event registration and check-in,<br />every entrance accounted for.</h1>
        <p className="welcome-sub">
          Create events, share registration links, and scan QR tickets at the
          gate — with live updates across every device.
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
            <Link to="/signup?role=attendee" className="btn btn-secondary btn-lg">Attend an event</Link>
          </div>
        )}
        <button type="button" className="motion-toggle" aria-pressed={paused}
          disabled={reduced} onClick={() => setPaused(value => !value)}>
          {reduced ? 'Reduced motion on' : paused ? 'Resume animation' : 'Pause animation'}
        </button>
      </div>

      <div className="welcome-features">
        <FeatureCard>
          <div className="feature-icon">
            <CheckCircleIcon size={26} />
          </div>
          <h3>Create and manage events</h3>
          <p>
            Set a title, venue, date and capacity. Open or close registration at
            any time. Each event gets its own shareable link.
          </p>
        </FeatureCard>
        <FeatureCard>
          <div className="feature-icon">
            <TicketIcon size={26} />
          </div>
          <h3>QR admission tickets</h3>
          <p>
            Attendees register, then view their unique QR ticket in-browser.
            No email needed. Print or show it on a phone at the gate.
          </p>
        </FeatureCard>
        <FeatureCard>
          <div className="feature-icon">
            <UsersIcon size={26} />
          </div>
          <h3>Multi-gate live check-in</h3>
          <p>
            Staff scan or enter ticket IDs. All dashboards update in real time.
            Duplicate entries are blocked server-side.
          </p>
        </FeatureCard>
      </div>

      {!user && (
        <div className="welcome-auth-links">
          Already have an account?{' '}
          <Link to="/login">Sign in</Link>
        </div>
      )}
    </main>
  );
}

function FeatureCard({ children }: { children: ReactNode }) {
  const ref = useCardSpotlight<HTMLDivElement>();
  return <FadeIn><div ref={ref} className="feature-card has-spotlight">{children}</div></FadeIn>;
}
