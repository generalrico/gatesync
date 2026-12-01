import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

// ── Lazy screens ──────────────────────────────────────────────────────────────
const WelcomePage      = React.lazy(() => import('./screens/WelcomePage'));
const AuthPage         = React.lazy(() => import('./screens/AuthPage'));
const OrgDashboard     = React.lazy(() => import('./screens/OrgDashboard'));
const EventFormPage    = React.lazy(() => import('./screens/EventFormPage'));
const EventManagePage  = React.lazy(() => import('./screens/EventManagePage'));
const RegisterPage     = React.lazy(() => import('./screens/RegisterPage'));
const AttendeeDashboard = React.lazy(() => import('./screens/AttendeeDashboard'));
const StaffCheckinPage = React.lazy(() => import('./screens/StaffCheckinPage'));
const InviteAcceptPage = React.lazy(() => import('./screens/InviteAcceptPage'));

// ── Guards ────────────────────────────────────────────────────────────────────

function RequireAuth({ children, role }: { children: React.ReactNode; role?: 'organiser' | 'attendee' }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loading"><span className="spinner" /></div>;
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  if (role && user.role !== role) return <Navigate to={user.role === 'organiser' ? '/dashboard' : '/tickets'} replace />;
  return <>{children}</>;
}

// ── App ───────────────────────────────────────────────────────────────────────

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) return <div className="page-loading"><span className="spinner" /></div>;

  return (
    <Suspense fallback={<div className="page-loading"><span className="spinner" /></div>}>
      <Routes>
        {/* Public */}
        <Route path="/" element={<WelcomePage />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register/:eventId" element={<RegisterPage />} />
        <Route path="/invite/:token" element={<InviteAcceptPage />} />

        {/* Organiser */}
        <Route path="/dashboard" element={
          <RequireAuth role="organiser"><OrgDashboard /></RequireAuth>
        } />
        <Route path="/events/new" element={
          <RequireAuth role="organiser"><EventFormPage /></RequireAuth>
        } />
        <Route path="/events/:eventId/edit" element={
          <RequireAuth role="organiser"><EventFormPage editMode /></RequireAuth>
        } />
        <Route path="/events/:eventId/manage" element={
          <RequireAuth role="organiser"><EventManagePage /></RequireAuth>
        } />
        <Route path="/events/:eventId/checkin" element={
          <RequireAuth><StaffCheckinPage /></RequireAuth>
        } />

        {/* Attendee */}
        <Route path="/tickets" element={
          <RequireAuth role="attendee"><AttendeeDashboard /></RequireAuth>
        } />

        {/* Catch-all */}
        <Route path="*" element={
          user
            ? <Navigate to={user.role === 'organiser' ? '/dashboard' : '/tickets'} replace />
            : <Navigate to="/" replace />
        } />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
