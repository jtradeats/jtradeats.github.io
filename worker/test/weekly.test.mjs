// Week-open card and futures rolls (plan P8.48, 30 Nov 2026). Run: node --test weekly.test.mjs
// Covers weekly.js (what a roll does to the Yahoo-side tile) and tv.js tvWeekly (what the TradingView push does to a rolled tile).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWeekly, lastReopen } from '../src/weekly.js';
import { tvWeekly } from '../src/tv.js';

const SYMBOLS = JSON.parse(readFileSync(new URL('../config/symbols.json', import.meta.url), 'utf8'));
const GC = SYMBOLS.items.filter(i => i.label === 'GC');
const NOW0 = Date.UTC(2026, 10, 30, 2, 34, 0);          // Mon 30 Nov 2026 02:34 UTC, the moment of the screenshot
const realNow = Date.now, realFetch = globalThis.fetch;
const kv = () => { const m = new Map(); return { get: async (k, t) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); } }; };

// a fake Yahoo: 15-minute bars from the reopen, a current quote that carries the contract name
function fakeYahoo(state) {
  globalThis.fetch = async url => {
    const u = new URL(url), now = Date.now(), ro = lastReopen(now, 'America/New_York', '18:00', 0);
    const ts = [], O = [], H = [], L = [], C = [];
    for (let t = ro; t < now - 900000; t += 900000) { const i = ts.length; ts.push(t / 1000); O.push(3690 + i); H.push(3692 + i); L.push(3688 + i); C.push(3691 + i); }
    const meta = { shortName: state.name, regularMarketPrice: state.price, regularMarketTime: Math.floor((now - 60000) / 1000) };
    const result = u.searchParams.get('interval') === '15m' ? { meta, timestamp: ts, indicators: { quote: [{ open: O, high: H, low: L, close: C }] } } : { meta };
    return { ok: true, text: async () => JSON.stringify({ chart: { result: [result] } }) };
  };
}
const setNow = ms => { Date.now = () => ms; };
test.afterEach(() => { Date.now = realNow; globalThis.fetch = realFetch; });

async function read(route, env, fresh = true) { return JSON.parse(await route.get(env, null, { fresh })).items[0]; }

test('first read after the roll (both names are the new one): voided, and no false "was"', async () => {
  const now = NOW0 + 7 * 0 * 864e5; setNow(now);
  const ro = lastReopen(now, 'America/New_York', '18:00', 0);
  fakeYahoo({ name: 'Gold Feb 27', price: 3693.3 });
  const it = await read(makeWeekly({ items: GC, marketRoll: () => ro + 3 * 3600e3 }), { MARKET_KV: kv() });
  assert.equal(it.rolled, true);
  assert.equal(it.open, null); assert.equal(it.c, null); assert.equal(it.pc, null);
  assert.equal(it.was, undefined, 'was must not repeat the current contract');
  assert.equal(it.rollAt, ro + 3 * 3600e3);
});

test('name changes between two reads in the same week: voided, was = the first name', async () => {
  const now = NOW0 + 7 * 864e5; setNow(now);
  const state = { name: 'Gold Dec 26', price: 3690 }; fakeYahoo(state);
  const route = makeWeekly({ items: GC, marketRoll: () => null }), env = { MARKET_KV: kv() };
  const a = await read(route, env);
  assert.equal(a.rolled, undefined); assert.ok(a.open > 0 && a.c != null);
  setNow(now + 10 * 60000); state.name = 'Gold Feb 27';
  const b = await read(route, env);
  assert.equal(b.rolled, true); assert.equal(b.was, 'Gold Dec 26'); assert.equal(b.open, null);
});

test('a roll before the Sunday reopen does not void this week', async () => {
  const now = NOW0 + 14 * 864e5; setNow(now);
  const ro = lastReopen(now, 'America/New_York', '18:00', 0);
  fakeYahoo({ name: 'Gold Feb 27', price: 3693.3 });
  const it = await read(makeWeekly({ items: GC, marketRoll: () => ro - 3600e3 }), { MARKET_KV: kv() });
  assert.equal(it.rolled, undefined); assert.ok(it.open > 0);
});

test('a roll seen more than 24 h earlier still voids the week (index.js now keeps rollSeen for 8 days)', async () => {
  const now = NOW0 + 21 * 864e5 + 60 * 3600e3; setNow(now);      // Wed evening of a later week
  const ro = lastReopen(now, 'America/New_York', '18:00', 0);
  fakeYahoo({ name: 'Gold Feb 27', price: 3693.3 });
  const it = await read(makeWeekly({ items: GC, marketRoll: () => ro + 3600e3 }), { MARKET_KV: kv() });
  assert.equal(it.rolled, true);
});

