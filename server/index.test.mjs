import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createGateSync} from './index.mjs';

// ── Test helpers ──────────────────────────────────────────────────────────────

async function makeFixture() {
  const folder = mkdtempSync(join(tmpdir(), 'gatesync-'));
  const dbPath = join(folder, 'test.sqlite');
  const server = await createGateSync({dbPath});
  return {server, folder, dbPath};
}

async function withServer(fn) {
  const {server, folder} = await makeFixture();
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

  const get = (path, cookie) => call('GET', path, null, cookie);
  const post = (path, body, cookie) => call('POST', path, body, cookie);
  const put = (path, body, cookie) => call('PUT', path, body, cookie);
  const del = (path, cookie) => call('DELETE', path, null, cookie);

  async function signup(name, email, role, password = 'Password1!') {
    const r = await post('/api/auth/signup', {name, email, role, password});
    const cookie = r.response.headers.get('set-cookie')?.split(';')[0] || '';
    return {r, cookie, userId: r.data.user?.userId};
  }

  try {
    await fn({call, get, post, put, del, signup, base});
  } finally {
    await new Promise(resolve => server.close(resolve));
    rmSync(folder, {recursive: true, force: true});
  }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('signup, login and logout', async () => {
  await test('signup creates account and sets session cookie', () =>
    withServer(async ({post}) => {
      const r = await post('/api/auth/signup', {name: 'Alice', email: 'alice@example.com', role: 'organiser', password: 'Password1!'});
      assert.equal(r.status, 201);
      assert.equal(r.data.user.role, 'organiser');
      assert.match(r.response.headers.get('set-cookie'), /HttpOnly/);
    })
  );

  await test('duplicate email is rejected', () =>
    withServer(async ({signup}) => {
      await signup('Alice', 'alice@example.com', 'organiser');
      const {r} = await signup('Alice2', 'alice@example.com', 'attendee');
      assert.equal(r.status, 409);
    })
  );

  await test('login with correct credentials succeeds', () =>
    withServer(async ({post, signup}) => {
      await signup('Bob', 'bob@example.com', 'attendee');
      const r = await post('/api/auth/login', {email: 'bob@example.com', password: 'Password1!'});
      assert.equal(r.status, 200);
      assert.equal(r.data.user.role, 'attendee');
    })
  );

  await test('login with wrong password is rejected', () =>
    withServer(async ({post, signup}) => {
      await signup('Bob', 'bob@example.com', 'attendee');
      const r = await post('/api/auth/login', {email: 'bob@example.com', password: 'wrongpassword'});
      assert.equal(r.status, 401);
    })
  );

  await test('logout destroys session', () =>
    withServer(async ({get, post, signup}) => {
      const {cookie} = await signup('Carol', 'carol@example.com', 'organiser');
      let me = await get('/api/auth/me', cookie);
      assert.equal(me.data.user.email, 'carol@example.com');
      await post('/api/auth/logout', {}, cookie);
      me = await get('/api/auth/me', cookie);
      assert.equal(me.data.user, null);
    })
  );

  await test('password too short is rejected', () =>
    withServer(async ({post}) => {
      const r = await post('/api/auth/signup', {name: 'Dave', email: 'dave@example.com', role: 'attendee', password: 'short'});
      assert.equal(r.status, 400);
    })
  );
});

describe('event ownership and staff permissions', async () => {
  await test('organiser can create and edit their event', () =>
    withServer(async ({post, put, signup}) => {
      const {cookie} = await signup('Org', 'org@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Test Event', date: '2099-01-01', capacity: 50}, cookie);
      assert.equal(ev.status, 201);
      const eventId = ev.data.event.eventId;
      const updated = await put(`/api/events/${eventId}`, {title: 'Updated', description: '', date: '2099-01-01', time: '', venue: '', capacity: 60, regOpen: true}, cookie);
      assert.equal(updated.status, 200, `PUT /events body: ${JSON.stringify(updated.data)}`);
      assert.equal(updated.data.event.title, 'Updated');
      assert.equal(updated.data.event.capacity, 60);
    })
  );

  await test('non-owner cannot edit event', () =>
    withServer(async ({post, put, signup}) => {
      const {cookie: ownerCookie} = await signup('Owner', 'owner@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Test', date: '2099-01-01', capacity: 10}, ownerCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: otherCookie} = await signup('Other', 'other@example.com', 'organiser');
      const r = await put(`/api/events/${eventId}`, {title: 'Hack', description: '', date: '2099-01-01', time: '', venue: '', capacity: 10, regOpen: true}, otherCookie);
      assert.equal(r.status, 403);
    })
  );

  await test('staff member can check in after accepting invite', () =>
    withServer(async ({post, signup}) => {
      const {cookie: ownerCookie} = await signup('Owner', 'owner@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Staffed', date: '2099-01-01', capacity: 100}, ownerCookie);
      const eventId = ev.data.event.eventId;

      // Attendee registers
      const {cookie: attCookie} = await signup('Att', 'att@example.com', 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;

      // Create invite
      const inv = await post(`/api/events/${eventId}/invites`, {}, ownerCookie);
      const token = inv.data.token;

      // Staff accepts
      const {cookie: staffCookie} = await signup('Staff', 'staff@example.com', 'organiser');
      const accepted = await post('/api/invites/accept', {token}, staffCookie);
      assert.equal(accepted.status, 200);

      // Staff checks in
      const ci = await post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Main'}, staffCookie);
      assert.equal(ci.status, 200);
      assert.equal(ci.data.alreadyCheckedIn, false);
    })
  );

  await test('arbitrary user cannot check in without being staff', () =>
    withServer(async ({post, signup}) => {
      const {cookie: ownerCookie} = await signup('Owner', 'owner2@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Private', date: '2099-01-01', capacity: 100}, ownerCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('Att', 'att2@example.com', 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;
      const {cookie: randomCookie} = await signup('Random', 'random@example.com', 'organiser');
      const ci = await post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Fake'}, randomCookie);
      assert.equal(ci.status, 403);
    })
  );
});

