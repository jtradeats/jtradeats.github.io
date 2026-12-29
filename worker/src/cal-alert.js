// J. planner alerts: stores web-push subscriptions and the planner's upcoming reminder times,
// then a cron trigger sends the ones that are due. Own tables, all starting with drift_ like the rest.
//
// Why a separate alert list: the synced planner is one large compressed blob, far too heavy to open
// every minute. The page uploads a small list of fire times (UTC) instead; this file only reads that.
//
// Routes (bearer sync key, except /key):
//   GET  /drift/push/key            public; {publicKey} for PushManager.subscribe
//   PUT  /drift/push/subscription   {subscription:{endpoint, keys:{p256dh, auth}}}
//   POST /drift/push/unsubscribe    {endpoint}
//   PUT  /drift/push/alerts         {alerts:[{k, at, title, body}], quick}  replaces this key's unsent alerts;
//                                   quick = timings for quick log items the planner has not filed yet
//   POST /drift/push/test           sends a test push to this key's devices now
//   POST /drift/push/tick           bearer CAL_TICK_SECRET; sends due alerts (called by an outside timer)
// Add ?who=w to the bearer routes for the planner's second profile.
import { syncIdOf, bearerKey, jsonReply, dbOf } from './drift.js';
import { sendPush, pushConfigured, safePushEndpoint } from './cal-push.js';

export const ALERT_SCHEMA = [
  'CREATE TABLE IF NOT EXISTS drift_push_subs (id TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (id, endpoint))',
  'CREATE TABLE IF NOT EXISTS drift_alerts (id TEXT NOT NULL, k TEXT NOT NULL, at TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, k))',
  'CREATE INDEX IF NOT EXISTS drift_alerts_due ON drift_alerts (sent, at)',
  'CREATE TABLE IF NOT EXISTS drift_alert_rules (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
  // Same table as cal-quick.js: replacing the alert list has to know what still waits in the inbox
  'CREATE TABLE IF NOT EXISTS drift_quick_items (id TEXT, item TEXT, at TEXT, data TEXT, PRIMARY KEY (id, item))'
];
export const MAX_ALERTS = 500;
export const MAX_SUBS = 5;
export const STALE_MS = 6 * 3600 * 1000;   // an alert missed by more than this is dropped, not sent late
export const BATCH = 10;                    // alerts per run: stays under the free plan's 50 D1 queries and 50 fetches
// Alerts of a profile with no subscribed device wait (and go stale) without holding up anyone else's.
const HAS_DEVICE = 'EXISTS (SELECT 1 FROM drift_push_subs s WHERE s.id = drift_alerts.id)';

/** Ask the planner's clock (cal-clock.js) to re-read the next due time. Never fails the request. */
export async function armClock(env) {
  if (!env.CLOCK) return false;
  try { return (await env.CLOCK.get(env.CLOCK.idFromName('cal')).fetch('https://clock/arm', { method: 'POST' })).ok; }
  catch (e) { return false; }
}

/** Time (ms) of the earliest unsent alert, or null when there is nothing to wake for. */
export async function nextAlertAt(env) {
  if (!dbOf(env) || !pushConfigured(env)) return null;
  await ensureAlertSchema(env);
  const r = await env.DB.prepare(`SELECT MIN(at) AS at FROM drift_alerts WHERE sent = 0 AND ${HAS_DEVICE}`).first();
  return r && r.at ? Date.parse(r.at) : null;
}

const alertReadyBy = new WeakMap();
async function ensureAlertSchema(env) {
  const d = dbOf(env);
  if (!d) throw new Error('Sync storage is not set up on the server.');
  let r = alertReadyBy.get(d);
  if (!r) { r = (async () => { for (const sql of ALERT_SCHEMA) await d.prepare(sql).run(); return true; })(); alertReadyBy.set(d, r); }
  try { await r; } catch (e) { alertReadyBy.delete(d); throw e; }
}
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
function sameText(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
const isoOk = v => typeof v === 'string' && v.length <= 30 && !Number.isNaN(Date.parse(v));

// A wall clock time in a named zone, as UTC milliseconds. null when the zone is missing or unknown.
function zonedTime(date, time, zone) {
  if (!zone) return null;
  let fmt;
  try { fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return null; }
  const [y, m, d] = String(date).split('-').map(Number), [h, min] = String(time).split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min);
  const offset = t => { const o = {}; fmt.formatToParts(t).forEach(x => { o[x.type] = x.value; }); return Date.UTC(+o.year, o.month - 1, +o.day, o.hour % 24, +o.minute) - t; };
  const t = wall - offset(wall - offset(wall));
  return Number.isNaN(t) ? null : t;
}

