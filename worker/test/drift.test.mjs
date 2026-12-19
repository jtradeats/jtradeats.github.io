import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import calWorker from '../src/cal.js';
import standaloneWorker from '../cal-standalone.js';
import { driftRoute, normalizeSyncKey, safeIcsUrl, CHUNK_CHARS } from '../src/drift.js';

// Small D1 adapter over Node's built-in SQLite so these tests exercise the real SQL and transactions.
function makeD1() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    prepare(sql) {
      const wrap = {
        _args: [],
        bind(...args) { wrap._args = args; return wrap; },
        async run() { const info = db.prepare(sql).run(...wrap._args); return { success: true, meta: { changes: Number(info.changes) } }; },
        async first() { const row = db.prepare(sql).get(...wrap._args); return row ? { ...row } : null; },
        async all() { return { results: db.prepare(sql).all(...wrap._args).map(r => ({ ...r })) }; }
      };
      return wrap;
    },
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}

const BASE = 'https://market-dashboard.jtradeats.workers.dev';
const KEY = 'DRIFT-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH';
const AUTH = { Authorization: `Bearer ${KEY}` };

function makeEnv() { return { DB: makeD1() }; }
async function call(env, method, path, { headers = {}, body } = {}) {
  const req = new Request(BASE + path, { method, headers: { ...headers, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return driftRoute(req, env, {}, new URL(req.url));
}
async function put(env, baseRev, payload, { feedIcs, enc = 'gzip-b64' } = {}) {
  return call(env, 'PUT', '/drift/sync', { headers: AUTH, body: { baseRev, payload, enc, feedIcs, updatedAt: new Date().toISOString(), deviceId: 'test-device' } });
}

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Drift Planner//EN\r\nBEGIN:VEVENT\r\nUID:test@drift.local\r\nDTSTART;VALUE=DATE:20270101\r\nSUMMARY:Test calendar entry\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';

test('sync keys normalize and invalid keys are rejected', async () => {
  assert.equal(normalizeSyncKey(KEY), 'AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH');
  assert.equal(normalizeSyncKey('aaaabbbbccccddddeeeeffffgggghhhh'), 'AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH');
  assert.equal(normalizeSyncKey('DRIFTAAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH'), 'AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH');
  assert.equal(normalizeSyncKey('short'), '');
  assert.equal(normalizeSyncKey('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-0000'), '');
  const env = makeEnv();
  const r = await call(env, 'GET', '/drift/sync');
  assert.equal(r.status, 401);
  const r2 = await call(env, 'GET', '/drift/sync?head=1', { headers: { Authorization: 'Bearer nope' } });
  assert.equal(r2.status, 401);
  const pre = await call(env, 'OPTIONS', '/drift/sync');
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), '*');
  assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/);
});

test('create, head check, latest pull, old revision pull and calendar feed', async () => {
  const env = makeEnv();
  assert.deepEqual(await (await call(env, 'GET', '/drift/sync?head=1', { headers: AUTH })).json(), { exists: false });
  const payload = 'A'.repeat(CHUNK_CHARS + 50) + 'END';
  const r = await put(env, 0, payload, { feedIcs: ICS });
  assert.equal(r.status, 200);
  const created = await r.json();
  assert.equal(created.rev, 1);
  assert.equal(created.ok, true);
  assert.match(created.feedToken, /^[a-f0-9]{32}$/);
  assert.equal(created.feedRev, 1);
  assert.equal(created.chunks, 2);
  assert.equal(created.feedStored, true);

  const head = await (await call(env, 'GET', '/drift/sync?head=1', { headers: AUTH })).json();
  assert.equal(head.exists, true);
  assert.equal(head.rev, 1);
  assert.equal(head.feedToken, created.feedToken);
  assert.equal(head.payload, undefined);
  assert.equal(head.size, payload.length);

  const latest = await (await call(env, 'GET', '/drift/sync', { headers: AUTH })).json();
  assert.equal(latest.rev, 1);
  assert.equal(latest.enc, 'gzip-b64');
  assert.equal(latest.payload, payload);
  assert.equal(latest.feedToken, created.feedToken);

  const old = await (await call(env, 'GET', '/drift/sync?rev=1', { headers: AUTH })).json();
  assert.equal(old.rev, 1);
  assert.equal(old.payload, payload);
  assert.equal(old.enc, 'gzip-b64');

  const feed = await call(env, 'GET', `/drift/calendar/${created.feedToken}.ics`);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('Content-Type'), /text\/calendar/);
  assert.match(feed.headers.get('Cache-Control'), /max-age=30/);
  const etag = feed.headers.get('ETag');
  assert.match(etag, /^"f1-/);
  assert.ok(feed.headers.get('Last-Modified'));
  assert.equal(await feed.text(), ICS);

  const headFeed = await call(env, 'HEAD', `/drift/calendar/${created.feedToken}.ics`);
  assert.equal(headFeed.status, 200);
  assert.equal(await headFeed.text(), '');

  const notModified = await call(env, 'GET', `/drift/calendar/${created.feedToken}.ics`, { headers: { 'If-None-Match': etag } });
  assert.equal(notModified.status, 304);
  assert.equal(await notModified.text(), '');

  const wrong = await call(env, 'GET', `/drift/calendar/${'0'.repeat(32)}.ics`);
  assert.equal(wrong.status, 404);
});

