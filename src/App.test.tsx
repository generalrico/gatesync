/**
 * Frontend integration tests covering:
 * - Signup and login form rendering and submission
 * - Registration link preservation through login
 * - Auth context reflecting server responses
 *
 * These tests mock `fetch` to avoid a live server.
 */
import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthPage from './screens/AuthPage';

// ── Helpers ───────────────────────────────────────────────────────────────────

function mockFetch(responses: Record<string, { status: number; body: unknown }>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const matched = Object.entries(responses).find(([k]) => url.includes(k));
    if (!matched) {
      return new Response(JSON.stringify({ error: 'Not mocked' }), { status: 404 });
    }
    const [, { status, body }] = matched;
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'gs_session=test123; HttpOnly' },
    });
  });
}

function renderWithAuth(ui: React.ReactElement, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        {ui}
      </AuthProvider>
    </MemoryRouter>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('AuthPage — signup', () => {
  beforeEach(() => {
    mockFetch({
      '/api/auth/me': { status: 200, body: { user: null } },
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders signup form with role toggle', async () => {
    renderWithAuth(<AuthPage mode="signup" />);
    await screen.findByRole('heading', { name: 'Create your account' });
    expect(screen.getByRole('button', { name: 'Organise an event' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attend an event' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Your full name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
  });

  it('submits signup and navigates to ticket dashboard on success', async () => {
    vi.restoreAllMocks();
    mockFetch({
      '/api/auth/me': { status: 200, body: { user: null } },
      '/api/auth/signup': {
        status: 201,
        body: { user: { userId: 'USR-1', name: 'Test User', email: 'test@example.com', role: 'attendee' } },
      },
    });

    const Wrapper = () => (
      <MemoryRouter initialEntries={['/signup']}>
        <AuthProvider>
          <Routes>
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route path="/tickets" element={<div>Ticket dashboard</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    render(<Wrapper />);
    await screen.findByRole('heading', { name: 'Create your account' });

    fireEvent.click(screen.getByRole('button', { name: 'Attend an event' }));
    fireEvent.change(screen.getByPlaceholderText('Your full name'), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await screen.findByText('Ticket dashboard');
  });

  it('shows error on signup failure', async () => {
    vi.restoreAllMocks();
    mockFetch({
      '/api/auth/me': { status: 200, body: { user: null } },
      '/api/auth/signup': { status: 409, body: { error: 'An account with this email already exists.' } },
    });

    renderWithAuth(<AuthPage mode="signup" />);
    await screen.findByRole('heading', { name: 'Create your account' });

    fireEvent.change(screen.getByPlaceholderText('Your full name'), { target: { value: 'Alice' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('already exists'));
  });
});

describe('AuthPage — login', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders login form without name field', async () => {
    mockFetch({ '/api/auth/me': { status: 200, body: { user: null } } });
    renderWithAuth(<AuthPage mode="login" />);
    // Use heading role to avoid matching the submit button which also says "Sign in"
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Your full name')).not.toBeInTheDocument();
  });

  it('shows error on wrong credentials', async () => {
    mockFetch({
      '/api/auth/me': { status: 200, body: { user: null } },
      '/api/auth/login': { status: 401, body: { error: 'Email or password is incorrect.' } },
    });

    renderWithAuth(<AuthPage mode="login" />);
    await screen.findByRole('heading', { name: 'Sign in' });

    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'x@x.com' } });
    const pwd = document.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(pwd, { target: { value: 'wrongpassword' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('incorrect'));
  });
});

describe('Registration link preservation', () => {
  afterEach(() => vi.restoreAllMocks());

  it('login page passes redirect param through to the signup link', async () => {
    mockFetch({ '/api/auth/me': { status: 200, body: { user: null } } });

    const Wrapper = () => (
      <MemoryRouter initialEntries={['/login?redirect=%2Fregister%2FEVT-abc123']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    render(<Wrapper />);
    // Wait for AuthProvider to finish loading before querying the DOM
    await screen.findByRole('heading', { name: 'Sign in' });

    // The "Create account" link inside the auth-switch paragraph must carry the redirect
    const switchPara = document.querySelector('.auth-switch') as HTMLElement;
    const signupLink = switchPara.querySelector('a') as HTMLAnchorElement;
    expect(signupLink.getAttribute('href')).toContain('EVT-abc123');
  });

  it('after login navigates to redirect path', async () => {
    vi.restoreAllMocks();
    mockFetch({
      '/api/auth/me': { status: 200, body: { user: null } },
      '/api/auth/login': {
        status: 200,
        body: { user: { userId: 'USR-1', name: 'Bob', email: 'bob@example.com', role: 'attendee' } },
      },
    });

    const Wrapper = () => (
      <MemoryRouter initialEntries={['/login?redirect=%2Fregister%2FEVT-abc123']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register/EVT-abc123" element={<div>Event registration page</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    render(<Wrapper />);
    await screen.findByRole('heading', { name: 'Sign in' });

    const pwd = document.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'bob@example.com' } });
    fireEvent.change(pwd, { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByText('Event registration page');
  });
});

describe('AuthContext', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports user as null when not authenticated', async () => {
    mockFetch({ '/api/auth/me': { status: 200, body: { user: null } } });

    function ShowUser() {
      const { user, loading } = useAuth();
      if (loading) return <span>loading</span>;
      return <span>{user ? user.email : 'no-user'}</span>;
    }

    render(
      <MemoryRouter><AuthProvider><ShowUser /></AuthProvider></MemoryRouter>
    );
    await screen.findByText('no-user');
  });

  it('reports logged-in user from /api/auth/me', async () => {
    mockFetch({
      '/api/auth/me': {
        status: 200,
        body: { user: { userId: 'USR-X', name: 'Carol', email: 'carol@example.com', role: 'organiser' } },
      },
    });

    function ShowUser() {
      const { user, loading } = useAuth();
      if (loading) return <span>loading</span>;
      return <span>{user?.email ?? 'no-user'}</span>;
    }

    render(
      <MemoryRouter><AuthProvider><ShowUser /></AuthProvider></MemoryRouter>
    );
    await screen.findByText('carol@example.com');
  });
});
