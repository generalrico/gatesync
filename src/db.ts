import { openDB, type IDBPDatabase } from 'idb';
import type { GateSyncDB } from './types';

const DB_NAME = 'gatesync_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<GateSyncDB>> | null = null;

/**
 * Returns a shared promise for the open `gatesync_db` database.
 * The same promise is reused on every subsequent call (singleton).
 */
export function getDB(): Promise<IDBPDatabase<GateSyncDB>> {
  if (!dbPromise) {
    dbPromise = openDB<GateSyncDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // device_config — single-row store; key is deviceId
        db.createObjectStore('device_config', { keyPath: 'deviceId' });

        // events — one bundled event; key is eventId
        db.createObjectStore('events', { keyPath: 'eventId' });

        // guests — 20 rows; supports case-insensitive name search via cursor
        const guests = db.createObjectStore('guests', { keyPath: 'ticketId' });
        guests.createIndex('by_name', 'name', { unique: false });

        // checkin_records — main mutable store
        const records = db.createObjectStore('checkin_records', { keyPath: 'recordId' });
        records.createIndex('by_ticket', 'ticketId', { unique: false });

      },
    });
  }
  return dbPromise;
}
