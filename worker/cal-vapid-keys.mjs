// Makes a VAPID key pair for the J. planner alerts. Run once, from the worker folder:
//   node cal-vapid-keys.mjs
// Put the three values in the Cloudflare dashboard (Worker cal > Settings > Variables and Secrets):
//   VAPID_PUBLIC_KEY (text), VAPID_PRIVATE_KEY (secret), VAPID_SUBJECT (text, e.g. mailto:you@example.com).
import { webcrypto as crypto } from 'node:crypto';
const b64u = u8 => Buffer.from(u8).toString('base64url');
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
console.log('VAPID_PUBLIC_KEY=' + b64u(pub));
console.log('VAPID_PRIVATE_KEY=' + jwk.d);
console.log('VAPID_SUBJECT=mailto:you@example.com');
