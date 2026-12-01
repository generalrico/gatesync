import { getDB } from '../db';
import type { Guest } from '../types';

const MAX_RESULTS = 50;

/**
 * Searches the `guests` store for guests whose `name` contains `query`
 * (case-insensitive).  Uses a full cursor scan of the `by_name` index,
 * which is fast enough for the fixed 20-row guest list.
 *
 * Returns up to 50 matching guests.
 *
 * Requirements: 4.2, 4.3, 4.5
 */
export async function searchGuests(query: string): Promise<Guest[]> {
  const db = await getDB();
  const lowerQuery = query.toLowerCase();
  const results: Guest[] = [];

  const index = db.transaction('guests', 'readonly').store.index('by_name');
  let cursor = await index.openCursor();

  while (cursor !== null && results.length < MAX_RESULTS) {
    if (cursor.value.name.toLowerCase().includes(lowerQuery)) {
      results.push(cursor.value);
    }
    cursor = await cursor.continue();
  }

  return results;
}
