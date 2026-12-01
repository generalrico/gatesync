/**
 * StaffCheckinPage UI tests.
 *
 * Covers:
 * - Typing then clearing a ticket ID without submitting creates no admission call.
 * - Submitting a valid ticket checks in once; re-submitting the same ID returns
 *   "Already checked in" without a second successful admission.
 * - Submitting an unknown ticket shows an error and no success result.
 */
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import StaffCheckinPage from '../screens/StaffCheckinPage';

// ── EventSource stub ──────────────────────────────────────────────────────────
// jsdom does not implement EventSource. Provide a no-op stub so the SSE
// effect in StaffCheckinPage does not throw.

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  _listeners: Record<string, Array<(e: Event) => void>> = {};
  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }
  addEventListener(_type: string, _fn: (e: Event) => void) {}
  close() {}
}

// ── Fetch mock helpers ────────────────────────────────────────────────────────

const EVENT_ID = 'EVT-TEST-001';

const MOCK_EVENT = {
  eventId: EVENT_ID,
  organiserId: 'USR-ORG',
  title: 'Test Event',
  description: '',
  date: '2099-06-01',
  time: '10:00',
  venue: 'Test Venue',
  capacity: 100,
  regOpen: true,
  registeredCount: 1,
  checkedInCount: 0,
  remaining: 99,
  createdAt: new Date().toISOString(),
};

const MOCK_USER = {
  userId: 'USR-ORG',
  name: 'Gate Staff',
  email: 'staff@example.com',
  role: 'organiser' as const,
};

function makeReg(ticketId: string, checkedIn = false) {
  return {
    regId: 'REG-001',
    eventId: EVENT_ID,
    userId: 'USR-ATT',
    ticketId,
    registeredAt: new Date().toISOString(),
    checkedInAt: checkedIn ? new Date().toISOString() : null,
    checkInGate: checkedIn ? 'Main' : null,
    checkInStaff: checkedIn ? 'Gate Staff' : null,
    name: 'Alice Attendee',
  };
}

function mockFetch(overrides: Record<string, { status: number; body: unknown }> = {}) {
  const defaults: Record<string, { status: number; body: unknown }> = {
    '/api/auth/me': { status: 200, body: { user: MOCK_USER } },
    [`/api/events/${EVENT_ID}`]: { status: 200, body: { event: MOCK_EVENT, registration: null } },
  };
  const responses = { ...defaults, ...overrides };

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    // Match longest key first to avoid /api/events/EVT-TEST-001 matching /api/events
    const matched = Object.entries(responses)
      .sort((a, b) => b[0].length - a[0].length)
      .find(([k]) => url.includes(k));
    if (!matched) {
      return new Response(JSON.stringify({ error: 'Not mocked: ' + url }), { status: 404 });
    }
    const [, { status, body }] = matched;
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

// ── Render helper ─────────────────────────────────────────────────────────────

function renderCheckinPage() {
  return render(
    <MemoryRouter initialEntries={[`/events/${EVENT_ID}/checkin`]}>
      <AuthProvider>
        <Routes>
          <Route path="/events/:eventId/checkin" element={<StaffCheckinPage />} />
          <Route path="/dashboard" element={<div>Dashboard</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('StaffCheckinPage — manual ticket entry', () => {
  it('typing then clearing a ticket ID without submitting makes no checkin call', async () => {
    const fetchSpy = mockFetch();
    renderCheckinPage();

    // Wait for the event to load and the page to render
    await screen.findByText('Test Event');

    // Set a gate name so the form is enabled
    fireEvent.change(screen.getByPlaceholderText('e.g. Main Entrance, Gate A'), {
      target: { value: 'Main Gate' },
    });

    // Type a ticket ID into the manual entry input
    const ticketInput = screen.getByPlaceholderText('TKT-…');
    fireEvent.change(ticketInput, { target: { value: 'TKT-ABCDEF' } });

    // Clear it without submitting
    fireEvent.change(ticketInput, { target: { value: '' } });

    // The Check in button is disabled when input is empty
    expect(screen.getByRole('button', { name: 'Check in' })).toBeDisabled();

    // No call to the checkin endpoint was made
    const checkinCalls = fetchSpy.mock.calls.filter(([input]) =>
      String(typeof input === 'string' ? input : input.toString()).includes('/checkin'),
    );
    expect(checkinCalls).toHaveLength(0);
  });

  it('checks in a valid ticket once; second submission shows Already checked in', async () => {
    const TICKET = 'TKT-VALID01';
    // First call: success. Second call: already checked in.
    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(typeof input === 'string' ? input : input.toString());
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify({ user: MOCK_USER }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes(`/api/events/${EVENT_ID}/checkin`)) {
        callCount++;
        const alreadyCheckedIn = callCount > 1;
        return new Response(
          JSON.stringify({ registration: makeReg(TICKET, true), alreadyCheckedIn }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes(`/api/events/${EVENT_ID}`)) {
        return new Response(
          JSON.stringify({ event: MOCK_EVENT, registration: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ error: 'not mocked: ' + url }), { status: 404 });
    });

    renderCheckinPage();
    await screen.findByText('Test Event');

    fireEvent.change(screen.getByPlaceholderText('e.g. Main Entrance, Gate A'), {
      target: { value: 'Main Gate' },
    });

    const ticketInput = screen.getByPlaceholderText('TKT-…');

    // First submission: success
    fireEvent.change(ticketInput, { target: { value: TICKET } });
    fireEvent.click(screen.getByRole('button', { name: 'Check in' }));

    // Result shows the guest name and a non-warning result
    await screen.findByText('Alice Attendee');
    const firstResult = screen.getByText('Alice Attendee').closest('.checkin-result');
    expect(firstResult).not.toHaveClass('result-warning');
    expect(firstResult).toHaveClass('result-success');

    // Clear the result for the second attempt
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    // Second submission: already checked in
    fireEvent.change(ticketInput, { target: { value: TICKET } });
    fireEvent.click(screen.getByRole('button', { name: 'Check in' }));

    await screen.findByText(/already checked in/i);
    const secondResult = screen.getByText('Alice Attendee').closest('.checkin-result');
    expect(secondResult).toHaveClass('result-warning');
    expect(secondResult).not.toHaveClass('result-success');

    // Exactly two calls to the checkin endpoint
    expect(callCount).toBe(2);
  });

  it('shows an error and no success result when the ticket is unknown', async () => {
    const TICKET = 'TKT-UNKNOWN';
    mockFetch({
      [`/api/events/${EVENT_ID}/checkin`]: {
        status: 404,
        body: { error: 'Ticket not found.' },
      },
    });

    renderCheckinPage();
    await screen.findByText('Test Event');

    fireEvent.change(screen.getByPlaceholderText('e.g. Main Entrance, Gate A'), {
      target: { value: 'Main Gate' },
    });

    const ticketInput = screen.getByPlaceholderText('TKT-…');
    fireEvent.change(ticketInput, { target: { value: TICKET } });
    fireEvent.click(screen.getByRole('button', { name: 'Check in' }));

    // Error message appears
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Ticket not found'),
    );

    // No success result card rendered
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  });
});
