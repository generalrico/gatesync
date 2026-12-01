import { getDB } from './db';
import { validatePayload } from './importValidation';
import eventData from './data/event.json';
import type { CheckInRecord, MergeSummary } from './types';
const identity = (r: CheckInRecord) => JSON.stringify([r.recordId, r.ticketId, r.deviceId, r.gateName, r.eventId, r.timestamp]);

/** All writes, conflict checks and duplicate flags share one atomic transaction. */
export async function merge(incoming: CheckInRecord[]): Promise<MergeSummary> {
  const valid = validatePayload({eventId: eventData.eventId, totalFrames: 1, frameIndex: 0, records: incoming}, eventData.eventId);
  if (!valid.ok) throw new Error(valid.error.message);
  const db = await getDB();
  const tx = db.transaction('checkin_records', 'readwrite');
  const done = tx.done;
  // Handle abort rejection even if the failing request rejects before tx.done is awaited.
  void done.catch(() => {});
  let inserted = 0, skipped = 0;
  try {
    for (const record of valid.value.records) {
      const existing = await tx.store.get(record.recordId);
      if (existing) {
        if (identity(existing) !== identity(record)) throw new Error('Conflicting data for an existing record ID. Nothing was imported.');
        skipped++; continue;
      }
      const sameTicket = await tx.store.index('by_ticket').getAll(record.ticketId);
      const flagged = sameTicket.some(r => r.gateName !== record.gateName);
      await tx.store.add({...record, duplicateFlag: flagged});
      if (flagged) for (const r of sameTicket) await tx.store.put({...r, duplicateFlag: true});
      inserted++;
    }
    await done;
    return {inserted, skipped};
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have aborted */ }
    await done.catch(() => {});
    throw error;
  }
}
