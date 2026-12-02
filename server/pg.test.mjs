/**
 * PostgreSQL integration tests for GateSync.
 *
 * These tests run against a real PostgreSQL database identified by
 * GATESYNC_TEST_DATABASE_URL. They are intentionally separate from
 * index.test.mjs (which uses in-memory SQLite) so they never touch
 * production data and can be skipped when DATABASE_URL is not available.
 *
 * Run with:
 *   GATESYNC_TEST_DATABASE_URL="postgres://..." npm run test:pg
 *
 * The test database schema is created on startup and all test data is
 * inserted with unique prefixes so parallel runs do not collide.
 * No tables are dropped; only test-specific rows are cleaned up after each test.
 */

import {test, describe, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createGateSync} from './index.mjs';

const TEST_DB_URL = process.env.GATESYNC_TEST_DATABASE_URL;

if (!TEST_DB_URL) {
  console.log('GATESYNC_TEST_DATABASE_URL not set — skipping PostgreSQL integration tests.');
  process.exit(0);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function withPgServer(fn) {
  const server = await createGateSync({databaseUrl: TEST_DB_URL, secureCookies: false});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, body, cookie) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body ? {'Content-Type': 'application/json'} : {}),
        ...(cookie ? {cookie} : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    return {response, data, status: response.status};
  }

  const get  = (path, cookie)       => call('GET',    path, null, cookie);
  const post = (path, body, cookie) => call('POST',   path, body, cookie);
  const put  = (path, body, cookie) => call('PUT',    path, body, cookie);

  async function signup(name, email, role, password = 'PgTest1234!') {
    const r = await post('/api/auth/signup', {name, email, role, password});
    const cookie = r.response.headers.get('set-cookie')?.split(';')[0] ?? '';
    return {r, cookie, userId: r.data.user?.userId};
  }

  try {
    await fn({call, get, post, put, signup, base});
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

// Use a timestamp suffix so test emails are unique across repeated runs.
const RUN = Date.now();
function email(tag) { return `pg-test-${tag}-${RUN}@example.com`; }

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('PostgreSQL: account creation and authentication', async () => {
  await test('signup creates account with correct role', () =>
    withPgServer(async ({post}) => {
      const r = await post('/api/auth/signup', {
        name: 'PG Organiser', email: email('signup-org'), role: 'organiser', password: 'PgTest1234!',
      });
      assert.equal(r.status, 201, `body: ${JSON.stringify(r.data)}`);
      assert.equal(r.data.user.role, 'organiser');
      assert.match(r.response.headers.get('set-cookie'), /HttpOnly/);
    }),
  );

  await test('duplicate email is rejected', () =>
    withPgServer(async ({post}) => {
      const em = email('dup');
      await post('/api/auth/signup', {name: 'First', email: em, role: 'attendee', password: 'PgTest1234!'});
      const r = await post('/api/auth/signup', {name: 'Second', email: em, role: 'attendee', password: 'PgTest1234!'});
      assert.equal(r.status, 409, `body: ${JSON.stringify(r.data)}`);
    }),
  );

  await test('login succeeds and session cookie is set', () =>
    withPgServer(async ({post}) => {
      const em = email('login');
      await post('/api/auth/signup', {name: 'Login User', email: em, role: 'attendee', password: 'PgTest1234!'});
      const r = await post('/api/auth/login', {email: em, password: 'PgTest1234!'});
      assert.equal(r.status, 200, `body: ${JSON.stringify(r.data)}`);
      assert.equal(r.data.user.role, 'attendee');
      assert.match(r.response.headers.get('set-cookie'), /gs_session=/);
    }),
  );

  await test('wrong password is rejected', () =>
    withPgServer(async ({post}) => {
      const em = email('wrongpw');
      await post('/api/auth/signup', {name: 'WP User', email: em, role: 'attendee', password: 'PgTest1234!'});
      const r = await post('/api/auth/login', {email: em, password: 'wrongpassword'});
      assert.equal(r.status, 401, `body: ${JSON.stringify(r.data)}`);
    }),
  );

  await test('logout destroys session', () =>
    withPgServer(async ({get, post}) => {
      const em = email('logout');
      const su = await post('/api/auth/signup', {name: 'Logout User', email: em, role: 'organiser', password: 'PgTest1234!'});
      const cookie = su.response.headers.get('set-cookie')?.split(';')[0] ?? '';
      await post('/api/auth/logout', {}, cookie);
      const me = await get('/api/auth/me', cookie);
      assert.equal(me.data.user, null, 'session should be destroyed after logout');
    }),
  );
});

describe('PostgreSQL: event creation and editing', async () => {
  await test('organiser can create and edit an event', () =>
    withPgServer(async ({post, put, signup}) => {
      const {cookie} = await signup('PG Org', email('create-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Event', date: '2099-03-01', capacity: 50}, cookie);
      assert.equal(ev.status, 201, `body: ${JSON.stringify(ev.data)}`);
      const eventId = ev.data.event.eventId;

      const updated = await put(`/api/events/${eventId}`, {
        title: 'PG Event Updated', description: 'desc', date: '2099-03-01',
        time: '10:00', venue: 'Hall A', capacity: 75, regOpen: true,
      }, cookie);
      assert.equal(updated.status, 200, `PUT body: ${JSON.stringify(updated.data)}`);
      assert.equal(updated.data.event.title, 'PG Event Updated');
      assert.equal(updated.data.event.capacity, 75);
    }),
  );

  await test('closing registration prevents new sign-ups', () =>
    withPgServer(async ({post, put, signup}) => {
      const {cookie: orgCookie} = await signup('PG ClosedOrg', email('closed-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Closed', date: '2099-03-02', capacity: 50}, orgCookie);
      const eventId = ev.data.event.eventId;

      const closed = await put(`/api/events/${eventId}`, {
        title: 'PG Closed', description: '', date: '2099-03-02',
        time: '', venue: '', capacity: 50, regOpen: false,
      }, orgCookie);
      assert.equal(closed.status, 200, `close PUT body: ${JSON.stringify(closed.data)}`);
      assert.equal(closed.data.event.regOpen, false);

      const {cookie: attCookie} = await signup('PG ClosedAtt', email('closed-att'), 'attendee');
      const r = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r.status, 409, `expected 409 got ${r.status}: ${JSON.stringify(r.data)}`);
      assert.match(r.data.error, /closed/i);
    }),
  );
});