const QUICK_KIND = { reminder: 'Reminder', todo: 'To-do', bill: 'Bill' };
const capitals = s => String(s).replace(/[^\s(\/-]+/g, w => w === w.toLowerCase() ? w.replace(/^\p{L}/u, c => c.toUpperCase()) : w);   // as the page's titleCase

/** Alerts for quick log items still waiting for the planner to file them. The timings are the ones
 *  the page last uploaded, and the keys match its own (entry id @ date), so nothing fires twice.
 *  items: [[inbox item id, parsed line]]. Returns how many alerts were set. */
export async function quickAlerts(env, id, who, items, now = Date.now()) {
  if (!dbOf(env)) return 0;
  await ensureAlertSchema(env);
  const d = env.DB, aid = id + (who === 'w' ? '.w' : '');
  const row = await d.prepare('SELECT data FROM drift_alert_rules WHERE id = ?1').bind(aid).first();
  if (!row) return 0;
  const rules = JSON.parse(row.data);
  let n = 0;
  for (const [item, p] of items) {
    // A to-do of only emoji is a habit being ticked
    if (!QUICK_KIND[p.kind] || (p.kind === 'todo' && !/[\p{L}\p{N}]/u.test(p.text))) continue;
    const leads = ((rules[p.kind] || {})[p.time ? 'at' : 'day'] || []).slice(0, 5);
    const start = zonedTime(p.date, p.time || rules.time || '09:00', p.tz || rules.zone);
    if (start === null) continue;
    const name = p.kind === 'bill' ? p.text : capitals(p.text);
    for (let i = 0; i < leads.length; i++) {
      const at = start - Number(leads[i]) * 60000;
      if (!Number.isFinite(at) || at < now - 3600000) continue;
      const k = 'q-' + item + '@' + p.date + (i ? '#' + (i + 1) : '');
      await d.prepare('INSERT OR IGNORE INTO drift_alerts (id, k, at, title, body, sent) VALUES (?1, ?2, ?3, ?4, ?5, 0)')
        .bind(aid, clip(k, 120), new Date(at).toISOString(), QUICK_KIND[p.kind] + ' · Calendar', clip(p.time ? name + ' · ' + p.time : name, 160)).run();
      n++;
    }
  }
  return n;
}

export async function alertRoute(req, env, ctx, url) {
  const path = url.pathname;
  if (path === '/drift/push/key') {
    if (req.method !== 'GET') return jsonReply({ error: 'GET only' }, 405);
    if (!pushConfigured(env)) return jsonReply({ error: 'Alerts are not set up on the server yet.' }, 503);
    return jsonReply({ publicKey: env.VAPID_PUBLIC_KEY, profiles: true, clock: !!env.CLOCK });
  }
  if (path === '/drift/push/tick') {
    // For an outside timer (cron-job.org, GitHub Actions) when Cloudflare cron is not available.
    if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
    const secret = String(env.CAL_TICK_SECRET || '');
    const m = /^Bearer\s+(.+)$/i.exec((req.headers.get('Authorization') || '').trim());
    if (secret.length < 16 || !m || !sameText(m[1], secret)) return jsonReply({ error: 'unauthorized' }, 401);
    if (!dbOf(env)) return jsonReply({ error: 'Sync storage is not set up on the server yet.' }, 503);
    try { const done = await runDueAlerts(env); await armClock(env); return jsonReply({ ok: true, ...done }); }
    catch (e) { return jsonReply({ error: clip((e && e.message) || e, 180) }, 500); }
  }
  if (!dbOf(env)) return jsonReply({ error: 'Sync storage is not set up on the server yet.' }, 503);
  const key = bearerKey(req);
  if (!key) return jsonReply({ error: 'Add a valid Drift sync key to continue.' }, 401);
  let id, base;
  // ?who=w keeps the second profile's alerts and devices apart from the first's, under the same sync key.
  try { await ensureAlertSchema(env); base = await syncIdOf(key); id = base + (url.searchParams.get('who') === 'w' ? '.w' : ''); }
  catch (e) { return jsonReply({ error: clip((e && e.message) || e, 180) }, 503); }
  const d = env.DB;
  let body = null;
  if (req.method === 'PUT' || req.method === 'POST') {
    const raw = await req.text();
    if (raw.length > 200000) return jsonReply({ error: 'too large' }, 413);
    try { body = raw ? JSON.parse(raw) : {}; } catch (e) { return jsonReply({ error: 'bad json' }, 400); }
  }
  try {
    if (path === '/drift/push/subscription') {
      if (req.method !== 'PUT') return jsonReply({ error: 'PUT only' }, 405);
      const sub = body && body.subscription, k = sub && sub.keys;
      if (!sub || !k || !safePushEndpoint(sub.endpoint) || typeof k.p256dh !== 'string' || typeof k.auth !== 'string') return jsonReply({ error: 'bad subscription' }, 400);
      const have = await d.prepare('SELECT endpoint FROM drift_push_subs WHERE id = ?1').bind(id).all();
      const list = (have.results || []).map(r => r.endpoint);
      if (!list.includes(sub.endpoint) && list.length >= MAX_SUBS) await d.prepare('DELETE FROM drift_push_subs WHERE id = ?1 AND endpoint = ?2').bind(id, list[0]).run();
      await d.prepare('INSERT INTO drift_push_subs (id, endpoint, p256dh, auth, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth')
        .bind(id, clip(sub.endpoint, 1000), clip(k.p256dh, 200), clip(k.auth, 100), new Date().toISOString()).run();
      await armClock(env);
      return jsonReply({ ok: true });
    }
    if (path === '/drift/push/unsubscribe') {
      if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
      const ep = clip(body && body.endpoint, 1000);
      if (ep) await d.prepare('DELETE FROM drift_push_subs WHERE id = ?1 AND endpoint = ?2').bind(id, ep).run();
      const left = await d.prepare('SELECT COUNT(*) AS n FROM drift_push_subs WHERE id = ?1').bind(id).first();
      if (!left || !left.n) await d.prepare('DELETE FROM drift_alerts WHERE id = ?1').bind(id).run();
      return jsonReply({ ok: true });
    }
    if (path === '/drift/push/alerts') {
      if (req.method !== 'PUT') return jsonReply({ error: 'PUT only' }, 405);
      const list = Array.isArray(body && body.alerts) ? body.alerts.slice(0, MAX_ALERTS) : null;
      if (!list) return jsonReply({ error: 'alerts must be a list' }, 400);
      const clean = [], seen = new Set();
      for (const a of list) {
        if (!a || typeof a.k !== 'string' || !a.k || !isoOk(a.at) || seen.has(a.k)) continue;
        seen.add(a.k);
        clean.push({ k: clip(a.k, 120), at: new Date(a.at).toISOString(), title: clip(a.title || 'planner', 80), body: clip(a.body, 200) });
      }
      // Replace the unsent ones; rows already sent stay so a re-upload cannot fire the same alert twice.
      // Kept: alerts of quick log items the planner has not filed yet, which this list cannot know about.
      const stmts = [d.prepare("DELETE FROM drift_alerts WHERE id = ?1 AND sent = 0 AND NOT EXISTS (SELECT 1 FROM drift_quick_items q WHERE q.id = ?2 AND instr(drift_alerts.k, 'q-' || q.item || '@') = 1)").bind(id, base)];
      // One that is in the list has been filed, so the list's time wins.
      for (const a of clean) if (a.k.startsWith('q-')) stmts.push(d.prepare('DELETE FROM drift_alerts WHERE id = ?1 AND k = ?2 AND sent = 0').bind(id, a.k));
      const rules = body.quick && typeof body.quick === 'object' ? JSON.stringify(body.quick) : '';
      if (rules && rules.length <= 2000) stmts.push(d.prepare('INSERT INTO drift_alert_rules (id, data) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET data = excluded.data').bind(id, rules));
      // A sent row whose time has since moved later is armed again; the same or an earlier time stays sent.
      for (const a of clean) stmts.push(d.prepare('INSERT INTO drift_alerts (id, k, at, title, body, sent) VALUES (?1, ?2, ?3, ?4, ?5, 0) ON CONFLICT(id, k) DO UPDATE SET at = excluded.at, title = excluded.title, body = excluded.body, sent = 0 WHERE excluded.at > drift_alerts.at').bind(id, a.k, a.at, a.title, a.body));
      if (typeof d.batch === 'function') await d.batch(stmts); else for (const s of stmts) await s.run();
      await armClock(env);
      return jsonReply({ ok: true, count: clean.length });
    }
    if (path === '/drift/push/test') {
      if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
      if (!pushConfigured(env)) return jsonReply({ error: 'Alerts are not set up on the server yet.' }, 503);
      const subs = await d.prepare('SELECT endpoint, p256dh, auth FROM drift_push_subs WHERE id = ?1').bind(id).all();
      const rows = subs.results || [];
      if (!rows.length) return jsonReply({ error: 'No device is subscribed.' }, 404);
      await armClock(env);
      let ok = 0;
      for (const s of rows) {
        const r = await sendPush(env, s, { title: clip(body && body.title, 80) || 'planner', body: clip(body && body.body, 200) || 'Alerts work.', tag: 'test' }).catch(() => ({ ok: false }));
        if (r.ok) ok++;
        if (r.gone) await d.prepare('DELETE FROM drift_push_subs WHERE id = ?1 AND endpoint = ?2').bind(id, s.endpoint).run();
      }
      return ok ? jsonReply({ ok: true, sent: ok }) : jsonReply({ error: 'The push service refused the message.' }, 502);
    }
    return jsonReply({ error: 'not found' }, 404);
  } catch (e) {
    return jsonReply({ error: clip((e && e.message) || e, 180) }, 500);
  }
}

/** Cron entry: send due alerts. Returns counts (used by tests). */
export async function runDueAlerts(env, now = Date.now(), opts = {}) {
  const out = { sent: 0, failed: 0, dropped: 0 };
  if (!dbOf(env) || !pushConfigured(env)) return out;
  await ensureAlertSchema(env);
  const d = env.DB, nowIso = new Date(now).toISOString(), staleIso = new Date(now - STALE_MS).toISOString();
  const dropped = await d.prepare('UPDATE drift_alerts SET sent = 2 WHERE sent = 0 AND at < ?1').bind(staleIso).run();
  out.dropped = (dropped.meta && dropped.meta.changes) || 0;
  const due = await d.prepare(`SELECT id, k, at, title, body FROM drift_alerts WHERE sent = 0 AND at <= ?1 AND ${HAS_DEVICE} ORDER BY at ASC LIMIT ?2`).bind(nowIso, BATCH).all();
  const devices = new Map();   // one lookup per profile, not one per alert
  for (const a of (due.results || [])) {
    // Claim first: a second run (or a retry) can never send the same alert twice.
    const claim = await d.prepare('UPDATE drift_alerts SET sent = 1 WHERE id = ?1 AND k = ?2 AND sent = 0').bind(a.id, a.k).run();
    if (!claim.meta || !claim.meta.changes) continue;
    if (!devices.has(a.id)) devices.set(a.id, (await d.prepare('SELECT endpoint, p256dh, auth FROM drift_push_subs WHERE id = ?1').bind(a.id).all()).results || []);
    let any = false;
    for (const s of devices.get(a.id)) {
      const r = await sendPush(env, s, { title: a.title, body: a.body, tag: a.k }, opts).catch(() => ({ ok: false }));
      if (r.ok) any = true;
      if (r.gone) await d.prepare('DELETE FROM drift_push_subs WHERE id = ?1 AND endpoint = ?2').bind(a.id, s.endpoint).run();
    }
    if (any) out.sent++;
    else { out.failed++; await d.prepare('UPDATE drift_alerts SET sent = 0 WHERE id = ?1 AND k = ?2').bind(a.id, a.k).run(); }
  }
  await d.prepare('DELETE FROM drift_alerts WHERE sent != 0 AND at < ?1').bind(new Date(now - 2 * 86400000).toISOString()).run();
  return out;
}
