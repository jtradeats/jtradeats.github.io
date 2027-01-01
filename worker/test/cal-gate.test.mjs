import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import standalone from '../cal-standalone.js';
import worker from '../src/cal.js';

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
const KEY = 'Bearer DRIFT-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH';
const SALT = 'c2FsdC1udW1iZXItb25lAA==', SALT2 = 'c2FsdC1udW1iZXItdHdvAA==';
const A = `${SALT}:${'a'.repeat(64)}`, B = `${SALT2}:${'b'.repeat(64)}`, WRONG = `${SALT}:${'f'.repeat(64)}`;
const locked = salt => `CALE1.600000.${salt}.aXY=.ZGF0YQ==`;

for (const [name, w] of [['module', worker], ['single file', standalone]]) {
  const call = (env, method, path, { proof, body, auth = true } = {}) => w.fetch(new Request(BASE + path, { method, headers: { ...(auth ? { Authorization: KEY } : {}), ...(proof ? { 'X-Cal-Proof': proof } : {}) }, body: body ? JSON.stringify(body) : undefined }), env, {});
  const put = (env, baseRev, payload, proof) => call(env, 'PUT', '/drift/sync', { proof, body: { baseRev, payload, enc: 'json' } });
  const keyed = [['GET', '/drift/sync'], ['GET', '/drift/sync?head=1'], ['GET', '/drift/sync?rev=1'], ['GET', '/drift/sync/days'], ['PUT', '/drift/sync'], ['POST', '/drift/sync/delete'], ['POST', '/drift/feed/rotate'], ['GET', '/drift/backup/token'], ['POST', '/drift/backup/token'], ['POST', '/drift/hook/token'], ['GET', '/drift/inbox'], ['POST', '/drift/inbox/done'], ['PUT', '/drift/push/subscription'], ['PUT', '/drift/push/alerts'], ['POST', '/drift/push/test'], ['POST', '/drift/quick/token'], ['GET', '/drift/quick/inbox'], ['POST', '/drift/quick/done'], ['GET', '/drift/widget/status'], ['POST', '/drift/widget/token?money=1'], ['PUT', '/drift/widget/data'], ['POST', '/drift/widget/off']];

  test(`${name}: without encryption the key works as before`, async () => {
    const env = { DB: makeD1() };
    assert.equal((await put(env, 0, '{"a":1}')).status, 200);
    assert.equal((await call(env, 'GET', '/drift/sync')).status, 200);
  });

  test(`${name}: an encrypted copy not yet claimed stays usable, then the first good device closes it`, async () => {
    const env = { DB: makeD1() };
    await put(env, 0, locked(SALT));                                   // as saved by today's page
    assert.equal((await call(env, 'GET', '/drift/sync')).status, 200);
    await call(env, 'GET', '/drift/sync?head=1', { proof: B });         // another salt cannot claim it
    assert.equal((await call(env, 'GET', '/drift/sync')).status, 200);
    await call(env, 'GET', '/drift/sync?head=1', { proof: A });
    for (const [method, path] of keyed) {
      for (const proof of [undefined, WRONG]) {
        const res = await call(env, method, path, { proof, body: method === 'GET' ? undefined : {} });
        const out = await res.json();
        assert.equal(res.status, 403, `${method} ${path}`);
        assert.deepEqual(out, { error: 'Enter your passphrase to sync.', needPass: true, salt: SALT, iter: 600000 });
        assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
      }
    }
    assert.equal((await call(env, 'GET', '/drift/sync', { proof: A })).status, 200);
  });

  test(`${name}: link tokens keep working without key or proof`, async () => {
    const env = { DB: makeD1() };
    await put(env, 0, locked(SALT), A);
    const get = async path => (await call(env, 'POST', path, { proof: A })).json();
    const feed = (await (await call(env, 'GET', '/drift/sync', { proof: A })).json()).feedToken;
    assert.equal((await call(env, 'GET', `/drift/calendar/${feed}.ics`, { auth: false })).status, 200);
    assert.equal((await call(env, 'GET', `/drift/backup/${(await get('/drift/backup/token')).token}.json`, { auth: false })).status, 200);
    assert.equal((await call(env, 'GET', `/drift/workout/${(await get('/drift/hook/token')).token}`, { auth: false })).status, 200);
    assert.equal((await call(env, 'POST', `/drift/quick/${(await get('/drift/quick/token')).token}`, { auth: false, body: { text: 'buy milk', date: '2027-01-02' } })).status, 200);
    const widget = (await get('/drift/widget/token')).token;
    assert.equal((await call(env, 'PUT', '/drift/widget/data', { proof: A, body: { events: [] } })).status, 200);
    assert.equal((await call(env, 'GET', `/drift/widget/${widget}`, { auth: false })).status, 200);
  });

  test(`${name}: a new passphrase takes over and shuts the old one out`, async () => {
    const env = { DB: makeD1() };
    await put(env, 0, locked(SALT), A);
    assert.equal((await put(env, 1, locked(SALT2), B)).status, 403);            // new one alone is not enough
    assert.equal((await put(env, 1, locked(SALT2), `${B},${A}`)).status, 200);  // new plus old
    assert.equal((await call(env, 'GET', '/drift/sync', { proof: B })).status, 200);
    const old = await call(env, 'GET', '/drift/sync', { proof: A });
    assert.equal(old.status, 403);
    assert.equal((await old.json()).salt, SALT2);
  });

  test(`${name}: deleting the cloud copy clears the proof, alert devices and alerts`, async () => {
    const env = { DB: makeD1() };
    await put(env, 0, locked(SALT), A);
    await call(env, 'PUT', '/drift/push/alerts?who=w', { proof: A, body: { alerts: [{ k: 'x', at: '2030-01-01T00:00:00Z', title: 't', body: 'b' }] } });
    env.DB.db.exec("INSERT INTO drift_push_subs SELECT id, 'https://example.test/e', 'p', 'a', 'now' FROM drift_alerts");
    assert.equal((await call(env, 'POST', '/drift/sync/delete', { proof: A })).status, 200);
    for (const t of ['drift_auth', 'drift_push_subs', 'drift_alerts', 'drift_alert_rules', 'drift_sync'])
      assert.equal(env.DB.db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0, t);
  });
}
