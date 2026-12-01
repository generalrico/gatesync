// ── Platform types (server-aligned) ──────────────────────────────────────────

export interface User {
  userId: string;
  name: string;
  email: string;
  role: 'organiser' | 'attendee';
}

export interface Event {
  eventId: string;
  organiserId: string;
  title: string;
  description: string;
  date: string;        // YYYY-MM-DD
  time: string;
  venue: string;
  capacity: number;
  regOpen: boolean;
  registeredCount: number;
  checkedInCount: number;
  remaining: number;
  createdAt: string;
}

export interface Registration {
  regId: string;
  eventId: string;
  userId: string;
  ticketId: string;
  registeredAt: string;
  checkedInAt: string | null;
  checkInGate: string | null;
  checkInStaff: string | null;
  // Joined fields (sometimes present)
  name?: string;
  email?: string;
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
  eventVenue?: string;
}

export interface StaffInvite {
  token: string;
  expiresAt: string;
  usedBy: string | null;
  usedByName: string | null;
  revokedAt: string | null;
}

export interface StaffMember {
  userId: string;
  name: string;
  email: string;
  addedAt: string;
}

// ── Legacy offline demo types (preserved for offline screens) ─────────────────

export interface LegacyEvent {
  eventId: string;
  name: string;
  date: string;
  guests: Guest[];
}

/** Alias kept for legacy offline demo compatibility. */
export interface Guest {
  ticketId: string;
  name: string;
}

export interface DeviceConfig {
  deviceId: string;
  gateName: string;
}

export interface CheckInRecord {
  recordId: string;
  ticketId: string;
  deviceId: string;
  gateName: string;
  eventId: string;
  timestamp: string;
  duplicateFlag: boolean;
}

export interface ExchangePayload {
  eventId: string;
  transferId?: string;
  totalFrames: number;
  frameIndex: number;
  records: CheckInRecord[];
}

export interface MergeSummary {
  inserted: number;
  skipped: number;
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface StorageError {
  operation: string;
  message: string;
}

export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export class BundleDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BundleDataError';
  }
}

import type { DBSchema } from 'idb';

export interface GateSyncDB extends DBSchema {
  device_config: { key: string; value: DeviceConfig };
  events: { key: string; value: LegacyEvent };
  guests: { key: string; value: Guest; indexes: { by_name: string } };
  checkin_records: { key: string; value: CheckInRecord; indexes: { by_ticket: string } };
}
