import {createServer} from 'node:http';
import {randomBytes, createHash, timingSafeEqual, pbkdf2Sync} from 'node:crypto';
import {readFileSync, existsSync} from 'node:fs';
import {resolve, dirname, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDb} from './db.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ── Crypto helpers ────────────────────────────────────────────────────────────

function secret() { return randomBytes(24).toString('hex'); }
function hex(value) { return createHash('sha256').update(value).digest('hex'); }
function hashPassword(password, salt) {
  return pbkdf2Sync(password, salt, 310000, 32, 'sha256').toString('hex');
}
function newPasswordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${hashPassword(password, salt)}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = hashPassword(password, salt);
  return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

// ── SSE broker ────────────────────────────────────────────────────────────────

class SSEBroker {
  constructor() { this.channels = new Map(); }
  subscribe(eventId, res) {
    if (!this.channels.has(eventId)) this.channels.set(eventId, new Set());
    this.channels.get(eventId).add(res);
  }
  unsubscribe(eventId, res) {
    const ch = this.channels.get(eventId);
    if (ch) { ch.delete(res); if (ch.size === 0) this.channels.delete(eventId); }
  }
  publish(eventId, type, data) {
    const ch = this.channels.get(eventId);
    if (!ch) return;
    const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of ch) {
      try { res.write(payload); } catch { ch.delete(res); }
    }
  }
}

// ── Main factory ──────────────────────────────────────────────────────────────