test('conflicts return 409, updates create revisions and old chunks are pruned', async () => {
  const env = makeEnv();
  const first = await (await put(env, 0, 'v1', { feedIcs: ICS })).json();
  const stale = await put(env, 0, 'stale-write');
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).rev, 1);

  const r2 = await put(env, 1, 'version-two', { feedIcs: ICS.replace('Test calendar entry', 'Renamed entry') });
  assert.equal(r2.status, 200);
  const v2 = await r2.json();
  assert.equal(v2.rev, 2);
  assert.equal(v2.feedToken, first.feedToken);
  assert.equal(v2.feedRev, 2);
  const latest = await (await call(env, 'GET', '/drift/sync', { headers: AUTH })).json();
  assert.equal(latest.payload, 'version-two');
  assert.equal(latest.rev, 2);
  const feed = await call(env, 'GET', `/drift/calendar/${first.feedToken}.ics`);
  assert.match(await feed.text(), /Renamed entry/);
  assert.match(feed.headers.get('ETag'), /^"f2-/);
  const old1 = await call(env, 'GET', '/drift/sync?rev=1', { headers: AUTH });
  assert.equal(old1.status, 200);
  assert.equal((await old1.json()).payload, 'v1');

  // Advance beyond the retention window.
  let rev = 2;
  for (let i = 3; i <= 10; i++) {
    const r = await put(env, rev, 'version-' + i);
    assert.equal(r.status, 200);
    rev = (await r.json()).rev;
  }
  assert.equal(rev, 10);
  const pruned = await call(env, 'GET', '/drift/sync?rev=1', { headers: AUTH });
  assert.equal(pruned.status, 404);
  const kept = await call(env, 'GET', '/drift/sync?rev=5', { headers: AUTH });
  assert.equal(kept.status, 200);
  assert.equal((await kept.json()).payload, 'version-5');
  assert.equal((await call(env, 'GET', '/drift/sync', { headers: AUTH }).then(r => r.json())).payload, 'version-10');
});

test('feed token rotation and cloud delete', async () => {
  const env = makeEnv();
  const created = await (await put(env, 0, 'payload', { feedIcs: ICS })).json();
  const rotated = await call(env, 'POST', '/drift/feed/rotate', { headers: AUTH });
  assert.equal(rotated.status, 200);
  const rr = await rotated.json();
  assert.notEqual(rr.feedToken, created.feedToken);
  assert.equal(rr.feedRev, created.feedRev + 1);
  assert.equal((await call(env, 'GET', `/drift/calendar/${created.feedToken}.ics`)).status, 404);
  const newFeed = await call(env, 'GET', `/drift/calendar/${rr.feedToken}.ics`);
  assert.equal(newFeed.status, 200);
  assert.equal(await newFeed.text(), ICS);

  const del = await call(env, 'POST', '/drift/sync/delete', { headers: AUTH });
  assert.equal(del.status, 200);
  assert.equal((await call(env, 'GET', '/drift/sync?head=1', { headers: AUTH }).then(r => r.json())).exists, false);
  assert.equal((await call(env, 'GET', `/drift/calendar/${rr.feedToken}.ics`)).status, 404);
  assert.equal((await call(env, 'GET', '/drift/sync?rev=1', { headers: AUTH })).status, 404);
  const fresh = await put(env, 0, 'new-start', { feedIcs: ICS });
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).rev, 1);
});

test('oversized payloads and feed text are handled without breaking sync', async () => {
  const env = makeEnv();
  const noFeed = await put(env, 0, 'ok', { feedIcs: 'X'.repeat(900001) });
  assert.equal(noFeed.status, 200);
  const body = await noFeed.json();
  assert.equal(body.feedStored, false);
  assert.equal(body.feedRev, 0);
  const feed = await call(env, 'GET', `/drift/calendar/${body.feedToken}.ics`);
  assert.equal(feed.status, 200);
  assert.match(await feed.text(), /BEGIN:VCALENDAR/);
  const bad = await call(env, 'PUT', '/drift/sync', { headers: AUTH, body: { baseRev: 1, payload: 'x'.repeat(10 * 1024 * 1024 + 1) } });
  assert.equal(bad.status, 413);
});

