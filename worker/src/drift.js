// J. planner (cal.html) cloud sync + calendar feed + external .ics subscription proxy.
//
// Design goals:
// - No account or email. A device creates a random 160-bit key. The key is the bearer secret;
//   the Worker stores only its SHA-256 hash as the row id. A second device joins by pasting the key.
// - Strong consistency for sync: the head, revision list and payload chunks live in D1, not KV
//   (KV is eventually consistent and caps writes at 1,000/day on the free plan).
// - Calendar subscription: the latest ICS text is kept with the head row and served from a stable
//   token URL with an ETag. Calendar apps poll that URL directly; no login is needed for the feed.
// - External subscriptions: a small, guarded read-only proxy fetches https .ics links so a browser
//   can refresh them without CORS problems. Private/localhost targets and non-443 ports are refused.
//
// Routes (all under /drift/*):
//   GET    /drift/sync                 bearer key; latest {rev, updatedAt, feedToken, feedRev, payload, enc}
//   GET    /drift/sync?head=1          bearer key; light head check (no payload)
//   GET    /drift/sync?rev=N           bearer key; an older retained payload (used for 3-way merge)
//   PUT    /drift/sync                 bearer key; {baseRev, payload, enc, feedIcs, updatedAt, deviceId}
//   POST   /drift/sync/delete          bearer key; delete this sync's rows and feed
//   POST   /drift/feed/rotate          bearer key; new feed token, old feed URL stops working
//   GET    /drift/calendar/<token>.ics public read-only calendar feed (ETag, Last-Modified, HEAD ok)
//   GET    /drift/ics?url=<https ics>  guarded proxy for subscribing to an external calendar
//   GET    /drift/sync/days            bearer key; list of daily copies ({day, at, size})
//   GET    /drift/sync/days?day=D      bearer key; one daily copy
//   GET    /drift/backup/token         bearer key; the backup link token, if made
//   POST   /drift/backup/token         bearer key; make or replace it
//   GET    /drift/backup/<token>.json  the latest cloud copy, only if it is locked (encrypted on the device)
//   GET    /drift/hook/token           bearer key; the workout link token, if made
//   POST   /drift/hook/token           bearer key; make or replace it
//   GET|POST /drift/workout/<token>?who=j|w&type=Running   a Shortcut records a finished workout
//   GET    /drift/inbox                bearer key; workouts not yet filed by the page
//   POST   /drift/inbox/done           bearer key; {ids} filed, remove them
//
// The page encrypts the payload before sending it (it starts with LOCK_TAG); this file never holds the key.
// Daily copies and the backup link only ever carry locked payloads.

