import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { CalClock, RETRY_MS } from '../src/cal-clock.js';
import { nextAlertAt, armClock } from '../src/cal-alert.js';

const DB = () => { const db = new DatabaseSync(':memory:'); return { db, prepare(sql) { let a = []; const w = {
  bind(...x) { a = x; return w; },
  async run() { return { meta: { changes: Number(db.prepare(sql).run(...a).changes) } }; },
  async first() { return db.prepare(sql).get(...a) || null; },
  async all() { return { results: db.prepare(sql).all(...a) }; } }; return w; } }; };

test('the clock arms for the next alert, retries a failure, then stops', async () => {
  const env = { DB: DB(), VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', VAPID_SUBJECT: 'mailto:a@b.c' };
  let alarm = null;
  const clock = new CalClock({ storage: { setAlarm: async t => { alarm = t; }, deleteAlarm: async () => { alarm = null; } } }, env);
  env.CLOCK = { idFromName: n => n, get: () => clock };
  assert.equal(await nextAlertAt(env), null);
  const add = (k, at) => env.DB.db.prepare('INSERT INTO drift_alerts VALUES (?,?,?,?,?,0)').run('id', k, new Date(at).toISOString(), 't', 'b');
  const later = Date.now() + 3600000;
  add('later', later);
  await armClock(env);
  assert.equal(alarm, null);            // no subscribed device: nothing to wake for
  env.DB.db.prepare('INSERT INTO drift_push_subs VALUES (?,?,?,?,?)').run('id', 'https://web.push.apple.com/x', 'bad-key', 'bad-auth', 'now');
  assert.equal(await armClock(env), true);
  assert.equal(alarm, later);
  add('now', Date.now() - 1000);        // due, but this device's keys are broken, so the send fails
  const before = Date.now();
  await clock.alarm();
  assert.ok(alarm >= before + RETRY_MS);
  env.DB.db.exec('DELETE FROM drift_alerts');
  await clock.alarm();
  assert.equal(alarm, null);
});