// ---- the TradingView overlay, on the real /weekly answer of 30 Nov ----
const BODY = '{"updated":"2026-11-30T02:33:49Z","reopen":1795993200000,"items":[{"label":"NQ","name":"Nasdaq 100","kind":"fut","src":"tv","f":1796005983781,"open":26824.75,"ot":1795993200000,"ro":1795993200000,"n":15,"p":26957.25,"t":1796005980754,"c":132.5,"pc":0.494,"contract":"Nasdaq 100 Dec 26","live":true,"lag_ms":754},{"label":"GC","name":"Gold","kind":"fut","src":"yahoo:GC=F","f":1796006029622,"open":null,"ot":1795993200000,"ro":1795993200000,"n":15,"p":3693.3,"t":1796005422000,"c":null,"pc":null,"contract":"Gold Feb 27","rolled":true,"was":"Gold Feb 27"},{"label":"CL","name":"WTI crude","kind":"fut","src":"tv","f":1796005983781,"open":83.45,"ot":1795993200000,"ro":1795993200000,"n":15,"p":83.31,"t":1796005980754,"c":-0.14,"pc":-0.168,"contract":"Crude Oil Jan 27","live":true,"lag_ms":754}],"errors":[],"notes":[],"via":"worker"}';
const MAP = { NQ: 'NQ1!', GC: 'GC1!', CL: 'CL1!' };
const NOW = 1796006040000, RO = 1795993200000;
const push = (extra = {}) => ({ f: NOW - 20000, ts: NOW - 20000, lag: 600, q: { 'NQ1!': [26960, 26800], 'GC1!': [3693.6, 3668.5], 'CL1!': [83.4, 83.45] }, w: { 'NQ1!': [26824.75, RO], 'GC1!': [3671.5, RO], 'CL1!': [83.45, RO] }, ...extra });
const items = b => Object.fromEntries(JSON.parse(b).items.map(i => [i.label, i]));

test('GC: rolled on the Yahoo side, TradingView has the back-adjusted open: live, like-for-like change, marked adj', () => {
  const g = items(tvWeekly(BODY, push(), NOW, MAP)).GC;
  assert.equal(g.rolled, undefined); assert.equal(g.was, undefined);
  assert.equal(g.src, 'tv'); assert.equal(g.live, true);
  assert.equal(g.p, 3693.6); assert.equal(g.open, 3671.5);
  assert.equal(g.c, 22.1); assert.equal(g.pc, 0.602);
  assert.equal(g.adj, true);
});

test('GC with the roll time from weekly.js: adj carries it', () => {
  const body = JSON.stringify({ items: [{ ...JSON.parse(BODY).items[1], rollAt: RO + 3 * 3600e3 }] });
  assert.equal(JSON.parse(tvWeekly(body, push(), NOW, MAP)).items[0].adj, RO + 3 * 3600e3);
});

test('GC rolled, push has the price but no week open for it: live price, change stays n/a, still rolled', () => {
  const p = push(); delete p.w['GC1!'];
  const g = items(tvWeekly(BODY, p, NOW, MAP)).GC;
  assert.equal(g.rolled, true); assert.equal(g.open, null); assert.equal(g.c, null);
  assert.equal(g.p, 3693.6); assert.equal(g.src, 'tv'); assert.equal(g.live, true);
});

test('push without any week opens at all: a rolled tile still goes live, the others stay as built', () => {
  const p = push(); delete p.w;
  const r = items(tvWeekly(BODY, p, NOW, MAP));
  assert.equal(r.GC.live, true); assert.equal(r.GC.rolled, true);
  assert.equal(r.NQ.p, 26957.25); assert.equal(r.CL.p, 83.31);   // untouched
});

test('the other futures behave as before (price and open from the push, no adj flag)', () => {
  const r = items(tvWeekly(BODY, push(), NOW, MAP));
  assert.equal(r.NQ.p, 26960); assert.equal(r.NQ.open, 26824.75); assert.equal(r.NQ.c, 135.25); assert.equal(r.NQ.adj, undefined);
  assert.equal(r.CL.p, 83.4); assert.equal(r.CL.c, -0.05);
});

test('a stale push from this trading week is held: prices apply as not live', () => {
  const f = NOW - 200000;
  const r = items(tvWeekly(BODY, push({ f, ts: f }), NOW, MAP));
  assert.equal(r.NQ.p, 26960); assert.equal(r.NQ.open, 26824.75); assert.equal(r.NQ.src, 'tv');
  assert.equal(r.NQ.live, false); assert.equal(r.NQ.f, f); assert.equal(r.NQ.t, f);
  assert.equal(r.CL.p, 83.4); assert.equal(r.CL.live, false);
});

test('a delayed push, a stale push from before the Sunday reopen, or no push changes nothing', () => {
  assert.equal(tvWeekly(BODY, push({ lag: 130000 }), NOW, MAP), BODY);
  assert.equal(tvWeekly(BODY, push({ f: RO - 1, ts: RO - 1 }), NOW, MAP), BODY);
  assert.equal(tvWeekly(BODY, null, NOW, MAP), BODY);
});

test('an item the push does not cover is left alone, rolled or not', () => {
  const p = push(); delete p.q['GC1!'];
  assert.equal(items(tvWeekly(BODY, p, NOW, MAP)).GC.src, 'yahoo:GC=F');
});
