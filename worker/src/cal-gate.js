// J. planner passphrase gate: once the cloud copy is encrypted, the sync key alone opens nothing.
// The page proves it holds the passphrase key with "X-Cal-Proof: <salt>:<hex>" (more than one pair, comma
// separated, right after a passphrase change). Only a hash of the proof is kept; it cannot decrypt anything.
// The gate switches on the first time a device that knows the passphrase talks to this Worker.
import { jsonReply, ensureSchema, syncIdOf, bearerKey, dbOf, LOCK_TAG } from './drift.js';

const AUTH_TABLE = 'CREATE TABLE IF NOT EXISTS drift_auth (id TEXT PRIMARY KEY, salt TEXT NOT NULL, iter INTEGER NOT NULL, hash TEXT NOT NULL)';
// Routes that carry their own link token or secret, so no sync key is involved.
const OPEN = /^\/drift\/(calendar\/|ics$|quote$|workout\/|backup\/[a-f0-9]{32}\.json$|quick\/[a-f0-9]{32}$|widget\/[a-f0-9]{32}$|push\/(key|tick)$)/;

// Optional owner lock: with CAL_SYNC_ID set (the id column of drift_sync, or several separated by commas), only those
// sync keys are accepted, so nobody else can start a copy on this Worker. Unset, any key works.
const ownerOnly = env => String(env.CAL_SYNC_ID || '').trim().toLowerCase();

const sha = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))).map(b => b.toString(16).padStart(2, '0')).join('');
const proofPairs = req => String(req.headers.get('X-Cal-Proof') || '').split(',').slice(0, 6)
  .map(x => /^\s*([A-Za-z0-9+/=]{16,64}):([a-f0-9]{64})\s*$/.exec(x)).filter(Boolean).map(m => ({ salt: m[1], proof: m[2] }));
const lockOf = text => { const m = new RegExp('^' + LOCK_TAG.replace('.', '\\.') + '(\\d{6,7})\\.([A-Za-z0-9+/=]{16,64})\\.').exec(String(text || '')); return m ? { iter: +m[1], salt: m[2] } : null; };

async function saveProof(env, id, lock, pairs) {
  const pair = lock && pairs.find(p => p.salt === lock.salt);
  if (!pair) return false;
  await env.DB.prepare('INSERT OR REPLACE INTO drift_auth (id, salt, iter, hash) VALUES (?1, ?2, ?3, ?4)').bind(id, lock.salt, lock.iter, await sha(pair.proof)).run();
  return true;
}

async function cloudLock(env, id) {
  const r = await env.DB.prepare('SELECT substr(c.data, 1, 100) AS head FROM drift_sync s JOIN drift_chunks c ON c.id = s.id AND c.rev = s.rev AND c.idx = 0 WHERE s.id = ?1').bind(id).first();
  return lockOf(r && r.head);
}

// After the cloud copy is deleted, nothing that belonged to it may stay behind.
async function forget(env, id) {
  for (const table of ['drift_auth', 'drift_push_subs', 'drift_alerts', 'drift_alert_rules']) {
    for (const row of [id, id + '.w']) {
      try { await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?1`).bind(row).run(); } catch (e) {}   // a table not made yet
    }
  }
}

/** Runs the route if this request may use the sync key, otherwise answers 403 with what the page needs to ask. */
async function gate(req, env, url, next) {
  const path = url.pathname;
  const key = bearerKey(req);
  if (req.method === 'OPTIONS' || OPEN.test(path) || !key || !dbOf(env)) return next();
  const only = ownerOnly(env);   // a value that matches nothing refuses everyone, so a typo shows at once
  if (only && !only.split(/[\s,"']+/).includes(await syncIdOf(key))) return jsonReply({ error: 'This planner server does not accept that sync key.' }, 403);
  let id, pairs, put = null;
  try {
    await ensureSchema(env);
    await env.DB.prepare(AUTH_TABLE).run();
    id = await syncIdOf(key);
    pairs = proofPairs(req);
    const row = await env.DB.prepare('SELECT salt, iter, hash FROM drift_auth WHERE id = ?1').bind(id).first();
    if (row) {
      let ok = false;
      for (const p of pairs) if (p.salt === row.salt && await sha(p.proof) === row.hash) { ok = true; break; }
      if (!ok) return jsonReply({ error: 'Enter your passphrase to sync.', needPass: true, salt: row.salt, iter: row.iter }, 403);
    } else if (pairs.length) {
      await saveProof(env, id, await cloudLock(env, id), pairs);
    }
    // Read before the route consumes the body: a new passphrase arrives with the copy it locks.
    if (path === '/drift/sync' && req.method === 'PUT' && pairs.length) {
      const body = await req.clone().json().catch(() => null);
      put = lockOf(body && body.payload);
    }
  } catch (e) {
    return jsonReply({ error: 'Sync storage is unavailable right now.' }, 503);   // never let a fault open the door
  }
  const res = await next();
  if (res.ok && put) await saveProof(env, id, put, pairs).catch(() => false);
  if (res.ok && path === '/drift/sync/delete' && req.method === 'POST') await forget(env, id);
  return res;
}

export { gate };
