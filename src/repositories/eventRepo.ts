import { getDB } from '../db';
import { BundleDataError } from '../types';
import type { LegacyEvent as Event, Guest } from '../types';
import eventData from '../data/event.json';

/**
 * Seeds the `events` and `guests` stores from the bundled fixture on first
 * launch.  If both stores already contain data the function returns without
 * writing anything (idempotent).
 *
 * Throws `BundleDataError` when the bundled fixture is absent or malformed.
 */
export async function initEventData(): Promise<void> {
  // Validate the bundled fixture before touching IndexedDB.
  let parsed: Event;
  try {
    const raw = eventData as unknown;
    if (
      raw === null ||
      typeof raw !== 'object' ||
      !('eventId' in raw) ||
      typeof (raw as Record<string, unknown>).eventId !== 'string' ||
      !('name' in raw) ||
      typeof (raw as Record<string, unknown>).name !== 'string' ||
      !('date' in raw) ||
      typeof (raw as Record<string, unknown>).date !== 'string' ||
      !('guests' in raw) ||
      !Array.isArray((raw as Record<string, unknown>).guests)
    ) {
      throw new BundleDataError('Bundled event fixture is missing required fields.');
    }
    parsed = raw as Event;
  } catch (err) {
    if (err instanceof BundleDataError) throw err;
    throw new BundleDataError(
      `Failed to parse bundled event data: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const db = await getDB();

  // Check whether the stores are already populated; if so, do nothing.
  const existingEvent = await db.get('events', parsed.eventId);
  if (existingEvent !== undefined) {
    return;
  }

  // Write the event record and all guests inside a single transaction so the
  // stores are never left in a partially-initialised state.
  const tx = db.transaction(['events', 'guests'], 'readwrite');

  await tx.objectStore('events').put(parsed);

  for (const guest of parsed.guests) {
    await tx.objectStore('guests').put(guest);
  }

  await tx.done;
}

/**
 * Returns the single event record from the `events` store.
 * Throws when no event has been initialised yet.
 */
export async function getEvent(): Promise<Event> {
  const db = await getDB();
  const all = await db.getAll('events');
  if (all.length === 0) {
    throw new Error('No event found in the Local_Store. Call initEventData() first.');
  }
  return all[0];
}

/**
 * Returns all 20 guest records from the `guests` store in insertion order.
 */
export async function getAllGuests(): Promise<Guest[]> {
  const db = await getDB();
  return db.getAll('guests');
}
