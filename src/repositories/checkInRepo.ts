import { getDB } from '../db';
import { validatePayload } from '../importValidation';
import eventData from '../data/event.json';
import type { CheckInRecord, StorageError } from '../types';

/**
 * Writes a CheckInRecord to the checkin_records store in a readwrite transaction.
 * Throws a StorageError if the write fails.
 */
export async function saveRecord(record: CheckInRecord): Promise<void> {
  try {
    const valid = validatePayload({eventId: eventData.eventId, totalFrames: 1, frameIndex: 0, records: [record]}, eventData.eventId);
    if (!valid.ok) throw new Error(valid.error.message);
    const db = await getDB();
    const tx = db.transaction('checkin_records', 'readwrite');
    const done = tx.done;
    void done.catch(() => {});
    try {
      // The check and write share one transaction, including across open tabs.
      if (await tx.store.index('by_ticket').get(record.ticketId)) throw new Error('This ticket was already checked in. Close this dialog and search again.');
      await tx.store.add({...valid.value.records[0], duplicateFlag: false});
      await done;
    } catch (error) {
      try {tx.abort();} catch { /* transaction already finished */ }
      await done.catch(() => {});
      throw error;
    }
  } catch (cause) {
    const err: StorageError = {
      operation: 'saveRecord',
      message: cause instanceof Error ? cause.message : String(cause),
    };
    throw err;
  }
}

/**
 * Reads a single CheckInRecord by its recordId primary key.
 * Returns undefined if no record with that key exists.
 */
export async function getRecord(recordId: string): Promise<CheckInRecord | undefined> {
  const db = await getDB();
  return db.get('checkin_records', recordId);
}

/**
 * Returns every record in the checkin_records store.
 */
export async function getAllRecords(): Promise<CheckInRecord[]> {
  const db = await getDB();
  return db.getAll('checkin_records');
}

/**
 * Counts distinct ticketId values across all records.
 * Opens a cursor on the by_ticket index, collects unique ticketIds into a Set,
 * and returns the Set's size.
 */
export async function countDistinctTickets(): Promise<number> {
  const db = await getDB();
  const index = db.transaction('checkin_records', 'readonly').store.index('by_ticket');
  const seen = new Set<string>();
  let cursor = await index.openCursor();
  while (cursor) {
    seen.add(cursor.value.ticketId);
    cursor = await cursor.continue();
  }
  return seen.size;
}

/**
 * Returns all records where duplicateFlag === true using the by_duplicate index.
 */
export async function getFlaggedRecords(): Promise<CheckInRecord[]> {
  return (await getAllRecords()).filter(record => record.duplicateFlag);
}
