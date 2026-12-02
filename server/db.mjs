/**
 * Database adapter layer.
 *
 * Returns a unified async interface regardless of whether the backing store
 * is SQLite (local dev / tests, when DATABASE_URL is absent) or PostgreSQL
 * (Neon / Render production, when DATABASE_URL is set).
 *
 * All methods return Promises so server code can await them uniformly.
 *
 * SQL dialect used throughout: PostgreSQL ($1 placeholders, BOOLEAN type).
 * The SQLite adapter translates automatically at call time.
 */

import {resolve, dirname} from 'node:path';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ── Schema (PostgreSQL dialect) ───────────────────────────────────────────────
// Written as individual statements so both adapters can execute them one by one.

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    "userId"       TEXT PRIMARY KEY,
    "name"         TEXT NOT NULL,
    "email"        TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role"         TEXT NOT NULL CHECK("role" IN ('organiser','attendee')),
    "createdAt"    TEXT NOT NULL
  )`,
  // Case-insensitive unique email — expressed as a unique index so both
  // PostgreSQL (LOWER function) and SQLite (COLLATE NOCASE) can be handled
  // by each adapter's setup() rather than in the CREATE TABLE statement.
  `CREATE TABLE IF NOT EXISTS events (
    "eventId"     TEXT PRIMARY KEY,
    "organiserId" TEXT NOT NULL REFERENCES users("userId"),
    "title"       TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "date"        TEXT NOT NULL,
    "time"        TEXT NOT NULL DEFAULT '',
    "venue"       TEXT NOT NULL DEFAULT '',
    "capacity"    INTEGER NOT NULL DEFAULT 100,
    "regOpen"     BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt"   TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS registrations (
    "regId"        TEXT PRIMARY KEY,
    "eventId"      TEXT NOT NULL REFERENCES events("eventId"),
    "userId"       TEXT NOT NULL REFERENCES users("userId"),
    "ticketId"     TEXT NOT NULL UNIQUE,
    "checkedInAt"  TEXT,
    "checkInGate"  TEXT,
    "checkInStaff" TEXT,
    "registeredAt" TEXT NOT NULL,
    UNIQUE("eventId","userId")
  )`,
  `CREATE TABLE IF NOT EXISTS staff_invites (
    "token"      TEXT PRIMARY KEY,
    "eventId"    TEXT NOT NULL REFERENCES events("eventId"),
    "createdBy"  TEXT NOT NULL REFERENCES users("userId"),
    "expiresAt"  TEXT NOT NULL,
    "usedBy"     TEXT REFERENCES users("userId"),
    "revokedAt"  TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS event_staff (
    "eventId" TEXT NOT NULL REFERENCES events("eventId"),
    "userId"  TEXT NOT NULL REFERENCES users("userId"),
    "addedAt" TEXT NOT NULL,
    PRIMARY KEY("eventId","userId")
  )`,
];

// ── PostgreSQL adapter ────────────────────────────────────────────────────────

async function createPgAdapter(databaseUrl) {
  // Dynamic import so pg is only loaded when DATABASE_URL is present.
  // This keeps the SQLite-only path free of pg's native bindings.
  const pg = await import('pg');
  const Pool = pg.default?.Pool ?? pg.Pool;

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: {rejectUnauthorized: true},
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // Fail startup immediately if the connection string is wrong or unreachable.
  {
    const client = await pool.connect();
    client.release();
  }

  function nr(row) {
    // pg returns JS booleans for BOOLEAN columns natively — nothing to coerce.
    return row ?? undefined;
  }

  async function query(sql, params = []) {
    const r = await pool.query(sql, params);
    return {rows: (r.rows ?? []).map(nr), rowCount: r.rowCount ?? 0};
  }
  async function run(sql, params = []) {
    const r = await pool.query(sql, params);
    return {rowCount: r.rowCount ?? 0};
  }
  async function get(sql, params = []) {
    const r = await pool.query(sql, params);
    return r.rows.length > 0 ? nr(r.rows[0]) : undefined;
  }
  async function all(sql, params = []) {
    const r = await pool.query(sql, params);
    return (r.rows ?? []).map(nr);
  }
  async function transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const tx = {
        query: async (sql, p = []) => { const r = await client.query(sql, p); return {rows: (r.rows ?? []).map(nr), rowCount: r.rowCount ?? 0}; },
        run:   async (sql, p = []) => { const r = await client.query(sql, p); return {rowCount: r.rowCount ?? 0}; },
        get:   async (sql, p = []) => { const r = await client.query(sql, p); return r.rows.length > 0 ? nr(r.rows[0]) : undefined; },
        all:   async (sql, p = []) => { const r = await client.query(sql, p); return (r.rows ?? []).map(nr); },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
  async function setup() {
    for (const stmt of SCHEMA_STATEMENTS) {
      await pool.query(stmt);
    }
    // Case-insensitive unique index on email (PostgreSQL: use LOWER function)
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (LOWER("email"))`);
  }
  async function close() { await pool.end(); }

  return {query, run, get, all, transaction, setup, close, dialect: 'pg'};
}

