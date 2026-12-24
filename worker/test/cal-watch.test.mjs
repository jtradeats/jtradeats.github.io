import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import standalone from '../cal-standalone.js';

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
const call = async (env, method, path, { auth = true, body } = {}) => {
  const res = await standalone.fetch(new Request(BASE + path, { method, headers: auth ? AUTH : {}, body: body ? JSON.stringify(body) : undefined }), env, {});
  return { status: res.status, data: await res.json() };
};
const setup = async () => {
  const env = { DB: makeD1() };
  await call(env, 'PUT', '/drift/sync', { body: { baseRev: 0, payload: '{}', enc: 'json' } });
  return { env, token: (await call(env, 'POST', '/drift/hook/token')).data.token };
};
const inbox = async env => (await call(env, 'GET', '/drift/inbox')).data.items;

test('a workout link adds to the inbox, once per workout, and reads nothing back', async () => {
  const { env, token } = await setup();
  const r = await call(env, 'GET', `/drift/workout/${token}?who=w&type=Traditional%20Strength%20Training`, { auth: false });
  assert.deepEqual(r.data, { ok: true, type: 'Traditional Strength Training' });
  await call(env, 'POST', `/drift/workout/${token}?who=w&type=Traditional%20Strength%20Training`, { auth: false });
  const items = await inbox(env);
  assert.equal(items.length, 1);
  assert.equal(items[0].who, 'w');
  assert.equal((await call(env, 'GET', `/drift/workout/${'0'.repeat(32)}?type=Run`, { auth: false })).status, 404);
  assert.equal((await call(env, 'GET', '/drift/inbox', { auth: false })).status, 401);
});

test('filed workouts leave the inbox; reset ends the old link; delete clears it', async () => {
  const { env, token } = await setup();
  await call(env, 'GET', `/drift/workout/${token}?type=Running`, { auth: false });
  await call(env, 'GET', `/drift/workout/${token}?type=Rowing`, { auth: false });
  const items = await inbox(env);
  await call(env, 'POST', '/drift/inbox/done', { body: { ids: [items.find(i => i.type === 'Running').id] } });
  assert.deepEqual((await inbox(env)).map(i => i.type), ['Rowing']);
  const next = (await call(env, 'POST', '/drift/hook/token')).data.token;
  assert.notEqual(next, token);
  assert.equal((await call(env, 'GET', `/drift/workout/${token}?type=Running`, { auth: false })).status, 404);
  await call(env, 'POST', '/drift/sync/delete');
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM drift_inbox').get().n, 0);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM drift_hooks').get().n, 0);
});
