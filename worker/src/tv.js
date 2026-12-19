// TradingView push layer: live CME futures prices for the tape.
// One Pine alert (tv_push.pine) posts all prices as JSON to POST /ingest about once a minute.
// The latest push is kept as ONE row in D1 (about 1,440 row writes a day), and /market lays it over the Yahoo values.
// Yahoo stays the fallback and still supplies the contract name, so ROLLED detection is unchanged.
// v2: the same push can carry each future's week open (w), so the /weekly card can run on one source for both numbers.
// v3 (plan P8.28): the push also carries the non-futures tape items TradingView streams in real time (yields, DXY, MOVE, USDJPY, bond and sector ETFs).
// A future trades round the clock and the alert's own lag tells whether its feed is delayed; the others go quiet when their market shuts, so each of
// those travels with its own last bar time (third value) and is used only while that bar is recent. A late one is listed in `late`, never shown as live.
// v4 (4 Dec): a second alert (tv_push2.pine, "id": 2 in its message) carries what no longer fits the first script's 40 calls: QQQ, SPY, DIA and GLD for the gamma card's
// spot, and VXN. Each script keeps its own D1 row (id 1 and id 2) and its own freshness, so one going quiet never voids the other. VXN is delayed on TradingView:
// symbols.json "tvDelay" (minutes) lets such an item through while its bar is within that age, as a DELAYED price (never live), used only when it is newer than Yahoo's.

import { etParts, etToMs } from './schedule.js';   // New York time for the ETF session check (18 Dec)

export const TV_SCHEMA = 'CREATE TABLE IF NOT EXISTS tv_latest (id INTEGER PRIMARY KEY, body TEXT NOT NULL, f INTEGER NOT NULL)';
export const TV_STALE_MS = 150000;     // no push for 2.5 min (the alert fires every 60 s, so two missed): fall back to Yahoo
export const TV_MAX_LAG_MS = 120000;   // alert fired more than 2 min after its bar closed: the feed is delayed, never call it live
const TV_MAX_BODY = 4096;
const TV_MAX_TS_SKEW = 10 * 60000;     // the alert's own clock may differ from ours by this much at most
const TV_MAX_MOVE = 0.30;              // one symbol more than 30% from its prior close is dropped as garbage (that symbol only)
const TV_BAR_MAX = { etf: 15 * 60000, other: 3 * 60000 };   // newest bar a non-future may rest on in regular hours: an ETF can go minutes between trades, the rest tick every few seconds
// (18 Dec) Outside regular hours an ETF's bar may be any trade since its current extended session began (premarket 04:00 ET, after-hours 16:00 ET, overnight 20:00 ET).
// Overnight and after-hours trades are thin, so a fixed few-minute limit kept DIA and most sector ETFs out of the live layer all night. The ETF market is shut
// from Friday 20:00 to Sunday 20:00 ET (the same rule as the page's cashEtfClosed): nothing is accepted then.
export function etfBarOk(ts, bt) {
  const p = etParts(ts), m = p.h * 60 + p.mi, d = p.dow;
  if (d >= 1 && d <= 5 && m >= 570 && m < 960) return ts - bt <= TV_BAR_MAX.etf;   // regular session: 15 minutes
  if (d === 6 || (d === 0 && m < 1200) || (d === 5 && m >= 1200)) return false;     // weekend: shut
  const day = Date.UTC(p.y, p.mo - 1, p.d);
  let sd = day, sh;
  if (m >= 1200) sh = 20;            // 20:00-24:00: overnight session
  else if (m < 240) { sd = day - 864e5; sh = 20; }   // 00:00-04:00: overnight from the day before at 20:00 (Monday from Sunday 20:00)
  else if (m < 570) sh = 4;          // 04:00-09:30: premarket
  else sh = 16;                      // 16:00-20:00: after-hours
  const st = etToMs(new Date(sd).toISOString().slice(0, 10) + 'T' + String(sh).padStart(2, '0') + ':00');
  return st != null && bt >= st;
}
const TV_MAX_YIELD = 25;               // a yield above 25 % is the x10 quirk (^TNX style) or garbage: refused, not rescaled
const TV_WEEK_MAX_AGE = 8 * 86400000;  // a week open older than 8 days is not this week's
const TV_READ_MEMO = 10000;            // /market builds at most every 30 s, so a 10 s memo of the D1 row is plenty

