import type { ExchangePayload, ValidationError, Result, CheckInRecord } from './types';
import eventData from './data/event.json';
const tickets = new Set(eventData.guests.map(g => g.ticketId));
const fail = (field: string, message: string): Result<never, ValidationError> => ({ok: false, error: {field, message}});
export function validatePayload(raw: unknown, localEventId: string): Result<ExchangePayload, ValidationError> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('root', 'Expected an export object.');
  const p = raw as Record<string, unknown>;
  if (p.eventId !== localEventId) return fail('eventId', 'This export belongs to a different event.');
  if (!Number.isSafeInteger(p.totalFrames) || Number(p.totalFrames) < 1 || Number(p.totalFrames) > 10000) return fail('totalFrames', 'Invalid frame count.');
  if (!Number.isSafeInteger(p.frameIndex) || Number(p.frameIndex) < 0 || Number(p.frameIndex) >= Number(p.totalFrames)) return fail('frameIndex', 'Invalid frame number.');
  if (p.transferId !== undefined && (typeof p.transferId !== 'string' || !p.transferId.trim() || p.transferId.length > 100)) return fail('transferId', 'Invalid transfer ID.');
  if (Number(p.totalFrames) > 1 && !p.transferId) return fail('transferId', 'Multi-frame exports need a transfer ID. Export again using this version.');
  if (!Array.isArray(p.records) || p.records.length > 30000) return fail('records', 'Invalid records array.');
  const records: CheckInRecord[] = [];
  for (const [i, value] of p.records.entries()) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(`records[${i}]`, 'Invalid check-in record.');
    const r = value as Record<string, unknown>;
    for (const key of ['recordId', 'ticketId', 'deviceId', 'gateName', 'eventId', 'timestamp']) {
      if (typeof r[key] !== 'string' || !r[key].trim() || r[key].length > (key === 'gateName' ? 50 : 128)) return fail(`records[${i}].${key}`, `Missing or invalid ${key}.`);
    }
    if (r.eventId !== localEventId) return fail('eventId', 'A record belongs to a different event.');
    if (!tickets.has(String(r.ticketId))) return fail('ticketId', 'Export contains an unknown ticket.');
    if (!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(String(r.timestamp)) || !Number.isFinite(Date.parse(String(r.timestamp)))) return fail('timestamp', 'Invalid UTC timestamp.');
    if (typeof r.duplicateFlag !== 'boolean') return fail('duplicateFlag', 'Invalid duplicate flag.');
    records.push({recordId: String(r.recordId), ticketId: String(r.ticketId), deviceId: String(r.deviceId), gateName: String(r.gateName), eventId: localEventId, timestamp: String(r.timestamp), duplicateFlag: r.duplicateFlag});
  }
  return {ok: true, value: {eventId: localEventId, transferId: p.transferId as string | undefined, totalFrames: Number(p.totalFrames), frameIndex: Number(p.frameIndex), records}};
}