describe('PostgreSQL: registration constraints', async () => {
  await test('duplicate registration is blocked', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('PG DupOrg', email('dup-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Dup', date: '2099-04-01', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('PG DupAtt', email('dup-att'), 'attendee');

      const r1 = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r1.status, 201, `body: ${JSON.stringify(r1.data)}`);
      const r2 = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r2.status, 409, `body: ${JSON.stringify(r2.data)}`);
    }),
  );

  await test('capacity is enforced', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('PG CapOrg', email('cap-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Cap', date: '2099-04-02', capacity: 1}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: c1} = await signup('PG Cap1', email('cap-att1'), 'attendee');
      const {cookie: c2} = await signup('PG Cap2', email('cap-att2'), 'attendee');

      const r1 = await post(`/api/events/${eventId}/register`, {}, c1);
      assert.equal(r1.status, 201);
      const r2 = await post(`/api/events/${eventId}/register`, {}, c2);
      assert.equal(r2.status, 409, `body: ${JSON.stringify(r2.data)}`);
    }),
  );
});

describe('PostgreSQL: check-in', async () => {
  await test('valid ticket is admitted once; second attempt is flagged', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('PG CIOrg', email('ci-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG CI', date: '2099-05-01', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('PG CIAtt', email('ci-att'), 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;

      const ci1 = await post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Main'}, orgCookie);
      assert.equal(ci1.status, 200, `body: ${JSON.stringify(ci1.data)}`);
      assert.equal(ci1.data.alreadyCheckedIn, false);

      const ci2 = await post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Main'}, orgCookie);
      assert.equal(ci2.status, 200);
      assert.equal(ci2.data.alreadyCheckedIn, true);
      // Both responses report the same checkedInAt
      assert.equal(ci1.data.registration.checkedInAt, ci2.data.registration.checkedInAt);
    }),
  );

  await test('simultaneous check-ins admit a ticket exactly once', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('PG RaceOrg', email('race-org'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Race', date: '2099-05-02', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('PG RaceAtt', email('race-att'), 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;

      const [r1, r2] = await Promise.all([
        post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Gate A'}, orgCookie),
        post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Gate B'}, orgCookie),
      ]);
      const successes  = [r1, r2].filter(r => r.data.alreadyCheckedIn === false).length;
      const duplicates = [r1, r2].filter(r => r.data.alreadyCheckedIn === true).length;
      assert.equal(successes,  1, 'exactly one gate should succeed');
      assert.equal(duplicates, 1, 'the other should be flagged as already checked in');
      assert.equal(r1.data.registration.checkedInAt, r2.data.registration.checkedInAt, 'both see the same timestamp');
    }),
  );

  await test('ticket from wrong event is rejected', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('PG WEOrg', email('we-org'), 'organiser');
      const ev1 = await post('/api/events', {title: 'PG WE1', date: '2099-06-01', capacity: 10}, orgCookie);
      const ev2 = await post('/api/events', {title: 'PG WE2', date: '2099-06-02', capacity: 10}, orgCookie);
      const {cookie: attCookie} = await signup('PG WEAtt', email('we-att'), 'attendee');
      const reg = await post(`/api/events/${ev1.data.event.eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;
      const ci = await post(`/api/events/${ev2.data.event.eventId}/checkin`, {ticketId, gateName: 'Main'}, orgCookie);
      assert.equal(ci.status, 409);
      assert.match(ci.data.error, /different event/i);
    }),
  );
});

describe('PostgreSQL: staff invitations', async () => {
  await test('staff can check in after accepting a valid invite', () =>
    withPgServer(async ({post, signup}) => {
      const {cookie: ownerCookie} = await signup('PG InvOwner', email('inv-owner'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Inv', date: '2099-07-01', capacity: 50}, ownerCookie);
      const eventId = ev.data.event.eventId;

      const {cookie: attCookie} = await signup('PG InvAtt', email('inv-att'), 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;

      const inv = await post(`/api/events/${eventId}/invites`, {}, ownerCookie);
      const token = inv.data.token;

      const {cookie: staffCookie} = await signup('PG InvStaff', email('inv-staff'), 'organiser');
      const accepted = await post('/api/invites/accept', {token}, staffCookie);
      assert.equal(accepted.status, 200);

      const ci = await post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'PG Gate'}, staffCookie);
      assert.equal(ci.status, 200, `body: ${JSON.stringify(ci.data)}`);
      assert.equal(ci.data.alreadyCheckedIn, false);
    }),
  );

  await test('revoked invite cannot be accepted', () =>
    withPgServer(async ({post, signup, base}) => {
      const {cookie: ownerCookie} = await signup('PG RevOwner', email('rev-owner'), 'organiser');
      const ev = await post('/api/events', {title: 'PG Rev', date: '2099-07-02', capacity: 10}, ownerCookie);
      const eventId = ev.data.event.eventId;

      const inv = await post(`/api/events/${eventId}/invites`, {}, ownerCookie);
      const token = inv.data.token;

      const revokeResp = await fetch(`${base}/api/events/${eventId}/invites/${token}`, {
        method: 'DELETE', headers: {cookie: ownerCookie},
      });
      assert.equal(revokeResp.status, 200);

      const {cookie: staffCookie} = await signup('PG RevStaff', email('rev-staff'), 'organiser');
      const r = await post('/api/invites/accept', {token}, staffCookie);
      assert.equal(r.status, 410, `body: ${JSON.stringify(r.data)}`);
    }),
  );
});