function same(a, b) {                  // constant-time string compare
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;

// POST /ingest. Returns { status, out }; never throws.
// labels: a Set of tape-future labels (v1/v2 callers), or a Map of label -> kind ('fut', 'idx', 'fx', 'yield', 'etf'). Any kind but 'fut' must carry a bar time.
// ranges (plan P8.16, V1): optional { label: [min, max] } from symbols.json; a price or week open outside its range is refused, that symbol only.
// delays (4 Dec): optional { label: ms } from symbols.json "tvDelay": how old a delayed symbol's bar may be and still be stored (as delayed, never live).
export async function tvIngest(req, env, labels, now = Date.now(), ranges = null, delays = null) {
  try {
    if (!env || !env.TV_SECRET) return { status: 503, out: { error: 'TV_SECRET is not set on the Worker' } };
    if (!env.DB) return { status: 503, out: { error: 'D1 binding DB is missing' } };
    const text = await req.text();
    if (text.length > TV_MAX_BODY) return { status: 413, out: { error: 'body too large' } };
    let j;
    try { j = JSON.parse(text); } catch (e) { return { status: 400, out: { error: 'body is not JSON' } }; }
    if (!j || typeof j !== 'object' || !same(j.s ?? '', env.TV_SECRET)) {
      console.log('ingest: rejected, bad or missing secret');
      return { status: 401, out: { error: 'unauthorised' } };
    }
    if (j.v !== 1) return { status: 400, out: { error: 'unknown payload version' } };
    const slot = j.id == null || j.id === 1 ? 1 : j.id === 2 ? 2 : 0;   // which alert sent it: tv_push.pine (1, no id) or tv_push2.pine (2)
    if (!slot) return { status: 400, out: { error: 'id must be 1 or 2' } };
    const ts = num(j.ts), lag = num(j.lag);
    if (ts === null || lag === null) return { status: 400, out: { error: 'ts and lag must be numbers' } };
    if (Math.abs(now - ts) > TV_MAX_TS_SKEW) return { status: 400, out: { error: `ts is ${Math.round((now - ts) / 1000)} s away from the Worker clock` } };
    if (!j.q || typeof j.q !== 'object') return { status: 400, out: { error: 'q (the prices) is missing' } };

    const q = {}, rej = [], late = [];
    const kindOf = label => (typeof labels.get === 'function' ? labels.get(label) : 'fut') || 'fut';
    for (const [label, arr] of Object.entries(j.q)) {
      if (!labels.has(label)) { rej.push(`${label}: not a pushable tape item`); continue; }
      const p = Array.isArray(arr) ? num(arr[0]) : null;
      const pv = Array.isArray(arr) && arr[1] != null ? num(arr[1]) : null;
      if (p === null || p <= 0) { rej.push(`${label}: bad price`); continue; }
      if (arr[1] != null && (pv === null || pv <= 0)) { rej.push(`${label}: bad prior close`); continue; }
      if (pv && Math.abs(p / pv - 1) > TV_MAX_MOVE) { rej.push(`${label}: ${p} is over ${TV_MAX_MOVE * 100}% from ${pv}`); continue; }
      const rg = ranges && ranges[label];
      if (rg && (p < rg[0] || p > rg[1])) { rej.push(`${label}: ${p} is outside the sane range ${rg[0]} to ${rg[1]}`); continue; }
      const kind = kindOf(label);
      if (kind !== 'fut') {   // not a round-the-clock future: it must prove its own bar is recent
        const bt = num(arr[2]);
        if (bt === null) { rej.push(`${label}: needs its bar time (ms) as the third value`); continue; }
        if (bt > ts + 60000) { rej.push(`${label}: bar time is in the future`); continue; }
        if (kind === 'yield' && p > TV_MAX_YIELD) { rej.push(`${label}: ${p} is too big for a yield (send it in percent)`); continue; }
        if (kind === 'etf' ? !etfBarOk(ts, bt) : ts - bt > TV_BAR_MAX.other) {
          const dl = delays && delays[label];
          if (dl && ts - bt <= dl) { q[label] = [p, pv, bt, 1]; continue; }   // a delayed feed (VXN): kept with its bar time, marked delayed (fourth value)
          late.push(label); continue;
        }
      }
      q[label] = [p, pv];
    }
    const n = Object.keys(q).length;
    if (!n && !late.length) return { status: 400, out: { error: 'no usable prices', rejected: rej } };

    // Optional week opens: { "NQ1!": [open price, open time in ms] }. A bad entry drops that symbol's week open only.
    const w = {};
    if (j.w && typeof j.w === 'object') {
      for (const [label, arr] of Object.entries(j.w)) {
        const o = Array.isArray(arr) ? num(arr[0]) : null, ot = Array.isArray(arr) ? num(arr[1]) : null;
        if (!labels.has(label)) { rej.push(`w ${label}: not a tape future`); continue; }
        if (o === null || o <= 0 || ot === null) { rej.push(`w ${label}: bad week open`); continue; }
        const wr = ranges && ranges[label];
        if (wr && (o < wr[0] || o > wr[1])) { rej.push(`w ${label}: ${o} is outside the sane range ${wr[0]} to ${wr[1]}`); continue; }
        if (ot > now + 60000 || now - ot > TV_WEEK_MAX_AGE) { rej.push(`w ${label}: week open time is not this week`); continue; }
        if (q[label] && Math.abs(q[label][0] / o - 1) > TV_MAX_MOVE) { rej.push(`w ${label}: ${o} is over ${TV_MAX_MOVE * 100}% from the price`); continue; }
        w[label] = [o, ot];
      }
    }

    const body = JSON.stringify({ id: slot, f: now, ts, lag, q, w, rej, late });
    await env.DB.prepare('INSERT INTO tv_latest (id, body, f) VALUES (?3, ?1, ?2) ON CONFLICT(id) DO UPDATE SET body = excluded.body, f = excluded.f')
      .bind(body, now, slot).run();
    state.at = 0;   // this isolate reads the new row on its next loadTv
    console.log(`ingest ok (alert ${slot}): n=${n} late=${late.length} weekopens=${Object.keys(w).length} lag=${lag} ms rejected=${rej.length}${rej.length ? ' ' + rej.join('; ') : ''}`);
    return { status: 200, out: { ok: true, id: slot, n, late, week_opens: Object.keys(w).length, lag_ms: lag, rejected: rej } };
  } catch (e) {
    console.log('ingest error: ' + String(e && e.message));
    return { status: 500, out: { error: 'ingest failed: ' + String(e && e.message).slice(0, 160) } };
  }
}

// The latest push, or null. A D1 failure never breaks /market: it returns null and notes the error for /health.
// The first alert's row is the object itself (q, w, f, ts, lag), as before; the second alert's row, when there is one, hangs under `x`. Without a first row the
// object is an empty shell (f 0, so it never counts as fresh) that still carries `x`.
const state = { at: 0, v: null, err: null };
export async function loadTv(env, now = Date.now()) {
  if (!env || !env.DB) { state.err = 'no D1 binding'; return null; }
  if (now - state.at < TV_READ_MEMO) return state.v;
  try {
    const rs = ((await env.DB.prepare('SELECT id, body FROM tv_latest WHERE id IN (1, 2)').all()).results || []);
    const one = rs.find(r => r.id === 1), two = rs.find(r => r.id === 2);
    const a = one ? JSON.parse(one.body) : null, b = two ? JSON.parse(two.body) : null;
    state.v = a || b ? { ...(a || { q: {}, w: {}, f: 0, ts: 0, lag: Infinity, rej: [], late: [], missing: true }), ...(b ? { x: b } : {}) } : null;
    state.err = null;
  } catch (e) { state.v = null; state.err = String(e && e.message).slice(0, 120); }
  state.at = now;
  return state.v;
}
// which push holds this label (the first alert wins), or null
export function tvSrc(tv, label) {
  if (tv && tv.q && tv.q[label]) return tv;
  if (tv && tv.x && tv.x.q && tv.x.q[label]) return tv.x;
  return null;
}
const pushFresh = (s, now) => !!s && now - s.f <= TV_STALE_MS && s.lag <= TV_MAX_LAG_MS;
// a live price for one label: { p, pv, t } while its push is fresh, not delayed and (for a non-future) resting on a recent bar; else null. Used by /gexpx (src/gex.js).
export function tvLive(tv, label, now = Date.now()) {
  const s = tvSrc(tv, label);
  if (!pushFresh(s, now)) return null;
  const q = s.q[label];
  if (q[3]) return null;   // delayed
  return { p: q[0], pv: q[1], t: q[2] || s.ts };
}

// Lays a pushed price over one tape item. Keeps everything else on the item (contract name, rolledAt, kind, label).
// `quote` is index.js's own helper, so rounding and the change maths stay in one place.
export function tvOverlay(it, tv, now, quote) {
  const s = tvSrc(tv, it.label);
  if (!pushFresh(s, now)) return it;
  const q = s.q[it.label];
  if (q[3]) {   // delayed (VXN): shown only when its bar is newer than what the item already has, and never called live
    if (it.p != null && !it.stale && it.t && it.t >= q[2]) return it;
    const { c, pc, stale, cls, unv, why, live, lag_ms, ...rest } = it;
    return { ...rest, ...quote(q[0], q[1], q[2]), src: 'tradingview:delayed', f: s.f, live: false, delayed: true };
  }
  const tv0 = s;   // the push that carries this label (first or second alert)
  const { c, pc, stale, cls, unv, why, ...base } = it;   // unv and why (P8.16) described the delayed reading that this price replaces; the old change was measured against another source's prior close and cls 'prior' marked an end-of-day value: drop both, recompute from TradingView's
  const o = { ...base, ...quote(q[0], q[1], tv0.ts), src: 'tv', f: tv0.f, live: true, lag_ms: tv0.lag };
  if (it.kind === 'yield') delete o.pc;   // a percent change of a yield means nothing: the page shows the point change (same rule as the Yahoo path)
  return o;
}

// (19 Dec) The start of the current trading week: the latest Sunday 18:00 ET (CME reopen) at or before ts, in ms, or null. No holiday calendar needed.
function weekStart(ts) {
  const p = etParts(ts);
  let day = Date.UTC(p.y, p.mo - 1, p.d) - p.dow * 864e5;
  if (p.dow === 0 && p.h < 18) day -= 7 * 864e5;
  return etToMs(new Date(day).toISOString().slice(0, 10) + 'T18:00');
}
// A push older than TV_STALE_MS is normal when the futures are shut (the alert fires on new bars, so it stops at the close: weekends, holidays, early closes)
// and abnormal when the alert has failed. Either way its week open is still this week's, and it is the only back-adjusted one: weekly.js voids the open of a
// rolled future, so falling back to it shows "n/a, contract changed" until the next push. So tvWeekly keeps using a stale push for as long as it is from the
// current trading week. The tile is marked live:false and carries the push's own time, so the page tags its age, dims it, and the card header says
// "last quotes" (market shut) or "TradingView feed stopped" (market open).

// Lays the pushed price and the pushed week open over the /weekly card. `body` is the route's JSON string; `map` is weekly label -> tape label
// (from symbols.json "roll"). The push is used only when it is fresh and not delayed. Per item:
//  - price and week open both pushed: both replace weekly.js's. The pushed week open is back-adjusted for contract changes (ticker.modify in
//    tv_push.pine, plan P8.21), so the open and the price are the same contract even after a mid-week roll. That is why a roll that the Yahoo
//    side flagged (`rolled`) no longer blocks the overlay (30 Nov: GC stayed on Yahoo, delayed, "n/a, contract changed", all week after its roll);
//    the tile is marked `adj` (the roll time in ms, or true) so the page can say the open was adjusted. weekly.js's own open, from Yahoo's
//    unadjusted bars, stays void for a rolled future: it is only ever used when this push is missing.
//  - price pushed, week open not, and the Yahoo side flagged a roll: the tile takes the live price and keeps "n/a" for the change (it used to
//    keep a delayed Yahoo price as well).
//  - anything else is left exactly as weekly.js produced it.
export function tvWeekly(body, tv, now, map) {
  if (!tv || !tv.q || tv.lag > TV_MAX_LAG_MS) return body;
  const live = now - tv.f <= TV_STALE_MS;   // false: the last push of this trading week, held (see sameWeek)
  if (!live) { const ws = weekStart(now); if (ws == null || tv.f < ws) return body; }   // a push from before the latest Sunday reopen is last week's: weekly.js starts the new week
  let j;
  try { j = JSON.parse(body); } catch (e) { return body; }
  if (!j || !Array.isArray(j.items)) return body;
  let hit = 0;
  j.items = j.items.map(it => {
    const tl = map[it.label], q = tl && tv.q[tl], w = tl && tv.w && tv.w[tl];
    if (!q) return it;
    if (!w) {
      if (!it.rolled) return it;   // not rolled: weekly.js's open and the Yahoo price belong together, leave the tile alone
      const { late, flag, stale, unv, why, ...base } = it;
      hit++;
      return { ...base, p: +q[0].toFixed(4), t: tv.ts, f: tv.f, src: 'tv', live, lag_ms: tv.lag };
    }
    const { late, flag, was, rolled, rollAt, stale, unv, why, ...base } = it;
    const c = +(q[0] - w[0]).toFixed(4), pc = +((q[0] - w[0]) / w[0] * 100).toFixed(3);
    hit++;
    const out = { ...base, p: +q[0].toFixed(4), open: w[0], ot: w[1], c, pc, t: tv.ts, f: tv.f, src: 'tv', live, lag_ms: tv.lag };
    if (rolled) out.adj = rollAt || true;
    return out;
  });
  return hit ? JSON.stringify(j) : body;
}

// Lays the pushed prices over the /market body at response time, so the tape never waits for the memoised build (up to 30 s old, plus one poll behind).
// Same freshness rules as tvOverlay; an item is touched only when the push is fresh, not delayed, and covers its label. Anything else is returned exactly as built.
export function tvMarket(body, tv, now, quote) {
  if (!tv) return body;   // freshness is checked per item now (each alert has its own row), in tvOverlay
  let j;
  try { j = JSON.parse(body); } catch (e) { return body; }
  if (!j || !Array.isArray(j.items)) return body;
  let hit = 0;
  j.items = j.items.map(it => { const o = tvOverlay(it, tv, now, quote); if (o !== it) hit++; return o; });
  return hit ? JSON.stringify(j) : body;
}

export function tvHealth(tv, env, now = Date.now()) {
  return {
    secret: !!(env && env.TV_SECRET), d1: !!(env && env.DB), overlay: !(env && env.TV_OVERLAY === 'off'),
    push_age_s: tv && !tv.missing ? Math.round((now - tv.f) / 1000) : null,   // missing: only the second alert has pushed so far
    lag_ms: tv && !tv.missing ? tv.lag : null,
    live: tv ? (now - tv.f <= TV_STALE_MS && tv.lag <= TV_MAX_LAG_MS) : false,
    symbols: tv ? Object.keys(tv.q) : [],
    week_opens: tv && tv.w ? Object.keys(tv.w) : [],
    rejected: tv ? tv.rej : [],
    late: tv && tv.late ? tv.late : [],   // pushed, but resting on an old bar (market shut or feed delayed): shown from the normal feed instead
    second: tv && tv.x ? {   // tv_push2.pine (4 Dec): QQQ, SPY, DIA, GLD and VXN
      push_age_s: Math.round((now - tv.x.f) / 1000), lag_ms: tv.x.lag, live: pushFresh(tv.x, now),
      symbols: Object.keys(tv.x.q || {}), delayed: Object.keys(tv.x.q || {}).filter(k => tv.x.q[k][3]), rejected: tv.x.rej || [], late: tv.x.late || [],
    } : null,
    error: state.err,
  };
}
