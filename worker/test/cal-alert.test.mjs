import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { webcrypto as wc, createECDH, createHmac, createDecipheriv } from 'node:crypto';
import calWorker from '../src/cal.js';
import standaloneWorker from '../cal-standalone.js';
import { encryptPayload, vapidJwt, safePushEndpoint, b64uEncode, b64uDecode } from '../src/cal-push.js';
import { runDueAlerts } from '../src/cal-alert.js';

function makeD1() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    prepare(sql) {
      const w = { _a: [], bind(...a) { w._a = a; return w; },
        async run() { const i = db.prepare(sql).run(...w._a); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { const r = db.prepare(sql).get(...w._a); return r ? { ...r } : null; },
        async all() { return { results: db.prepare(sql).all(...w._a).map(r => ({ ...r })) }; } };
      return w;
    },
    async batch(st) { db.exec('BEGIN'); try { const o = []; for (const s of st) o.push(await s.run()); db.exec('COMMIT'); return o; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}
const BASE = 'https://cal.jtradeats.workers.dev';
const KEY = 'DRIFT-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH';
const AUTH = { Authorization: `Bearer ${KEY}` };
const TICK = 'tick-secret-0123456789abcdef';

// A fake phone: real P-256 key + auth secret, and the RFC 8291 decrypt written independently with node:crypto.
function makePhone() {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
  const auth = wc.getRandomValues(new Uint8Array(16));
  return { ecdh, auth, p256dh: b64uEncode(ecdh.getPublicKey()), authB64: b64uEncode(auth) };
}
function hkdf(salt, ikm, info, len) {
  const prk = createHmac('sha256', salt).update(ikm).digest();
  return createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len);
}
function decrypt(phone, body) {
  const b = Buffer.from(body);
  const salt = b.subarray(0, 16), idlen = b[20], asPub = b.subarray(21, 21 + idlen), cipher = b.subarray(21 + idlen);
  const secret = phone.ecdh.computeSecret(asPub);
  const ikm = hkdf(Buffer.from(phone.auth), secret, Buffer.concat([Buffer.from('WebPush: info\0'), phone.ecdh.getPublicKey(), asPub]), 32);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cipher.subarray(cipher.length - 16));
  const plain = Buffer.concat([d.update(cipher.subarray(0, cipher.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  return plain.subarray(0, plain.length - 1).toString('utf8');
}
async function vapidEnv() {
  const kp = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64uEncode(new Uint8Array(await wc.subtle.exportKey('raw', kp.publicKey)));
  const jwk = await wc.subtle.exportKey('jwk', kp.privateKey);
  return { DB: makeD1(), VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: jwk.d, VAPID_SUBJECT: 'mailto:test@example.com', CAL_TICK_SECRET: TICK, _pubKey: kp.publicKey };
}
async function call(w, env, method, path, { headers = {}, body } = {}) {
  const req = new Request(BASE + path, { method, headers: { ...headers, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return w.fetch(req, env, {});
}
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123';

test('payload encryption round-trips like a real phone would decrypt it', async () => {
  const phone = makePhone();
  const body = await encryptPayload(JSON.stringify({ title: 'planner', body: 'Call mum · 19:00' }), phone.p256dh, phone.authB64);
  assert.equal(JSON.parse(decrypt(phone, body)).body, 'Call mum · 19:00');
  const body2 = await encryptPayload('x'.repeat(1500), phone.p256dh, phone.authB64);
  assert.equal(decrypt(phone, body2).length, 1500);
  await assert.rejects(() => encryptPayload('x', b64uEncode(new Uint8Array(65)), phone.authB64));
});

test('VAPID token verifies against the public key and names the push service origin', async () => {
  const env = await vapidEnv();
  const jwt = await vapidJwt('https://fcm.googleapis.com', env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, 1000);
  const [h, c, s] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(h, 'base64url')).alg, 'ES256');
  const claims = JSON.parse(Buffer.from(c, 'base64url'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.equal(claims.sub, 'mailto:test@example.com'); assert.equal(claims.exp, 1000 + 43200);
  assert.ok(await wc.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, env._pubKey, b64uDecode(s), new TextEncoder().encode(`${h}.${c}`)));
});

test('only real push-service endpoints are accepted', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.equal(safePushEndpoint(ok), true, ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://evil.example.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x', 'https://169.254.169.254/x', 'nope']) assert.equal(safePushEndpoint(bad), false, bad);
});

test('alert routes: key, auth, subscription, replace-unsent upload', async () => {
  const env = await vapidEnv();
  let r = await call(calWorker, env, 'GET', '/drift/push/key');
  assert.equal(r.status, 200); assert.equal((await r.json()).publicKey, env.VAPID_PUBLIC_KEY);
  r = await call(calWorker, { DB: makeD1() }, 'GET', '/drift/push/key');
  assert.equal(r.status, 503);
  r = await call(calWorker, env, 'PUT', '/drift/push/alerts', { body: { alerts: [] } });
  assert.equal(r.status, 401);
  const phone = makePhone();
  r = await call(calWorker, env, 'PUT', '/drift/push/subscription', { headers: AUTH, body: { subscription: { endpoint: 'https://evil.example.com/x', keys: { p256dh: phone.p256dh, auth: phone.authB64 } } } });
  assert.equal(r.status, 400);
  r = await call(calWorker, env, 'PUT', '/drift/push/subscription', { headers: AUTH, body: { subscription: { endpoint: ENDPOINT, keys: { p256dh: phone.p256dh, auth: phone.authB64 } } } });
  assert.equal(r.status, 200);
  const at = new Date(Date.now() + 3600e3).toISOString();
  r = await call(calWorker, env, 'PUT', '/drift/push/alerts', { headers: AUTH, body: { alerts: [{ k: 'a@2027-01-01', at, title: 'planner', body: 'One' }, { k: 'a@2027-01-01', at, body: 'dup' }, { k: 'bad', at: 'nonsense', body: 'x' }] } });
  assert.equal((await r.json()).count, 1);
  await call(calWorker, env, 'PUT', '/drift/push/alerts', { headers: AUTH, body: { alerts: [{ k: 'b@2027-01-02', at, body: 'Two' }] } });
  const rows = env.DB.db.prepare('SELECT k FROM drift_alerts ORDER BY k').all().map(x => x.k);
  assert.deepEqual(rows, ['b@2027-01-02']);                       // the unsent one was replaced
  r = await call(calWorker, env, 'POST', '/drift/push/unsubscribe', { headers: AUTH, body: { endpoint: ENDPOINT } });
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) n FROM drift_push_subs').get().n, 0);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) n FROM drift_alerts').get().n, 0); // no device left, no alerts kept
});

test('tick sends due alerts once, drops stale ones, removes dead subscriptions', async () => {
  const env = await vapidEnv();
  const phone = makePhone(), dead = makePhone();
  const sub = (ep, p) => call(calWorker, env, 'PUT', '/drift/push/subscription', { headers: AUTH, body: { subscription: { endpoint: ep, keys: { p256dh: p.p256dh, auth: p.authB64 } } } });
  await sub(ENDPOINT, phone);
  await sub('https://updates.push.services.mozilla.com/wpush/v2/dead', dead);
  const now = Date.now(), iso = ms => new Date(now + ms).toISOString();
  await call(calWorker, env, 'PUT', '/drift/push/alerts', { headers: AUTH, body: { alerts: [
    { k: 'due@1', at: iso(-60e3), title: 'planner', body: 'Pay rent · 09:00' },
    { k: 'future@1', at: iso(3600e3), body: 'later' },
    { k: 'stale@1', at: iso(-8 * 3600e3), body: 'too old' }
  ] } });
  assert.equal((await call(calWorker, env, 'POST', '/drift/push/tick')).status, 401);
  assert.equal((await call(calWorker, env, 'POST', '/drift/push/tick', { headers: { Authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await call(calWorker, { ...env, CAL_TICK_SECRET: '' }, 'POST', '/drift/push/tick', { headers: { Authorization: 'Bearer ' } })).status, 401);

  const sent = [];
  const fakeFetch = async (url, init) => { sent.push({ url, init }); return new Response(null, { status: url.includes('dead') ? 410 : 201 }); };
  const res = await runDueAlerts(env, now, { fetch: fakeFetch });
  assert.deepEqual(res, { sent: 1, failed: 0, dropped: 1 });
  assert.equal(sent.length, 2);
  const good = sent.find(s => s.url === ENDPOINT);
  assert.equal(JSON.parse(decrypt(phone, good.init.body)).body, 'Pay rent · 09:00');
  assert.match(good.init.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  assert.equal(good.init.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) n FROM drift_push_subs').get().n, 1);   // the 410 one is gone
  const again = await runDueAlerts(env, now + 1000, { fetch: fakeFetch });
  assert.deepEqual(again, { sent: 0, failed: 0, dropped: 0 });                             // nothing is sent twice
  await call(calWorker, env, 'PUT', '/drift/push/alerts', { headers: AUTH, body: { alerts: [{ k: 'due@1', at: iso(-60e3), body: 'again' }] } });
  assert.deepEqual(await runDueAlerts(env, now + 2000, { fetch: fakeFetch }), { sent: 0, failed: 0, dropped: 0 }); // re-upload of a sent alert is ignored
  const hits = []; const realFetch = globalThis.fetch; globalThis.fetch = async (u, i) => { hits.push(u); return new Response(null, { status: 201 }); };
  try {
    await call(calWorker, env, 'PUT', '/drift/push/alerts', { headers: AUTH, body: { alerts: [{ k: 'tick@1', at: iso(-1000), body: 'via tick' }] } });
    const t = await call(calWorker, env, 'POST', '/drift/push/tick', { headers: { Authorization: `Bearer ${TICK}` } });
    assert.equal(t.status, 200); assert.equal((await t.json()).sent, 1); assert.equal(hits.length, 1);
  } finally { globalThis.fetch = realFetch; }
});

test('the dashboard single file has the alert routes, and the scheduled hook is optional', async () => {
  const env = await vapidEnv();
  const r = await call(standaloneWorker, env, 'GET', '/drift/push/key');
  assert.equal(r.status, 200);
  const pre = await call(standaloneWorker, env, 'OPTIONS', '/drift/push/alerts');
  assert.equal(pre.status, 204);
  assert.equal(typeof calWorker.scheduled, 'function');
  await calWorker.scheduled({}, env, { waitUntil: p => p });
});

async function pushEnv() {
  const env = await vapidEnv(), phone = makePhone();
  await call(calWorker, env, 'PUT', '/drift/push/subscription', { headers: AUTH, body: { subscription: { endpoint: ENDPOINT, keys: { p256dh: phone.p256dh, auth: phone.authB64 } } } });
  const sent = [], opts = { fetch: async () => { sent.push(1); return { status: 201 }; } };
  const upload = (alerts, q = '') => call(calWorker, env, 'PUT', '/drift/push/alerts' + q, { headers: AUTH, body: { alerts } });
  return { env, sent, opts, upload };
}
const alertAt = (k, ms) => ({ k, at: new Date(ms).toISOString(), title: 't', body: 'b' });

test('an alert that already fired is sent again only if its time moves later', async () => {
  const { env, sent, opts, upload } = await pushEnv(), t0 = Date.now();
  await upload([alertAt('e1@d', t0)]); await runDueAlerts(env, t0 + 1000, opts);
  await upload([alertAt('e1@d', t0)]); await runDueAlerts(env, t0 + 2000, opts);
  assert.equal(sent.length, 1);
  await upload([alertAt('e1@d', t0 + 3600000)]); await runDueAlerts(env, t0 + 3601000, opts);
  assert.equal(sent.length, 2);
});

test('a profile with no device does not hold up the other one', async () => {
  const { env, sent, opts, upload } = await pushEnv(), t0 = Date.now();
  await upload(Array.from({ length: 25 }, (_, i) => alertAt('w' + i, t0 - 60000)), '?who=w');
  await upload([alertAt('j1', t0)]);
  const r = await runDueAlerts(env, t0 + 1000, opts);
  assert.deepEqual([r.sent, r.failed, sent.length], [1, 0, 1]);
});
