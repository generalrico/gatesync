import type { User, Event, Registration, StaffInvite, StaffMember } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('/api' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
    const data: unknown = await res.json().catch(() => {
      throw new ApiError('Server is unavailable. Check that the GateSync server is running.', 503);
    });
    if (!res.ok) {
      const msg = (data as { error?: string }).error || 'Request failed.';
      throw new ApiError(msg, res.status);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Could not reach the server. Check your connection.', 0);
  } finally {
    window.clearTimeout(timeout);
  }
}

const get = <T>(path: string) => request<T>('GET', path);
const post = <T>(path: string, body: unknown) => request<T>('POST', path, body);
const put = <T>(path: string, body: unknown) => request<T>('PUT', path, body);
const del = <T>(path: string) => request<T>('DELETE', path);

// ── Auth ──────────────────────────────────────────────────────────────────────

export const auth = {
  me: () => get<{ user: User | null }>('/auth/me'),
  signup: (name: string, email: string, role: 'organiser' | 'attendee', password: string) =>
    post<{ user: User }>('/auth/signup', { name, email, role, password }),
  login: (email: string, password: string) =>
    post<{ user: User }>('/auth/login', { email, password }),
  logout: () => post<{ ok: boolean }>('/auth/logout', {}),
};

// ── Events ────────────────────────────────────────────────────────────────────

export const events = {
  list: () => get<{ events: Event[] }>('/events'),
  get: (eventId: string) => get<{ event: Event; registration: Registration | null }>(`/events/${eventId}`),
  create: (data: {
    title: string; description: string; date: string;
    time: string; venue: string; capacity: number;
  }) => post<{ event: Event }>('/events', data),
  update: (eventId: string, data: {
    title: string; description: string; date: string;
    time: string; venue: string; capacity: number; regOpen: boolean;
  }) => put<{ event: Event }>(`/events/${eventId}`, data),
  registrations: (eventId: string) =>
    get<{ registrations: (Registration & { name: string; email: string })[]; total: number; checkedIn: number; remaining: number }>(`/events/${eventId}/registrations`),
  register: (eventId: string) =>
    post<{ registration: Registration }>(`/events/${eventId}/register`, {}),
  checkin: (eventId: string, ticketId: string, gateName: string) =>
    post<{ registration: Registration & { name: string }; alreadyCheckedIn: boolean }>(`/events/${eventId}/checkin`, { ticketId, gateName }),
  createInvite: (eventId: string) =>
    post<{ token: string; expiresAt: string }>(`/events/${eventId}/invites`, {}),
  listInvites: (eventId: string) =>
    get<{ invites: StaffInvite[] }>(`/events/${eventId}/invites`),
  revokeInvite: (eventId: string, token: string) =>
    del<{ ok: boolean }>(`/events/${eventId}/invites/${token}`),
  listStaff: (eventId: string) =>
    get<{ staff: StaffMember[] }>(`/events/${eventId}/staff`),
};

// ── Invites ───────────────────────────────────────────────────────────────────

export const invites = {
  accept: (token: string) => post<{ event: Event }>('/invites/accept', { token }),
};

// ── Attendee ──────────────────────────────────────────────────────────────────

export const attendee = {
  myRegistrations: () => get<{ registrations: Registration[] }>('/my/registrations'),
  ticket: (ticketId: string) =>
    get<{ registration: Registration & { eventTitle: string; name: string } }>(`/tickets/${ticketId}`),
};
