// Single-file J. planner sync/calendar Worker for the Cloudflare dashboard code editor (browser deploy).
// Paste this whole file into the Worker named cal (https://cal.jtradeats.workers.dev),
// then add a D1 binding: variable DB -> database market-dashboard.
// Source of truth: src/drift.js + src/cal.js. This file is generated from them.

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

const SYNC_SCHEMA = [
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
  'CREATE TABLE IF NOT EXISTS drift_revs (id TEXT NOT NULL, rev INTEGER NOT NULL, updated_at TEXT NOT NULL, enc TEXT NOT NULL DEFAULT \'json\', PRIMARY KEY (id, rev))'
];

const CHUNK_CHARS = 350000;              // base64 chars per D1 row (well under the row limit)
const MAX_PAYLOAD_CHARS = 10 * 1024 * 1024; // compressed payload sent by the planner
const MAX_FEED_CHARS = 900000;           // calendar feed text kept on the head row
const MAX_ICS_CHARS = 2 * 1024 * 1024;   // external subscription feed size limit
const KEEP_REVS = 8;                     // retained revisions for 3-way merge

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-ICS-ETag, X-ICS-Modified, If-None-Match, If-Modified-Since',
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

function normalizeSyncKey(raw) {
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

function splitChunks(text, size = CHUNK_CHARS) {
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
function safeIcsUrl(raw) {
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
      r = await fetch(target, { method: 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(9000) });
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
  if (len > MAX_ICS_CHARS) return jsonReply({ error: 'That calendar is larger than 2 MB. Export a smaller date range.' }, 413);
  let text = '';
  try { text = await r.text(); } catch (e) { return jsonReply({ error: 'The calendar file could not be read.' }, 502); }
  if (text.length > MAX_ICS_CHARS) return jsonReply({ error: 'That calendar is larger than 2 MB. Export a smaller date range.' }, 413);
  if (!/BEGIN:VCALENDAR/i.test(text)) return jsonReply({ error: 'That link did not return a calendar (.ics) file.' }, 502);
  const h = { ...CORS, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' };
  if (r.headers.get('ETag')) h.ETag = r.headers.get('ETag');
  if (r.headers.get('Last-Modified')) h['Last-Modified'] = r.headers.get('Last-Modified');
  return new Response(text, { status: 200, headers: h });
}

async function driftRoute(req, env, ctx, url) {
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
  if (!path.startsWith('/drift/sync') && path !== '/drift/feed/rotate') return jsonReply({ error: 'not found' }, 404);

  if (!dbOf(env)) return jsonReply({ error: 'Sync storage is not set up on the server yet.' }, 503);
  const key = bearerKey(req);
  if (!key) return jsonReply({ error: 'Add a valid Drift sync key to continue.' }, 401);
  let id;
  try { await ensureSchema(env); id = await syncIdOf(key); }
  catch (e) { return jsonReply({ error: String((e && e.message) || e).slice(0, 180) }, 503); }

  try {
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
        d.prepare('DELETE FROM drift_sync WHERE id = ?1').bind(id)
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

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/drift/')) return driftRoute(req, env, ctx, url);
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-ICS-ETag, X-ICS-Modified, If-None-Match, If-Modified-Since'
        }
      });
    }
    return new Response(JSON.stringify({ ok: true, service: 'cal', routes: '/drift/*' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
};