export const SYNC_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS drift_sync (
    id TEXT PRIMARY KEY,
    rev INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT,
    enc TEXT NOT NULL DEFAULT 'json',
    size INTEGER NOT NULL DEFAULT 0,
    feed_token TEXT NOT NULL,
    feed_rev INTEGER NOT NULL DEFAULT 0,
    feed_ics TEXT NOT NULL DEFAULT '',
    feed_updated_at TEXT
  )`,
  'CREATE TABLE IF NOT EXISTS drift_chunks (id TEXT NOT NULL, rev INTEGER NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, rev, idx))',
  'CREATE TABLE IF NOT EXISTS drift_revs (id TEXT NOT NULL, rev INTEGER NOT NULL, updated_at TEXT NOT NULL, enc TEXT NOT NULL DEFAULT \'json\', PRIMARY KEY (id, rev))',
  'CREATE TABLE IF NOT EXISTS drift_snaps (id TEXT NOT NULL, day TEXT NOT NULL, at TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, day))',
  'CREATE TABLE IF NOT EXISTS drift_snap_chunks (id TEXT NOT NULL, day TEXT NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, day, idx))',
  'CREATE TABLE IF NOT EXISTS drift_backup (id TEXT PRIMARY KEY, token TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS drift_hooks (id TEXT PRIMARY KEY, token TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS drift_inbox (id TEXT NOT NULL, item TEXT NOT NULL, who TEXT NOT NULL, type TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (id, item))',
  'CREATE TABLE IF NOT EXISTS drift_quick (token TEXT PRIMARY KEY, id TEXT, who TEXT)',
  'CREATE TABLE IF NOT EXISTS drift_quick_items (id TEXT, item TEXT, at TEXT, data TEXT, PRIMARY KEY (id, item))'
];

export const CHUNK_CHARS = 350000;              // base64 chars per D1 row (well under the row limit)
export const MAX_PAYLOAD_CHARS = 10 * 1024 * 1024; // compressed payload sent by the planner
export const MAX_FEED_CHARS = 900000;           // calendar feed text kept on the head row
export const MAX_ICS_CHARS = 12 * 1024 * 1024;   // external subscription feed size limit (a Gmail feed with years of history passes 2 MB, and a feed over the limit stopped refreshing, which left deleted events on the calendar)
export const KEEP_REVS = 8;                     // retained revisions for 3-way merge
export const KEEP_DAYS = 30;                    // daily copies
export const LOCK_TAG = 'CALE1.';
export const INBOX_DAYS = 60;                   // unfiled workouts are dropped after this
export const INBOX_MAX = 300;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Cal-Proof, X-ICS-ETag, X-ICS-Modified, If-None-Match, If-Modified-Since',
  'Access-Control-Expose-Headers': 'ETag, Last-Modified, X-Sync-Rev'
};
const JSON_HEADERS = { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const UA = 'JPlanner/1.0 (calendar subscription refresh)';

const readyBy = new WeakMap();
const dbOf = env => (env && env.DB && typeof env.DB.prepare === 'function' ? env.DB : null);

async function ensureSchema(env) {
  const d = dbOf(env);
  if (!d) throw new Error('Sync storage is not set up on the server.');
  let r = readyBy.get(d);
  if (!r) {
    r = (async () => { for (const sql of SYNC_SCHEMA) await d.prepare(sql).run(); return true; })();
    readyBy.set(d, r);
  }
  try { await r; } catch (e) { readyBy.delete(d); throw e; }
}

function jsonReply(data, status = 200, extra) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...(extra || {}) } });
}

export function normalizeSyncKey(raw) {
  let u = String(raw || '').trim().toUpperCase();
  if (!u) return '';
  const formatted = /^DRIFT[\s-]/.test(u) || /^DRIFT[A-Z2-7]{32}$/.test(u);
  if (formatted) u = u.slice(5);
  u = u.replace(/[^A-Z2-7]/g, '');
  return u.length === 32 ? u : '';
}

async function syncIdOf(key) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function bearerKey(req) {
  const h = req.headers.get('Authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? normalizeSyncKey(m[1]) : '';
}

function newFeedToken() {
  return crypto.randomUUID().replace(/-/g, '');
}

async function getHead(env, id) {
  return env.DB.prepare('SELECT id, rev, updated_at, updated_by, enc, size, feed_token, feed_rev, feed_ics, feed_updated_at FROM drift_sync WHERE id = ?1').bind(id).first();
}

async function readPayload(env, id, rev) {
  const r = await env.DB.prepare('SELECT data FROM drift_chunks WHERE id = ?1 AND rev = ?2 ORDER BY idx ASC').bind(id, rev).all();
  const rows = r.results || [];
  return rows.map(x => x.data).join('');
}

// The day the writing device says it is, if it is close to the server's date; otherwise the server's.
function copyDay(raw, now) {
  const d = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
  return d && Math.abs(Date.parse(d) - Date.parse(now)) < 3 * 86400000 ? d : now.slice(0, 10);
}

// On the first save of a day, keep the copy as it stood before that save (or this one, if there is no locked copy before it).
async function dailyCopy(env, id, head, payload, newRev, day, now) {
  const d = env.DB;
  if (await d.prepare('SELECT day FROM drift_snaps WHERE id = ?1 AND day = ?2').bind(id, day).first()) return [];
  let rev = 0, at = now, size = payload.length;
  if (head) {
    const first = await d.prepare('SELECT substr(data, 1, 6) AS tag FROM drift_chunks WHERE id = ?1 AND rev = ?2 AND idx = 0').bind(id, head.rev).first();
    if (first && first.tag === LOCK_TAG) { rev = head.rev; at = head.updated_at; size = head.size; }
  }
  if (!rev && payload.startsWith(LOCK_TAG)) rev = newRev;
  if (!rev) return [];
  const old = `day NOT IN (SELECT day FROM drift_snaps WHERE id = ?1 ORDER BY day DESC LIMIT ${KEEP_DAYS})`;
  return [
    d.prepare('INSERT OR IGNORE INTO drift_snap_chunks (id, day, idx, data) SELECT id, ?2, idx, data FROM drift_chunks WHERE id = ?1 AND rev = ?3').bind(id, day, rev),
    d.prepare('INSERT OR IGNORE INTO drift_snaps (id, day, at, size) VALUES (?1, ?2, ?3, ?4)').bind(id, day, at, size),
    d.prepare(`DELETE FROM drift_snap_chunks WHERE id = ?1 AND ${old}`).bind(id),
    d.prepare(`DELETE FROM drift_snaps WHERE id = ?1 AND ${old}`).bind(id)
  ];
}

export function splitChunks(text, size = CHUNK_CHARS) {
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length ? out : [''];
}

function headOut(head, withPayload) {
  const out = {
    exists: true,
    rev: head.rev,
    updatedAt: head.updated_at,
    feedToken: head.feed_token,
    feedRev: head.feed_rev,
    feedUpdatedAt: head.feed_updated_at || null,
    size: head.size || 0
  };
  if (withPayload) { out.enc = head.enc || 'json'; out.payload = withPayload === true ? '' : withPayload; }
  return out;
}

function emptyCalendar() {
  return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//J. planner//EN\r\nCALSCALE:GREGORIAN\r\nX-WR-CALNAME:J. planner\r\nEND:VCALENDAR\r\n';
}

function etagMatches(header, etag) {
  if (!header) return false;
  const want = String(etag).replace(/^W\//, '');
  return String(header).split(',').some(t => t.trim().replace(/^W\//, '') === want);
}

/* ---------- External .ics URL guard ---------- */
export function safeIcsUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '443') return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!h) return null;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return null;
  if (h.startsWith('[') || h.includes(':')) return null;            // IPv6 literal
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const p = m.slice(1).map(Number);
    if (p.some(n => n > 255)) return null;
    if (p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] === 169 && p[1] === 254 || p[0] === 172 && p[1] >= 16 && p[1] <= 31 || p[0] === 192 && p[1] === 168 || p[0] === 100 && p[1] >= 64 && p[1] <= 127 || p[0] >= 224) return null;
    return u.href;
  }
  if (!h.includes('.')) return null;                                // single-label internal host
  return u.href;
}

async function icsProxy(req, url) {
  if (req.method !== 'GET') return jsonReply({ error: 'GET only' }, 405);
  const raw = url.searchParams.get('url') || '';
  let target = safeIcsUrl(raw);
  if (!target) return jsonReply({ error: 'Use a public https:// calendar link (webcal:// is accepted in the app and converted).' }, 400);
  const etag = req.headers.get('X-ICS-ETag') || '';
  const modified = req.headers.get('X-ICS-Modified') || '';
  let r = null;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const headers = { 'User-Agent': UA, Accept: 'text/calendar, text/plain;q=0.8, */*;q=0.5' };
      if (etag) headers['If-None-Match'] = etag;
      if (modified) headers['If-Modified-Since'] = modified;
      // cacheTtl 0: never let Cloudflare's edge hand back an older copy of someone's calendar (deleted events would linger).
      r = await fetch(target, { method: 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(25000), cf: { cacheTtl: 0, cacheEverything: false } });
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        const loc = r.headers.get('Location');
        if (!loc) return jsonReply({ error: 'That calendar link redirected without a new address.' }, 502);
        target = safeIcsUrl(new URL(loc, target).href);
        if (!target) return jsonReply({ error: 'That calendar link redirected to an address this proxy will not open.' }, 502);
        continue;
      }
      break;
    }
  } catch (e) {
    return jsonReply({ error: 'The calendar link did not answer in time, or could not be reached.' }, 502);
  }
  if (!r) return jsonReply({ error: 'The calendar link redirected too many times.' }, 502);
  if (r.status === 304) {
    const h = { ...CORS, 'Cache-Control': 'no-store' };
    if (r.headers.get('ETag')) h.ETag = r.headers.get('ETag');
    if (r.headers.get('Last-Modified')) h['Last-Modified'] = r.headers.get('Last-Modified');
    return new Response(null, { status: 304, headers: h });
  }
  if (!r.ok) return jsonReply({ error: `The calendar link answered HTTP ${r.status}.` }, 502);
  const len = Number(r.headers.get('Content-Length')) || 0;
  if (len > MAX_ICS_CHARS) return jsonReply({ error: 'That calendar is larger than 12 MB. Export a smaller date range.' }, 413);
  let text = '';
  try { text = await r.text(); } catch (e) { return jsonReply({ error: 'The calendar file could not be read.' }, 502); }
  if (text.length > MAX_ICS_CHARS) return jsonReply({ error: 'That calendar is larger than 12 MB. Export a smaller date range.' }, 413);
  if (!/BEGIN:VCALENDAR/i.test(text)) return jsonReply({ error: 'That link did not return a calendar (.ics) file.' }, 502);
  const h = { ...CORS, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' };
  if (r.headers.get('ETag')) h.ETag = r.headers.get('ETag');
  if (r.headers.get('Last-Modified')) h['Last-Modified'] = r.headers.get('Last-Modified');
  return new Response(text, { status: 200, headers: h });
}

// Small helpers shared with cal-alert.js (the alerts routes use the same bearer key and hashed id).
export { syncIdOf, bearerKey, jsonReply, dbOf, ensureSchema };

export async function driftRoute(req, env, ctx, url) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const path = url.pathname;

  // Public calendar feed: /drift/calendar/<token>.ics
  let fm = /^\/drift\/calendar\/([a-f0-9]{32})\.ics$/.exec(path);
  if (fm) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET only', { status: 405, headers: CORS });
    try {
      await ensureSchema(env);
      const head = await env.DB.prepare('SELECT feed_token, feed_rev, feed_ics, feed_updated_at, updated_at FROM drift_sync WHERE feed_token = ?1').bind(fm[1]).first();
      if (!head) return new Response('Calendar feed not found.', { status: 404, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
      const body = head.feed_ics || emptyCalendar();
      const etag = `"f${head.feed_rev}-${body.length.toString(36)}"`;
      const when = head.feed_updated_at || head.updated_at;
      const headers = {
        ...CORS,
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="planner-calendar.ics"',
        'Cache-Control': 'public, max-age=30, must-revalidate',
        ETag: etag,
        'Last-Modified': new Date(when || Date.now()).toUTCString()
      };
      if (etagMatches(req.headers.get('If-None-Match'), etag)) return new Response(null, { status: 304, headers });
      return new Response(req.method === 'HEAD' ? null : body, { status: 200, headers });
    } catch (e) {
      return new Response('Calendar feed is unavailable right now.', { status: 503, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  }

  if (path === '/drift/ics') return icsProxy(req, url);

  // Backup link, for a Shortcut that files a copy in iCloud Drive. Locked payloads only.
  const bm = /^\/drift\/backup\/([a-f0-9]{32})\.json$/.exec(path);
  if (bm) {
    if (req.method !== 'GET') return jsonReply({ error: 'GET only' }, 405);
    try {
      await ensureSchema(env);
      const row = await env.DB.prepare('SELECT id FROM drift_backup WHERE token = ?1').bind(bm[1]).first();
      const head = row ? await getHead(env, row.id) : null;
      if (!head) return jsonReply({ error: 'Backup link not found.' }, 404);
      const locked = await readPayload(env, row.id, head.rev);
      if (!locked.startsWith(LOCK_TAG)) return jsonReply({ error: 'The cloud copy is not encrypted, so it is not served here.' }, 409);
      return jsonReply({ app: 'drift', locked, exportedAt: head.updated_at }, 200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="planner-backup-locked.json"' });
    } catch (e) { return jsonReply({ error: 'Backup is unavailable right now.' }, 503); }
  }
  // A Shortcut on the phone posts a finished workout. The link can only add; it reads nothing back.
  const wm = /^\/drift\/workout\/([a-f0-9]{32})$/.exec(path);
  if (wm) {
    if (req.method !== 'GET' && req.method !== 'POST') return jsonReply({ error: 'GET or POST only' }, 405);
    try {
      await ensureSchema(env);
      const row = await env.DB.prepare('SELECT id FROM drift_hooks WHERE token = ?1').bind(wm[1]).first();
      if (!row) return jsonReply({ error: 'Workout link not found.' }, 404);
      const who = url.searchParams.get('who') === 'w' ? 'w' : 'j';
      const type = String(url.searchParams.get('type') || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || 'Workout';
      const now = new Date().toISOString(), d = env.DB;
      // An automation can fire twice for one workout.
      const twin = await d.prepare('SELECT item FROM drift_inbox WHERE id = ?1 AND who = ?2 AND type = ?3 AND at > ?4').bind(row.id, who, type, new Date(Date.now() - 120000).toISOString()).first();
      if (!twin) {
        await d.prepare('INSERT INTO drift_inbox (id, item, who, type, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(row.id, newFeedToken(), who, type, now).run();
        await d.prepare('DELETE FROM drift_inbox WHERE id = ?1 AND at < ?2').bind(row.id, new Date(Date.now() - INBOX_DAYS * 86400000).toISOString()).run();
        await d.prepare(`DELETE FROM drift_inbox WHERE id = ?1 AND item NOT IN (SELECT item FROM drift_inbox WHERE id = ?1 ORDER BY at DESC LIMIT ${INBOX_MAX})`).bind(row.id).run();
      }
      return jsonReply({ ok: true, type });
    } catch (e) { return jsonReply({ error: 'The workout could not be saved.' }, 503); }
  }
  const keyed = ['/drift/feed/rotate', '/drift/backup/token', '/drift/hook/token', '/drift/inbox', '/drift/inbox/done'];
  if (!path.startsWith('/drift/sync') && !keyed.includes(path)) return jsonReply({ error: 'not found' }, 404);

  if (!dbOf(env)) return jsonReply({ error: 'Sync storage is not set up on the server yet.' }, 503);
  const key = bearerKey(req);
  if (!key) return jsonReply({ error: 'Add a valid Drift sync key to continue.' }, 401);
  let id;
  try { await ensureSchema(env); id = await syncIdOf(key); }
  catch (e) { return jsonReply({ error: String((e && e.message) || e).slice(0, 180) }, 503); }

  try {
    if (path === '/drift/backup/token') {
      if (req.method === 'GET') {
        const row = await env.DB.prepare('SELECT token FROM drift_backup WHERE id = ?1').bind(id).first();
        return jsonReply({ token: row ? row.token : '' });
      }
      if (req.method !== 'POST') return jsonReply({ error: 'GET or POST only' }, 405);
      if (!await getHead(env, id)) return jsonReply({ error: 'No cloud copy exists for that key yet.' }, 404);
      const token = newFeedToken();
      await env.DB.prepare('INSERT INTO drift_backup (id, token) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET token = excluded.token').bind(id, token).run();
      return jsonReply({ ok: true, token });
    }

    if (path === '/drift/hook/token') {
      if (req.method === 'GET') {
        const row = await env.DB.prepare('SELECT token FROM drift_hooks WHERE id = ?1').bind(id).first();
        return jsonReply({ token: row ? row.token : '' });
      }
      if (req.method !== 'POST') return jsonReply({ error: 'GET or POST only' }, 405);
      if (!await getHead(env, id)) return jsonReply({ error: 'No cloud copy exists for that key yet.' }, 404);
      const token = newFeedToken();
      await env.DB.prepare('INSERT INTO drift_hooks (id, token) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET token = excluded.token').bind(id, token).run();
      return jsonReply({ ok: true, token });
    }

    if (path === '/drift/inbox') {
      if (req.method !== 'GET') return jsonReply({ error: 'GET only' }, 405);
      const r = await env.DB.prepare('SELECT item, who, type, at FROM drift_inbox WHERE id = ?1 ORDER BY at ASC').bind(id).all();
      return jsonReply({ items: (r.results || []).map(x => ({ id: x.item, who: x.who, type: x.type, at: x.at })) });
    }

    if (path === '/drift/inbox/done') {
      if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
      let body;
      try { body = await req.json(); } catch (e) { return jsonReply({ error: 'The body must be JSON.' }, 400); }
      const ids = (body && Array.isArray(body.ids) ? body.ids : []).filter(x => typeof x === 'string').slice(0, INBOX_MAX);
      for (const item of ids) await env.DB.prepare('DELETE FROM drift_inbox WHERE id = ?1 AND item = ?2').bind(id, item).run();
      return jsonReply({ ok: true });
    }

    if (path === '/drift/sync/days') {
      if (req.method !== 'GET') return jsonReply({ error: 'GET only' }, 405);
      const day = url.searchParams.get('day');
      if (day === null) {
        const r = await env.DB.prepare('SELECT day, at, size FROM drift_snaps WHERE id = ?1 ORDER BY day DESC').bind(id).all();
        return jsonReply({ days: r.results || [] });
      }
      const r = await env.DB.prepare('SELECT data FROM drift_snap_chunks WHERE id = ?1 AND day = ?2 ORDER BY idx ASC').bind(id, day.slice(0, 10)).all();
      if (!(r.results || []).length) return jsonReply({ error: 'No copy is kept for that day.' }, 404);
      return jsonReply({ day: day.slice(0, 10), payload: r.results.map(x => x.data).join('') });
    }

    if (path === '/drift/feed/rotate') {
      if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
      const head = await getHead(env, id);
      if (!head) return jsonReply({ error: 'No cloud copy exists for that key yet.' }, 404);
      const now = new Date().toISOString(), token = newFeedToken();
      await env.DB.prepare('UPDATE drift_sync SET feed_token = ?1, feed_rev = ?2, feed_updated_at = ?3 WHERE id = ?4').bind(token, (head.feed_rev || 0) + 1, now, id).run();
      return jsonReply({ ok: true, feedToken: token, feedRev: (head.feed_rev || 0) + 1, feedUpdatedAt: now });
    }

    if (path === '/drift/sync/delete') {
      if (req.method !== 'POST') return jsonReply({ error: 'POST only' }, 405);
      const d = env.DB;
      const stmts = [
        d.prepare('DELETE FROM drift_chunks WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_revs WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_sync WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_snap_chunks WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_snaps WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_backup WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_hooks WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_inbox WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_quick WHERE id = ?1').bind(id),
        d.prepare('DELETE FROM drift_quick_items WHERE id = ?1').bind(id)
      ];
      if (typeof d.batch === 'function') await d.batch(stmts); else for (const s of stmts) await s.run();
      return jsonReply({ ok: true });
    }

    if (path === '/drift/sync') {
      if (req.method === 'GET' || req.method === 'HEAD') {
        const q = url.searchParams;
        if (q.has('rev')) {
          const rev = Math.max(0, Math.floor(Number(q.get('rev')) || 0));
          if (!rev) return jsonReply({ error: 'No saved copy exists at that revision.' }, 404);
          const meta = await env.DB.prepare('SELECT rev, updated_at, enc FROM drift_revs WHERE id = ?1 AND rev = ?2').bind(id, rev).first();
          if (!meta) return jsonReply({ error: 'That older copy is no longer kept.' }, 404);
          const payload = await readPayload(env, id, rev);
          return jsonReply({ exists: true, rev, updatedAt: meta.updated_at, payload, enc: meta.enc || 'json' });
        }
        const head = await getHead(env, id);
        if (!head) return jsonReply({ exists: false });
        if (q.has('head')) return jsonReply(headOut(head, false));
        const payload = await readPayload(env, id, head.rev);
        const out = headOut(head, true);
        out.payload = payload;
        return jsonReply(out);
      }
      if (req.method === 'PUT') {
        let body;
        try { body = await req.json(); } catch (e) { return jsonReply({ error: 'The sync body must be JSON.' }, 400); }
        if (!body || typeof body !== 'object') return jsonReply({ error: 'The sync body must be JSON.' }, 400);
        const baseRev = Math.max(0, Math.floor(Number(body.baseRev) || 0));
        const payload = body.payload;
        const enc = body.enc === 'gzip-b64' ? 'gzip-b64' : 'json';
        if (typeof payload !== 'string' || !payload.length) return jsonReply({ error: 'The sync payload is missing.' }, 400);
        if (payload.length > MAX_PAYLOAD_CHARS) return jsonReply({ error: 'The planner data is larger than the 10 MB cloud limit. Export a backup and remove old photos.' }, 413);
        const now = new Date().toISOString();
        const updatedBy = typeof body.deviceId === 'string' ? body.deviceId.slice(0, 80) : '';
        const head = await getHead(env, id);
        if (head && head.rev !== baseRev) return jsonReply({ error: 'conflict', rev: head.rev, updatedAt: head.updated_at }, 409);
        if (!head && baseRev !== 0) return jsonReply({ error: 'conflict', rev: 0 }, 409);
        const newRev = head ? head.rev + 1 : 1;
        const feedToken = head ? head.feed_token : newFeedToken();
        let feedIcs = head ? (head.feed_ics || '') : '';
        let feedRev = head ? (head.feed_rev || 0) : 0;
        let feedUpdatedAt = head ? head.feed_updated_at : null;
        let feedStored = true;
        if (typeof body.feedIcs === 'string' && body.feedIcs !== feedIcs) {
          if (body.feedIcs.length <= MAX_FEED_CHARS) { feedIcs = body.feedIcs; feedRev += 1; feedUpdatedAt = now; }
          else feedStored = false;
        }
        const chunks = splitChunks(payload);
        const d = env.DB, stmts = [];
        stmts.push(d.prepare('INSERT INTO drift_revs (id, rev, updated_at, enc) VALUES (?1, ?2, ?3, ?4)').bind(id, newRev, now, enc));
        chunks.forEach((chunk, idx) => stmts.push(d.prepare('INSERT INTO drift_chunks (id, rev, idx, data) VALUES (?1, ?2, ?3, ?4)').bind(id, newRev, idx, chunk)));
        if (head) {
          stmts.push(d.prepare('UPDATE drift_sync SET rev = ?1, updated_at = ?2, updated_by = ?3, enc = ?4, size = ?5, feed_token = ?6, feed_rev = ?7, feed_ics = ?8, feed_updated_at = ?9 WHERE id = ?10 AND rev = ?11')
            .bind(newRev, now, updatedBy, enc, payload.length, feedToken, feedRev, feedIcs, feedUpdatedAt, id, head.rev));
        } else {
          stmts.push(d.prepare('INSERT INTO drift_sync (id, rev, updated_at, updated_by, enc, size, feed_token, feed_rev, feed_ics, feed_updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
            .bind(id, newRev, now, updatedBy, enc, payload.length, feedToken, feedRev, feedIcs, feedUpdatedAt));
        }
        stmts.push(...await dailyCopy(env, id, head, payload, newRev, copyDay(body.day, now), now));
        const cutoff = newRev - KEEP_REVS;
        if (cutoff > 0) {
          stmts.push(d.prepare('DELETE FROM drift_chunks WHERE id = ?1 AND rev <= ?2').bind(id, cutoff));
          stmts.push(d.prepare('DELETE FROM drift_revs WHERE id = ?1 AND rev <= ?2').bind(id, cutoff));
        }
        try {
          if (typeof d.batch === 'function') await d.batch(stmts); else for (const s of stmts) await s.run();
        } catch (e) {
          // Two writers can race for the same next revision; the primary key on drift_revs lets one win.
          const again = await getHead(env, id).catch(() => null);
          if (again && again.rev !== baseRev) return jsonReply({ error: 'conflict', rev: again.rev, updatedAt: again.updated_at }, 409);
          if (!again && baseRev === 0) return jsonReply({ error: 'conflict', rev: 0 }, 409);
          throw e;
        }
        return jsonReply({ ok: true, rev: newRev, updatedAt: now, feedToken, feedRev, feedUpdatedAt, feedStored, size: payload.length, chunks: chunks.length });
      }
      return jsonReply({ error: 'GET or PUT only' }, 405);
    }
    return jsonReply({ error: 'not found' }, 404);
  } catch (e) {
    return jsonReply({ error: String((e && e.message) || e).slice(0, 180) }, 500);
  }
}