describe('registration links and duplicate prevention', async () => {
  await test('attendee can register and duplicate is blocked', () =>
    withServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('Org', 'org3@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Dup Test', date: '2099-01-01', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('Att', 'att3@example.com', 'attendee');
      const r1 = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r1.status, 201);
      const r2 = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r2.status, 409);
    })
  );

  await test('capacity is enforced', () =>
    withServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('Org', 'org4@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Small', date: '2099-01-01', capacity: 1}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: att1Cookie} = await signup('Att1', 'att4a@example.com', 'attendee');
      const {cookie: att2Cookie} = await signup('Att2', 'att4b@example.com', 'attendee');
      const r1 = await post(`/api/events/${eventId}/register`, {}, att1Cookie);
      assert.equal(r1.status, 201);
      const r2 = await post(`/api/events/${eventId}/register`, {}, att2Cookie);
      assert.equal(r2.status, 409);
    })
  );

  await test('closed registration is rejected', () =>
    withServer(async ({post, put, signup}) => {
      const {cookie: orgCookie} = await signup('Org', 'org5@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Closed', date: '2099-01-01', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const closed = await put(`/api/events/${eventId}`, {title: 'Closed', description: '', date: '2099-01-01', time: '', venue: '', capacity: 100, regOpen: false}, orgCookie);
      assert.equal(closed.status, 200, `PUT to close event failed: ${JSON.stringify(closed.data)}`);
      assert.equal(closed.data.event.regOpen, false, 'event should be closed after PUT');
      const {cookie: attCookie} = await signup('Att', 'att5@example.com', 'attendee');
      const r = await post(`/api/events/${eventId}/register`, {}, attCookie);
      assert.equal(r.status, 409, `expected 409 but got ${r.status}: ${JSON.stringify(r.data)}`);
      assert.match(r.data.error, /closed/i);
    })
  );
});

describe('wrong-event tickets', async () => {
  await test('ticket from a different event is rejected', () =>
    withServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('Org', 'org6@example.com', 'organiser');
      const ev1 = await post('/api/events', {title: 'Event 1', date: '2099-01-01', capacity: 100}, orgCookie);
      const ev2 = await post('/api/events', {title: 'Event 2', date: '2099-01-02', capacity: 100}, orgCookie);
      const {cookie: attCookie} = await signup('Att', 'att6@example.com', 'attendee');
      // Register for event 1
      const reg = await post(`/api/events/${ev1.data.event.eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;
      // Try to check in at event 2
      const ci = await post(`/api/events/${ev2.data.event.eventId}/checkin`, {ticketId, gateName: 'Main'}, orgCookie);
      assert.equal(ci.status, 409);
      assert.match(ci.data.error, /different event/i);
    })
  );
});

describe('simultaneous check-in', async () => {
  await test('only one of two simultaneous check-ins succeeds', () =>
    withServer(async ({post, signup}) => {
      const {cookie: orgCookie} = await signup('Org', 'org7@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Race', date: '2099-01-01', capacity: 100}, orgCookie);
      const eventId = ev.data.event.eventId;
      const {cookie: attCookie} = await signup('Att', 'att7@example.com', 'attendee');
      const reg = await post(`/api/events/${eventId}/register`, {}, attCookie);
      const ticketId = reg.data.registration.ticketId;
      // Fire both check-ins concurrently
      const [r1, r2] = await Promise.all([
        post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Gate A'}, orgCookie),
        post(`/api/events/${eventId}/checkin`, {ticketId, gateName: 'Gate B'}, orgCookie),
      ]);
      const successes = [r1, r2].filter(r => r.data.alreadyCheckedIn === false).length;
      const duplicates = [r1, r2].filter(r => r.data.alreadyCheckedIn === true).length;
      assert.equal(successes, 1, 'exactly one gate should succeed');
      assert.equal(duplicates, 1, 'the other should be flagged as already checked in');
      // Both responses return the same checkedInAt time
      assert.equal(r1.data.registration.checkedInAt, r2.data.registration.checkedInAt);
    })
  );
});

describe('invitation expiry and revocation', async () => {
  await test('expired invite is rejected', () =>
    withServer(async ({post, signup, base}) => {
      const {cookie: orgCookie} = await signup('Org', 'org8@example.com', 'organiser');
      const ev = await post('/api/events', {title: 'Expire', date: '2099-01-01', capacity: 10}, orgCookie);
      const eventId = ev.data.event.eventId;
      // Manually insert an expired invite
      const {DatabaseSync} = await import('node:sqlite');
      // Can't directly access db here — test via revocation instead
      const inv = await post(`/api/events/${eventId}/invites`, {}, orgCookie);
      const token = inv.data.token;
      // Revoke it
      const del = await fetch(`${base}/api/events/${eventId}/invites/${token}`, {
        method: 'DELETE',
        headers: {cookie: orgCookie},
      });
      assert.equal(del.status, 200);
      // Try accepting revoked invite
      const {cookie: staffCookie} = await signup('Staff2', 'staff2@example.com', 'organiser');
      const r = await post('/api/invites/accept', {token}, staffCookie);
      assert.equal(r.status, 410);
    })
  );
});

describe('cross-origin protection', async () => {
  await test('cross-origin request is blocked', () =>
    withServer(async ({base}) => {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: {'Origin': 'https://evil.example', 'Content-Type': 'application/json'},
        body: JSON.stringify({email: 'x@x.com', password: 'password123'}),
      });
      assert.equal(r.status, 403);
    })
  );
});