// ── SQLite adapter ────────────────────────────────────────────────────────────

async function createSqliteAdapter(dbPath) {
  // Dynamic import so this only loads when no DATABASE_URL is set.
  const {DatabaseSync} = await import('node:sqlite');

  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), {recursive: true});

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;`);

  // Rewrite PostgreSQL $N placeholders → ? and coerce boolean params to 0/1.
  function rw(sql, params) {
    const s = sql.replace(/\$\d+/g, '?');
    const p = params.map(v => (v === true ? 1 : v === false ? 0 : v));
    return {s, p};
  }

  // Normalise a SQLite row: convert integer regOpen (0/1) to JS boolean.
  function nr(row) {
    if (!row) return undefined;
    if ('regOpen' in row) row.regOpen = row.regOpen === 1 || row.regOpen === true;
    return row;
  }

  // Adapt the schema for SQLite: BOOLEAN → INTEGER (no functional index syntax needed
  // since we handle email uniqueness via a separate CREATE UNIQUE INDEX below).
  function adaptSchema(stmt) {
    return stmt.replace(/\bBOOLEAN\b/g, 'INTEGER');
  }

  function run(sql, params = []) {
    const {s, p} = rw(sql, params);
    const info = sqlite.prepare(s).run(...p);
    return Promise.resolve({rowCount: info.changes ?? 0});
  }
  function get(sql, params = []) {
    const {s, p} = rw(sql, params);
    return Promise.resolve(nr(sqlite.prepare(s).get(...p)));
  }
  function all(sql, params = []) {
    const {s, p} = rw(sql, params);
    const rows = sqlite.prepare(s).all(...p);
    return Promise.resolve(rows.map(nr));
  }
  function query(sql, params = []) {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH')) {
      const {s, p} = rw(sql, params);
      const rows = sqlite.prepare(s).all(...p);
      return Promise.resolve({rows: rows.map(nr), rowCount: rows.length});
    }
    const {s, p} = rw(sql, params);
    const info = sqlite.prepare(s).run(...p);
    return Promise.resolve({rows: [], rowCount: info.changes ?? 0});
  }
  async function transaction(fn) {
    // SQLite DatabaseSync is synchronous; the transaction callback is awaited
    // sequentially so this is safe as long as fn doesn't do I/O outside the tx.
    const tx = {run, get, all, query};
    return fn(tx);
  }
  function setup() {
    for (const stmt of SCHEMA_STATEMENTS) {
      sqlite.exec(adaptSchema(stmt));
    }
    // Case-insensitive unique index on email (SQLite: COLLATE NOCASE)
    sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (LOWER("email"))`);
    return Promise.resolve();
  }
  function close() { sqlite.close(); return Promise.resolve(); }

  return {query, run, get, all, transaction, setup, close, dialect: 'sqlite'};
}

// ── Public factory ────────────────────────────────────────────────────────────

/**
 * Create a database adapter.
 *
 * Pass `databaseUrl` to use PostgreSQL (Neon / Render).
 * Omit it (or leave undefined) to use SQLite at `dbPath`.
 *
 * Throws immediately if PostgreSQL is configured but cannot connect.
 */
export async function createDb({databaseUrl, dbPath} = {}) {
  if (databaseUrl) {
    return createPgAdapter(databaseUrl);
  }
  const resolvedPath = dbPath ?? resolve(root, 'data/gatesync.sqlite');
  return createSqliteAdapter(resolvedPath);
}
