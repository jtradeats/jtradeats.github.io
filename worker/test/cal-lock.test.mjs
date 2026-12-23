import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import standalone from '../cal-standalone.js';
import { driftRoute, KEEP_DAYS, CHUNK_CHARS } from '../src/drift.js';

function makeD1() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    prepare(sql) {
      const w = { _a: [], bind(...a) { w._a = a; return w; },
        async run() { db.prepare(sql).run(...w._a); return { success: true }; },
        async first() { const r = db.prepare(sql).get(...w._a); return r ? { ...r } : null; },
        async all() { return { results: db.prepare(sql).all(...w._a).map(r => ({ ...r })) }; } };
      return w;
    },
    async batch(stmts) { db.exec('BEGIN'); try { for (const s of stmts) await s.run(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}
const BASE = 'https://cal.jtradeats.workers.dev';
const AUTH = { Authorization: 'Bearer DRIFT-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH' };
const call = (env, method, path, { auth = true, body } = {}) => {
  const req = new Request(BASE + path, { method, headers: auth ? AUTH : {}, body: body ? JSON.stringify(body) : undefined });
  return driftRoute(req, env, {}, new URL(req.url));
};
const today = () => new Date().toISOString().slice(0, 10);
const put = (env, baseRev, payload, day = today()) => call(env, 'PUT', '/drift/sync', { body: { baseRev, payload, enc: 'json', day } });
const days = async env => (await (await call(env, 'GET', '/drift/sync/days')).json()).days;

test('readable saves get no daily copy and no backup link contents', async () => {
  const env = { DB: makeD1() };
  await put(env, 0, '{"a":1}');
  assert.deepEqual(await days(env), []);
  const { token } = await (await call(env, 'POST', '/drift/backup/token')).json();
  assert.equal((await call(env, 'GET', `/drift/backup/${token}.json`, { auth: false })).status, 409);
});

test('daily copy holds the locked copy from before the first save of a day', async () => {
  const env = { DB: makeD1() };
  await put(env, 0, 'CALE1.first');
  let list = await days(env);
  assert.equal(list.length, 1);
  await put(env, 1, 'CALE1.second');
  let one = await (await call(env, 'GET', `/drift/sync/days?day=${today()}`)).json();
  assert.equal(one.payload, 'CALE1.first');            // later saves the same day do not replace it
  env.DB.db.exec("UPDATE drift_snaps SET day = '2000-01-01'; UPDATE drift_snap_chunks SET day = '2000-01-01'");
  await put(env, 2, 'CALE1.third');
  one = await (await call(env, 'GET', `/drift/sync/days?day=${today()}`)).json();
  assert.equal(one.payload, 'CALE1.second');           // as it stood before today's save
});

test('first locked save after readable ones is copied, large payloads stay whole, only 30 days kept', async () => {
  const env = { DB: makeD1() };
  await put(env, 0, '{"a":1}');
  const big = 'CALE1.' + 'x'.repeat(CHUNK_CHARS * 2 + 5);
  await put(env, 1, big);
  const one = await (await call(env, 'GET', `/drift/sync/days?day=${today()}`)).json();
  assert.equal(one.payload, big);
  for (let i = 1; i <= KEEP_DAYS + 3; i++) {
    env.DB.db.prepare('INSERT OR IGNORE INTO drift_snaps (id, day, at, size) SELECT id, ?, at, size FROM drift_snaps WHERE day = ?').run(`1999-01-${String(i).padStart(2, '0')}`, today());
  }
  env.DB.db.prepare('DELETE FROM drift_snaps WHERE day = ?').run(today());
  await put(env, 2, 'CALE1.next');
  const list = await days(env);
  assert.equal(list.length, KEEP_DAYS);
  assert.equal(list[0].day, today());
});

test('days and token need the key; link serves the latest locked copy; reset and delete end it', async () => {
  const env = { DB: makeD1() };
  await put(env, 0, 'CALE1.one');
  assert.equal((await call(env, 'GET', '/drift/sync/days', { auth: false })).status, 401);
  assert.equal((await call(env, 'GET', '/drift/backup/token', { auth: false })).status, 401);
  const a = (await (await call(env, 'POST', '/drift/backup/token')).json()).token;
  const file = await (await call(env, 'GET', `/drift/backup/${a}.json`, { auth: false })).json();
  assert.equal(file.locked, 'CALE1.one');
  assert.equal(file.app, 'drift');
  const b = (await (await call(env, 'POST', '/drift/backup/token')).json()).token;
  assert.equal((await call(env, 'GET', `/drift/backup/${a}.json`, { auth: false })).status, 404);
  await call(env, 'POST', '/drift/sync/delete');
  assert.equal((await call(env, 'GET', `/drift/backup/${b}.json`, { auth: false })).status, 404);
  for (const t of ['drift_snaps', 'drift_snap_chunks', 'drift_backup']) assert.equal(env.DB.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
});

test('the single-file build serves the same routes', async () => {
  const env = { DB: makeD1() };
  const req = new Request(BASE + '/drift/sync/days', { headers: AUTH });
  const res = await standalone.fetch(req, env, {});
  assert.equal(res.status, 200);
});