test('subscription URL guard and .ics proxy behaviour', async () => {
  assert.equal(safeIcsUrl('http://calendar.google.com/a.ics'), null);
  assert.equal(safeIcsUrl('https://localhost/a.ics'), null);
  assert.equal(safeIcsUrl('https://127.0.0.1/a.ics'), null);
  assert.equal(safeIcsUrl('https://10.1.2.3/a.ics'), null);
  assert.equal(safeIcsUrl('https://172.16.5.4/a.ics'), null);
  assert.equal(safeIcsUrl('https://192.168.1.2/a.ics'), null);
  assert.equal(safeIcsUrl('https://[::1]/a.ics'), null);
  assert.equal(safeIcsUrl('https://example.com:8443/a.ics'), null);
  assert.equal(safeIcsUrl('https://user:pass@example.com/a.ics'), null);
  assert.equal(safeIcsUrl('https://example.com/team.ics'), 'https://example.com/team.ics');

  const env = makeEnv();
  const rejected = await call(env, 'GET', '/drift/ics?url=' + encodeURIComponent('http://example.com/a.ics'));
  assert.equal(rejected.status, 400);

  const origFetch = globalThis.fetch;
  let seen = null;
  try {
    globalThis.fetch = async (target, opts) => {
      seen = { target, opts };
      return new Response(ICS, { status: 200, headers: { 'Content-Type': 'text/calendar', ETag: '"up-1"', 'Last-Modified': 'Fri, 18 Dec 2026 10:00:00 GMT' } });
    };
    const ok = await call(env, 'GET', '/drift/ics?url=' + encodeURIComponent('https://example.com/team.ics'), { headers: { 'X-ICS-ETag': '"old"', 'X-ICS-Modified': 'Thu, 17 Dec 2026 10:00:00 GMT' } });
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), ICS);
    assert.equal(ok.headers.get('ETag'), '"up-1"');
    assert.match(ok.headers.get('Content-Type'), /text\/calendar/);
    assert.equal(seen.opts.headers['If-None-Match'], '"old"');
    assert.equal(seen.opts.headers['If-Modified-Since'], 'Thu, 17 Dec 2026 10:00:00 GMT');
    assert.equal(seen.opts.redirect, 'manual');

    globalThis.fetch = async () => new Response(null, { status: 304, headers: { ETag: '"up-1"' } });
    const nm = await call(env, 'GET', '/drift/ics?url=' + encodeURIComponent('https://example.com/team.ics'), { headers: { 'X-ICS-ETag': '"up-1"' } });
    assert.equal(nm.status, 304);

    globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/secret.ics' } });
    const badRedirect = await call(env, 'GET', '/drift/ics?url=' + encodeURIComponent('https://example.com/team.ics'));
    assert.equal(badRedirect.status, 502);

    globalThis.fetch = async () => new Response('<html>not a calendar</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    const html = await call(env, 'GET', '/drift/ics?url=' + encodeURIComponent('https://example.com/team.ics'));
    assert.equal(html.status, 502);
  } finally { globalThis.fetch = origFetch; }
});

test('separate cal worker entry dispatches /drift routes and rejects unknown paths', async () => {
  const env = makeEnv();
  const req = new Request(BASE + '/drift/sync?head=1', { headers: AUTH });
  const res = await calWorker.fetch(req, env, {});
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { exists: false });
  const no = await calWorker.fetch(new Request(BASE + '/other'), env, {});
  assert.equal(no.status, 404);
  const pre = await calWorker.fetch(new Request(BASE + '/other', { method: 'OPTIONS' }), env, {});
  assert.equal(pre.status, 204);
});

test('single-file standalone worker matches the module worker for browser deploy', async () => {
  const env = makeEnv();
  const res = await standaloneWorker.fetch(new Request(BASE + '/drift/sync?head=1', { headers: AUTH }), env, {});
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { exists: false });
  const noKey = await standaloneWorker.fetch(new Request(BASE + '/drift/sync?head=1'), env, {});
  assert.equal(noKey.status, 401);
  const pre = await standaloneWorker.fetch(new Request(BASE + '/other', { method: 'OPTIONS' }), env, {});
  assert.equal(pre.status, 204);
});
