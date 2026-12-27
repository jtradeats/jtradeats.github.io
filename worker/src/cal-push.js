// J. planner Web Push sender (RFC 8030 + RFC 8291 aes128gcm payload encryption + RFC 8292 VAPID).
// Only used by the cal Worker. Uses WebCrypto, so it runs in Workers and in Node 20+.
//
// Secrets (Worker settings, never in cal.html):
//   VAPID_PUBLIC_KEY   base64url, 65-byte uncompressed P-256 point
//   VAPID_PRIVATE_KEY  base64url, 32-byte private scalar
//   VAPID_SUBJECT      mailto:you@example.com  (or an https URL)
// Make a pair with: node cal-vapid-keys.mjs

const enc = new TextEncoder();

export function b64uEncode(bytes) {
  let s = '';
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64uDecode(str) {
  const b = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b + '='.repeat((4 - b.length % 4) % 4));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
const concat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };

async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

/** Encrypt a payload for one subscription (RFC 8291, single record). Returns the request body bytes. */
export async function encryptPayload(payload, p256dhB64u, authB64u, opts = {}) {
  const uaPublic = b64uDecode(p256dhB64u), authSecret = b64uDecode(authB64u);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('bad p256dh key');
  if (authSecret.length !== 16) throw new Error('bad auth secret');
  const eph = opts.ephemeral || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const plain = concat(typeof payload === 'string' ? enc.encode(payload) : payload, new Uint8Array([2]));
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([65]), asPublic, cipher);
}

/** VAPID JWT (ES256) for the push service origin. */
export async function vapidJwt(audience, subject, publicKeyB64u, privateKeyB64u, nowSec = Math.floor(Date.now() / 1000)) {
  const pub = b64uDecode(publicKeyB64u);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('bad VAPID public key');
  const jwk = { kty: 'EC', crv: 'P-256', d: privateKeyB64u, x: b64uEncode(pub.slice(1, 33)), y: b64uEncode(pub.slice(33, 65)), ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64uEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64uEncode(enc.encode(JSON.stringify({ aud: audience, exp: nowSec + 12 * 3600, sub: subject })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64uEncode(sig)}`;
}

export function pushConfigured(env) {
  return !!(env && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
}

/** Only real push-service hosts over https: a stored endpoint can never point the Worker at a private address. */
export function safePushEndpoint(endpoint) {
  let u;
  try { u = new URL(String(endpoint)); } catch (e) { return false; }
  if (u.protocol !== 'https:' || u.port) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h === 'localhost') return false;
  return /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|push\.microsoft\.com)$/.test(h);
}

/** Send one push. Returns { ok, status, gone } where gone means the subscription should be deleted. */
export async function sendPush(env, sub, message, opts = {}) {
  if (!pushConfigured(env)) return { ok: false, status: 0, gone: false, error: 'not configured' };
  if (!safePushEndpoint(sub.endpoint)) return { ok: false, status: 0, gone: true, error: 'bad endpoint' };
  const body = await encryptPayload(JSON.stringify(message), sub.p256dh, sub.auth);
  const jwt = await vapidJwt(new URL(sub.endpoint).origin, env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  const f = opts.fetch || fetch;
  const res = await f(sub.endpoint, {
    method: 'POST',
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttl || 6 * 3600),   // a phone that is offline for a while still gets it
      Urgency: 'high',
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`
    },
    body
  });
  return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
}