export async function createGateSync({
  databaseUrl,
  dbPath,
  secureCookies = false,
} = {}) {
  const db = await createDb({databaseUrl, dbPath});
  await db.setup();

  const sessions = new Map(); // sessionId → {userId, role, expiresAt}
  const limits   = new Map();
  const sse      = new SSEBroker();

  // ── Session helpers ─────────────────────────────────────────────────────────

  function getSession(req) {
    const sessionId = /(?:^|;\s*)gs_session=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    if (!sessionId) return null;
    const sess = sessions.get(sessionId);
    if (!sess || sess.expiresAt <= Date.now()) { sessions.delete(sessionId); return null; }
    return {sessionId, ...sess};
  }

  function createSession(res, userId, role) {
    const id = secret();
    sessions.set(id, {userId, role, expiresAt: Date.now() + 12 * 60 * 60 * 1000});
    const flags = `HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secureCookies ? '; Secure' : ''}`;
    res.setHeader('Set-Cookie', `gs_session=${id}; ${flags}`);
    return id;
  }

  function destroySession(sessionId, res) {
    sessions.delete(sessionId);
    res.setHeader('Set-Cookie', 'gs_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  }

  // ── Request utilities ───────────────────────────────────────────────────────

  function throttle(kind, ip, max) {
    const key = kind + ip;
    const now = Date.now();
    const cur = limits.get(key);
    const item = cur && cur.until > now ? cur : {count: 0, until: now + 60_000};
    limits.set(key, item);
    if (++item.count > max) {
      const err = new Error('Too many attempts. Please wait one minute.');
      err.status = 429; throw err;
    }
  }

  function fail(status, message) {
    const err = new Error(message); err.status = status; throw err;
  }

  async function readBody(req) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 32768) fail(413, 'Request too large.');
    }
    if (!raw) return {};
    try {
      const body = JSON.parse(raw);
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Invalid JSON.');
      return body;
    } catch (e) { fail(400, e.status ? e.message : 'Invalid JSON.'); }
  }

  function str(body, key, max) {
    const v = body[key];
    if (typeof v !== 'string' || !v.trim() || v.length > max) fail(400, `${key} is required (max ${max} chars).`);
    return v.trim();
  }

  function optStr(body, key, max) {
    const v = body[key];
    if (v === undefined || v === null || v === '') return '';
    if (typeof v !== 'string' || v.length > max) fail(400, `${key} too long (max ${max} chars).`);
    return v.trim();
  }

  function intField(body, key, min, max) {
    const v = Number(body[key]);
    if (!Number.isInteger(v) || v < min || v > max) fail(400, `${key} must be an integer between ${min} and ${max}.`);
    return v;
  }

  function checkOrigin(req) {
    if (req.headers.origin) {
      const originHost = (() => { try { return new URL(req.headers.origin).host; } catch { return ''; } })();
      if (originHost !== req.headers.host) fail(403, 'Request origin is not allowed.');
    }
  }

  // ── Shared projection helpers ───────────────────────────────────────────────

  async function publicEvent(ev) {
    if (!ev) return null;
    const regRow      = await db.get(`SELECT COUNT(*) AS c FROM registrations WHERE "eventId"=$1`, [ev.eventId]);
    const checkinRow  = await db.get(`SELECT COUNT(*) AS c FROM registrations WHERE "eventId"=$1 AND "checkedInAt" IS NOT NULL`, [ev.eventId]);
    const registeredCount = Number(regRow?.c ?? 0);
    const checkedInCount  = Number(checkinRow?.c ?? 0);
    return {
      eventId: ev.eventId,
      organiserId: ev.organiserId,
      title: ev.title,
      description: ev.description,
      date: ev.date,
      time: ev.time,
      venue: ev.venue,
      capacity: ev.capacity,
      regOpen: Boolean(ev.regOpen),
      registeredCount,
      checkedInCount,
      remaining: ev.capacity - registeredCount,
      createdAt: ev.createdAt,
    };
  }

  function publicReg(reg) {
    return {
      regId:        reg.regId,
      eventId:      reg.eventId,
      userId:       reg.userId,
      ticketId:     reg.ticketId,
      registeredAt: reg.registeredAt,
      checkedInAt:  reg.checkedInAt  ?? null,
      checkInGate:  reg.checkInGate  ?? null,
      checkInStaff: reg.checkInStaff ?? null,
    };
  }

  // ── HTTP server ─────────────────────────────────────────────────────────────

  const server = createServer(async (req, res) => {
    const url  = new URL(req.url, 'http://localhost');
    const send = (status, data) => {
      if (!res.headersSent) res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      res.end(JSON.stringify(data));
    };

    try {
      // ── Static files ────────────────────────────────────────────────────────
      if (!url.pathname.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method)) return send(405, {error: 'Method not allowed.'});
        const dist = resolve(root, 'dist');
        let target = resolve(dist, '.' + decodeURIComponent(url.pathname));
        if (!target.startsWith(dist + sep)) target = resolve(dist, 'index.html');
        if (!existsSync(target) || !extname(target)) target = resolve(dist, 'index.html');
        const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.ico':'image/x-icon'};
        const bytes = readFileSync(target);
        res.writeHead(200, {'Content-Type': types[extname(target)] || 'application/octet-stream', 'Cache-Control': extname(target) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer'});
        res.end(req.method === 'HEAD' ? undefined : bytes);
        return;
      }

      checkOrigin(req);

      let body = {};
      if (req.method === 'POST' || req.method === 'PUT') body = await readBody(req);

      const session = getSession(req);
      const ip      = req.socket.remoteAddress || 'unknown';
      const path    = url.pathname;

      // ── Auth ───────────────────────────────────────────────────────────────

      if (req.method === 'POST' && path === '/api/auth/signup') {
        throttle('signup', ip, 10);
        const name     = str(body, 'name', 100);
        const email    = str(body, 'email', 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
        const role     = body.role === 'organiser' ? 'organiser' : 'attendee';
        const password = str(body, 'password', 1024);
        if (password.length < 8) fail(400, 'Password must be at least 8 characters.');
        const userId = 'USR-' + secret();
        try {
          await db.run(
            `INSERT INTO users ("userId","name","email","passwordHash","role","createdAt") VALUES ($1,$2,$3,$4,$5,$6)`,
            [userId, name, email, newPasswordHash(password), role, new Date().toISOString()],
          );
        } catch (err) {
          if (String(err).includes('unique') || String(err).includes('UNIQUE')) fail(409, 'An account with this email already exists.');
          throw err;
        }
        createSession(res, userId, role);
        return send(201, {user: {userId, name, email, role}});
      }

      if (req.method === 'POST' && path === '/api/auth/login') {
        throttle('login', ip, 15);
        const email    = str(body, 'email', 254).toLowerCase();
        const password = str(body, 'password', 1024);
        const user     = await db.get(`SELECT * FROM users WHERE LOWER("email")=$1`, [email]);
        if (!user || !verifyPassword(password, user.passwordHash)) fail(401, 'Email or password is incorrect.');
        createSession(res, user.userId, user.role);
        return send(200, {user: {userId: user.userId, name: user.name, email: user.email, role: user.role}});
      }

      if (req.method === 'POST' && path === '/api/auth/logout') {
        if (session) destroySession(session.sessionId, res);
        return send(200, {ok: true});
      }

      if (req.method === 'GET' && path === '/api/auth/me') {
        if (!session) return send(200, {user: null});
        const user = await db.get(`SELECT "userId","name","email","role" FROM users WHERE "userId"=$1`, [session.userId]);
        return send(200, {user: user ?? null});
      }

      // ── Events (organiser) ─────────────────────────────────────────────────

      if (req.method === 'POST' && path === '/api/events') {
        if (!session || session.role !== 'organiser') fail(403, 'Organiser account required.');
        const title       = str(body, 'title', 200);
        const description = optStr(body, 'description', 2000);
        const date        = str(body, 'date', 20);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'Date must be YYYY-MM-DD.');
        const time     = optStr(body, 'time', 10);
        const venue    = optStr(body, 'venue', 300);
        const capacity = intField(body, 'capacity', 1, 1000000);
        const eventId  = 'EVT-' + secret();
        await db.run(
          `INSERT INTO events ("eventId","organiserId","title","description","date","time","venue","capacity","regOpen","createdAt")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9)`,
          [eventId, session.userId, title, description, date, time, venue, capacity, new Date().toISOString()],
        );
        const ev = await db.get(`SELECT * FROM events WHERE "eventId"=$1`, [eventId]);
        return send(201, {event: await publicEvent(ev)});
      }

      if (req.method === 'GET' && path === '/api/events') {
        if (!session || session.role !== 'organiser') fail(403, 'Organiser account required.');
        const owned   = await db.all(`SELECT e.* FROM events e WHERE e."organiserId"=$1`, [session.userId]);
        const staffed = await db.all(
          `SELECT e.* FROM events e JOIN event_staff s ON s."eventId"=e."eventId" WHERE s."userId"=$1`,
          [session.userId],
        );
        const seen = new Set();
        const evs  = [...owned, ...staffed].filter(e => { if (seen.has(e.eventId)) return false; seen.add(e.eventId); return true; });
        return send(200, {events: await Promise.all(evs.map(e => publicEvent(e)))});
      }

      // ── Per-event routes ───────────────────────────────────────────────────

      const evtMatch = path.match(/^\/api\/events\/([^/]+)(\/.+)?$/);
      const eventId  = evtMatch?.[1];
      const subPath  = evtMatch?.[2] ?? '';

      if (eventId) {
        const ev = await db.get(`SELECT * FROM events WHERE "eventId"=$1`, [eventId]);

        // Public event info — no auth required
        if (req.method === 'GET' && subPath === '') {
          if (!ev) fail(404, 'Event not found.');
          const reg = session
            ? await db.get(`SELECT * FROM registrations WHERE "eventId"=$1 AND "userId"=$2`, [eventId, session.userId])
            : null;
          return send(200, {event: await publicEvent(ev), registration: reg ? publicReg(reg) : null});
        }

        if (!session) fail(401, 'Sign in to continue.');

        const isOwner  = ev && ev.organiserId === session.userId;
        const staffRow = ev ? await db.get(`SELECT 1 FROM event_staff WHERE "eventId"=$1 AND "userId"=$2`, [eventId, session.userId]) : null;
        const isStaff  = !!staffRow;
        const canManage  = isOwner || (session.role === 'organiser' && isStaff);
        const canCheckin = isOwner || isStaff;

        // PUT /api/events/:id — edit event
        if (req.method === 'PUT' && subPath === '') {
          if (!ev) fail(404, 'Event not found.');
          if (!canManage) fail(403, 'You do not have permission to edit this event.');
          const title       = str(body, 'title', 200);
          const description = optStr(body, 'description', 2000);
          const date        = str(body, 'date', 20);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'Date must be YYYY-MM-DD.');
          const time     = optStr(body, 'time', 10);
          const venue    = optStr(body, 'venue', 300);
          const capacity = intField(body, 'capacity', 1, 1000000);
          const regOpen  = body.regOpen === true || body.regOpen === 1;
          await db.run(
            `UPDATE events SET "title"=$1,"description"=$2,"date"=$3,"time"=$4,"venue"=$5,"capacity"=$6,"regOpen"=$7 WHERE "eventId"=$8`,
            [title, description, date, time, venue, capacity, regOpen, eventId],
          );
          const updated = await db.get(`SELECT * FROM events WHERE "eventId"=$1`, [eventId]);
          sse.publish(eventId, 'event-updated', {event: await publicEvent(updated)});
          return send(200, {event: await publicEvent(updated)});
        }

        // GET /api/events/:id/registrations
        if (req.method === 'GET' && subPath === '/registrations') {
          if (!ev) fail(404, 'Event not found.');
          if (!canManage) fail(403, 'You do not have permission to view registrations.');
          const regs = await db.all(
            `SELECT r.*,u."name",u."email" FROM registrations r JOIN users u ON u."userId"=r."userId"
             WHERE r."eventId"=$1 ORDER BY r."registeredAt" DESC`,
            [eventId],
          );
          const total     = regs.length;
          const checkedIn = regs.filter(r => r.checkedInAt).length;
          return send(200, {registrations: regs.map(r => ({...publicReg(r), name: r.name, email: r.email})), total, checkedIn, remaining: total - checkedIn});
        }

        // POST /api/events/:id/register
        if (req.method === 'POST' && subPath === '/register') {
          if (!ev) fail(404, 'Event not found.');
          if (session.role !== 'attendee') fail(403, 'Use an attendee account to register for events.');
          if (!ev.regOpen) fail(409, 'Registration for this event is closed.');

          const existing = await db.get(
            `SELECT 1 FROM registrations WHERE "eventId"=$1 AND "userId"=$2`, [eventId, session.userId],
          );
          if (existing) fail(409, 'You are already registered for this event.');

          const regId    = 'REG-' + secret();
          const ticketId = 'TKT-' + randomBytes(12).toString('hex').toUpperCase();
          const now      = new Date().toISOString();

          // Atomic capacity-checked insert inside a transaction.
          // The SELECT ... FOR UPDATE on the events row serialises concurrent
          // registrations so the capacity check and insert are indivisible.
          let reg;
          try {
            reg = await db.transaction(async tx => {
              // Lock the event row for the duration of this transaction (pg: FOR UPDATE; SQLite: implicit write lock)
              const lockedEv = db.dialect === 'pg'
                ? await tx.get(`SELECT "capacity" FROM events WHERE "eventId"=$1 FOR UPDATE`, [eventId])
                : await tx.get(`SELECT "capacity" FROM events WHERE "eventId"=$1`, [eventId]);
              if (!lockedEv) return null;

              const countRow = await tx.get(
                `SELECT COUNT(*) AS c FROM registrations WHERE "eventId"=$1`, [eventId],
              );
              const count = Number(countRow?.c ?? 0);
              if (count >= lockedEv.capacity) return null; // full

              await tx.run(
                `INSERT INTO registrations ("regId","eventId","userId","ticketId","registeredAt") VALUES ($1,$2,$3,$4,$5)`,
                [regId, eventId, session.userId, ticketId, now],
              );
              return tx.get(`SELECT * FROM registrations WHERE "regId"=$1`, [regId]);
            });
          } catch (err) {
            if (String(err).includes('unique') || String(err).includes('UNIQUE')) fail(409, 'You are already registered for this event.');
            throw err;
          }
          if (!reg) fail(409, 'The event is now full. No more registrations are available.');
          const user = await db.get(`SELECT "name","email" FROM users WHERE "userId"=$1`, [session.userId]);
          sse.publish(eventId, 'registration', {registration: {...publicReg(reg), name: user?.name ?? '', email: user?.email ?? ''}});
          return send(201, {registration: publicReg(reg)});
        }

        // POST /api/events/:id/checkin
        if (req.method === 'POST' && subPath === '/checkin') {
          if (!ev) fail(404, 'Event not found.');
          if (!canCheckin) fail(403, 'You are not authorised to check in guests at this event.');
          throttle('checkin', ip, 600);
          const ticketId  = str(body, 'ticketId', 100).toUpperCase();
          const gateName  = str(body, 'gateName', 50);
          const staffUser = await db.get(`SELECT "name" FROM users WHERE "userId"=$1`, [session.userId]);
          const staffName = staffUser?.name ?? 'Staff';

          const reg = await db.get(`SELECT * FROM registrations WHERE "ticketId"=$1`, [ticketId]);
          if (!reg) fail(404, 'Ticket not found.');
          if (reg.eventId !== eventId) fail(409, 'This ticket is for a different event.');

          // Atomic: only one concurrent UPDATE can flip NULL → timestamp
          const {rowCount: changed} = await db.run(
            `UPDATE registrations SET "checkedInAt"=$1,"checkInGate"=$2,"checkInStaff"=$3
             WHERE "ticketId"=$4 AND "checkedInAt" IS NULL`,
            [new Date().toISOString(), gateName, staffName, ticketId],
          );
          const updated       = await db.get(`SELECT * FROM registrations WHERE "ticketId"=$1`, [ticketId]);
          const attendeeUser  = await db.get(`SELECT "name" FROM users WHERE "userId"=$1`, [updated.userId]);
          const result        = {...publicReg(updated), name: attendeeUser?.name ?? ''};
          sse.publish(eventId, 'checkin', {registration: result});
          return send(200, {registration: result, alreadyCheckedIn: changed === 0});
        }

        // POST /api/events/:id/invites — create staff invite
        if (req.method === 'POST' && subPath === '/invites') {
          if (!ev) fail(404, 'Event not found.');
          if (!isOwner) fail(403, 'Only the event owner can create staff invitations.');
          const token     = secret();
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          await db.run(
            `INSERT INTO staff_invites ("token","eventId","createdBy","expiresAt") VALUES ($1,$2,$3,$4)`,
            [token, eventId, session.userId, expiresAt],
          );
          return send(201, {token, expiresAt});
        }

        // GET /api/events/:id/invites
        if (req.method === 'GET' && subPath === '/invites') {
          if (!ev) fail(404, 'Event not found.');
          if (!isOwner) fail(403, 'Only the event owner can view invitations.');
          const invites = await db.all(
            `SELECT i.*,u."name" AS "usedByName"
             FROM staff_invites i LEFT JOIN users u ON u."userId"=i."usedBy"
             WHERE i."eventId"=$1 ORDER BY i."expiresAt" DESC`,
            [eventId],
          );
          return send(200, {invites: invites.map(i => ({token: i.token, expiresAt: i.expiresAt, usedBy: i.usedBy ?? null, usedByName: i.usedByName ?? null, revokedAt: i.revokedAt ?? null}))});
        }

        // DELETE /api/events/:id/invites/:token
        if (req.method === 'DELETE' && subPath.startsWith('/invites/')) {
          if (!ev) fail(404, 'Event not found.');
          if (!isOwner) fail(403, 'Only the event owner can revoke invitations.');
          const token = subPath.split('/')[2];
          await db.run(
            `UPDATE staff_invites SET "revokedAt"=$1 WHERE "token"=$2 AND "eventId"=$3`,
            [new Date().toISOString(), token, eventId],
          );
          return send(200, {ok: true});
        }

        // GET /api/events/:id/staff
        if (req.method === 'GET' && subPath === '/staff') {
          if (!ev) fail(404, 'Event not found.');
          if (!isOwner) fail(403, 'Only the event owner can view staff.');
          const staff = await db.all(
            `SELECT s.*,u."name",u."email" FROM event_staff s JOIN users u ON u."userId"=s."userId" WHERE s."eventId"=$1`,
            [eventId],
          );
          return send(200, {staff: staff.map(s => ({userId: s.userId, name: s.name, email: s.email, addedAt: s.addedAt}))});
        }

        // GET /api/events/:id/stream — SSE
        if (req.method === 'GET' && subPath === '/stream') {
          if (!canCheckin && !canManage) fail(403, 'Not authorised to watch this event.');
          res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'});
          res.write(': connected\n\n');
          sse.subscribe(eventId, res);
          const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch { clearInterval(hb); } }, 25000);
          req.on('close', () => { clearInterval(hb); sse.unsubscribe(eventId, res); });
          return;
        }
      }

      // ── Accept staff invitation ────────────────────────────────────────────

      if (req.method === 'POST' && path === '/api/invites/accept') {
        if (!session) fail(401, 'Sign in to accept an invitation.');
        const token  = str(body, 'token', 100);
        const invite = await db.get(`SELECT * FROM staff_invites WHERE "token"=$1`, [token]);
        if (!invite) fail(404, 'Invitation not found.');
        if (invite.revokedAt) fail(410, 'This invitation has been revoked.');
        if (invite.expiresAt < new Date().toISOString()) fail(410, 'This invitation has expired.');
        const alreadyStaff = await db.get(
          `SELECT 1 FROM event_staff WHERE "eventId"=$1 AND "userId"=$2`, [invite.eventId, session.userId],
        );
        if (!alreadyStaff) {
          await db.run(
            `INSERT INTO event_staff ("eventId","userId","addedAt") VALUES ($1,$2,$3)`,
            [invite.eventId, session.userId, new Date().toISOString()],
          );
          await db.run(`UPDATE staff_invites SET "usedBy"=$1 WHERE "token"=$2`, [session.userId, token]);
        }
        const ev = await db.get(`SELECT * FROM events WHERE "eventId"=$1`, [invite.eventId]);
        return send(200, {event: await publicEvent(ev)});
      }

      // ── Attendee: my registrations ─────────────────────────────────────────

      if (req.method === 'GET' && path === '/api/my/registrations') {
        if (!session) fail(401, 'Sign in to view your registrations.');
        const regs = await db.all(
          `SELECT r.*,e."title",e."date",e."time",e."venue"
           FROM registrations r JOIN events e ON e."eventId"=r."eventId"
           WHERE r."userId"=$1 ORDER BY e."date" ASC`,
          [session.userId],
        );
        return send(200, {registrations: regs.map(r => ({...publicReg(r), eventTitle: r.title, eventDate: r.date, eventTime: r.time, eventVenue: r.venue}))});
      }

      // ── Ticket status ──────────────────────────────────────────────────────

      if (req.method === 'GET' && path.startsWith('/api/tickets/')) {
        const ticketId = path.split('/')[3]?.toUpperCase();
        if (!ticketId) fail(400, 'Ticket ID required.');
        const reg = await db.get(
          `SELECT r.*,e."title",e."date",e."time",e."venue",u."name"
           FROM registrations r
           JOIN events e ON e."eventId"=r."eventId"
           JOIN users u ON u."userId"=r."userId"
           WHERE r."ticketId"=$1`,
          [ticketId],
        );
        if (!reg) fail(404, 'Ticket not found.');
        const canView = session && (
          session.userId === reg.userId
          || await db.get(`SELECT 1 FROM events WHERE "eventId"=$1 AND "organiserId"=$2`, [reg.eventId, session.userId])
          || await db.get(`SELECT 1 FROM event_staff WHERE "eventId"=$1 AND "userId"=$2`, [reg.eventId, session.userId])
        );
        if (!canView) fail(403, 'Sign in as the ticket holder or event staff to view this ticket.');
        return send(200, {registration: {...publicReg(reg), eventTitle: reg.title, eventDate: reg.date, eventTime: reg.time, eventVenue: reg.venue, name: reg.name}});
      }

      send(404, {error: 'Endpoint not found.'});

    } catch (err) {
      const status  = err.status || 500;
      const message = err.status ? err.message : 'The server could not complete the request. Please try again.';
      if (!err.status) console.error(err);
      if (!res.headersSent) res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      try { res.end(JSON.stringify({error: message})); } catch { /* client disconnected */ }
    }
  });

  // ── Cleanup ─────────────────────────────────────────────────────────────────

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [id, s] of sessions) if (s.expiresAt <= now) sessions.delete(id);
    for (const [k, item] of limits) if (item.until <= now) limits.delete(k);
  }, 60_000);
  cleanup.unref();

  server.on('close', async () => {
    clearInterval(cleanup);
    await db.close().catch(() => {});
  });

  return server;
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createGateSync({
    databaseUrl:  process.env.DATABASE_URL,
    dbPath:       process.env.GATESYNC_DB_PATH,
    secureCookies: process.env.GATESYNC_SECURE_COOKIES === '1',
  });
  server.listen(Number(process.env.PORT || 3001), '0.0.0.0', () =>
    console.log(`GateSync ready on port ${process.env.PORT || 3001}`),
  );
}
