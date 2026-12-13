// P8.34 stage 1: the alerts, decided on the Worker instead of in each open page.
// Until now every alert was made by the page (notify, wireAlert, relCheck, remCheck in news.html): it fired only while the page was awake,
// only for the newest post of a burst, and only on the device that happened to be open. This module holds the same rules as pure functions,
// so one place decides what is an alert; the phone (stage 3, Web Push) and the page (stage 4) both read the same list from GET /alerts.
// The wording, the grouping and the thresholds are copied from the page on purpose, and test/alerts.parity.test.mjs runs the page's own
// functions beside these ones, so a change on one side that is not made on the other fails a test.
//
// Every alert: { id, kind, t, src, tag, h, s, nt, nb, n? }
//   id    stable across calls (a client shows each id once)        kind  wire | fj | remind | release | fix
//   (kind wire = Walter Bloomberg, retired 24 Nov when the Finviz news card replaced it: no alert of that kind is produced any more; the Finviz card never alerts)
//   t     when it happened (post time, reminder time, first sighting of the actual)
//   src, tag, h, s   what the page's toast shows (source line, tag line, headline, text)
//   nt, nb           what the page passes to notify() (title, body), which is what a phone notification should show
// Deliberate differences from the page, each one needed because this side keeps no memory between calls:
//   - a post without a time is skipped (nothing to place it in time with);
//   - a release report (jobs, CPI) is one alert for the whole report, not a second alert for rows whose actual arrives a few seconds later;
//   - the page alerts "since I loaded"; here each kind has a freshness limit (TTL) and the client keeps the ids it has shown.

import { etParts } from './schedule.js';   // New York time by arithmetic (the cash session of the index warnings)

export const GROUP_MS = 120000, GROUP_SIM = 0.6, WH_CUT = 160;   // same values as the page
export const REM = [15, 5, 0];                                   // minutes before a high-impact release: the defaults, and what the page's own toasts use
export const REM_MENU = [60, 30, 15, 10, 5, 2, 0];               // every reminder time the phone can choose from (pushctl.js REMIND_MINS is this list); only REM is on until the user ticks more
export const TTL = {
  wire: 15 * 60e3,     // a post older than this is not an alert any more
  rem: 5 * 60e3,       // the page fires within 150 s of the moment; here the poller may be a minute or two late
  rel: 45 * 60e3,      // the page: the actual must appear within 45 min of the print
  fix: 6 * 36e5,       // the page: a corrected figure within 6 h of the release
};

// ---- helpers copied from the page (news.html) ----
const numOf = v => { if (v == null) return NaN; const m = String(v).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
const wtok = s => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9.%$ ]+/g, ' ').split(/\s+/).filter(x => x.length > 2));
const wsim = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; };
export function wireGroup(nw, recent, now) {   // nw newest first -> [{p: newest post of the story, n, t, tk, ps: every post, oldest first}] newest first
  const out = [];
  for (const p of nw.slice().reverse()) {
    const t = p.t || now, tk = wtok(p.text);
    const done = recent.find(r => Math.abs(t - r.t) <= GROUP_MS && wsim(tk, r.tk) >= GROUP_SIM);
    if (done) { done.t = Math.max(done.t, t); continue; }
    const g = out.find(g => Math.abs(t - g.t) <= GROUP_MS && wsim(tk, g.tk) >= GROUP_SIM);
    if (g) { g.p = p; g.n++; g.t = t; g.ps.push(p); } else out.push({ p, n: 1, t, tk, ps: [p] });
  }
  return out.reverse();
}
export const wireSplit = p => {
  const full = (p.text || '').trim();
  if (!full) return { head: p.media ? '[media post]' : '[empty post]', rest: '', cut: false };
  const nl = full.indexOf('\n'), first = (nl < 0 ? full : full.slice(0, nl)).trim();
  if (first.length > WH_CUT) return { head: first.slice(0, WH_CUT).replace(/\s+$/, '') + '…', rest: full, cut: true };
  return { head: first, rest: nl < 0 ? '' : full.slice(nl + 1).trim(), cut: false };
};
export function scenIdx(e) {   // 0 above forecast, 1 in line, 2 below; rows with no forecast compare with the previous figure; -1 until an actual exists
  if (e.ac == null) return -1;
  const a = numOf(e.ac); let f = numOf(e.fc); if (isNaN(f)) f = numOf(e.pv);
  if (isNaN(a) || isNaN(f)) return -1;
  return a === f ? 1 : a > f ? 0 : 2;
}
export function relHead(e, now) {
  if (e.hol) return { c: '', h: e.title };
  const a = numOf(e.ac), f = numOf(e.fc);
  if (e.ac == null) return e.t > now ? { c: '', h: 'Upcoming: ' + e.title } : { c: '', h: 'Released: ' + e.title + ' (no actual yet)' };
  if (isNaN(a) || isNaN(f)) return { c: '', h: e.title + ': ' + e.ac + (e.pv ? ' (previous ' + e.pv + ')' : '') };
  if (a === f) return { c: '', h: e.title + ' came in line with forecast' };
  const up = a > f, w = up ? 'above' : 'below', dir = e.dir;
  if (e.k === 'claims') return up ? { c: 'b', h: 'Bad news: Jobless claims rose more than expected' } : { c: 'g', h: 'Good news: Jobless claims fell more than expected' };
  if (dir === 'inv') return up ? { c: 'b', h: 'Bad news: ' + e.title + ' came in ' + w + ' forecast' } : { c: 'g', h: 'Good news: ' + e.title + ' came in ' + w + ' forecast' };
  if (dir === 'infl') return { c: '', h: (up ? 'Hot: ' : 'Cool: ') + e.title + ' came in ' + w + ' forecast' };
  if (dir === 'grow') return up ? { c: 'g', h: 'Good news: ' + e.title + ' came in ' + w + ' forecast' } : { c: 'b', h: 'Bad news: ' + e.title + ' came in ' + w + ' forecast' };
  return { c: '', h: e.title + ' came in ' + w + ' forecast' };
}
const SCK = ['up', 'eq', 'down'];
export function takeaway(e, fams) {   // one line: which case happened and what it usually means for stocks
  const fam = (fams || {})[e.fam], i = scenIdx(e);
  if (!fam || i < 0) return '';
  return ((fam.lbl || [])[i] || '') + ': ' + fam[SCK[i]].macro + ' Stocks: ' + fam[SCK[i]].stocks;
}
const ETF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
const p2 = n => String(n).padStart(2, '0');
export const etClock = ms => {
  const p = ETF.formatToParts(new Date(ms)), g = k => p.find(x => x.type === k).value, h = +g('hour'), mi = +g('minute');
  return (h % 12 || 12) + ':' + p2(mi) + ' ' + (h < 12 ? 'AM' : 'PM');
};

// ---- the alert kinds ----
const CUT_REST = 1500;   // the rest of a long post is kept this long (the page keeps all of it)
// what a phone notification shows: the headline on the first line, the rest of the text below it (the banner shows the top lines; long-press opens the rest)
const pbWire = (sp, text) => sp.cut ? String(text || '').trim().slice(0, CUT_REST) : sp.head + (sp.rest ? '\n' + sp.rest.slice(0, CUT_REST) : '');
const tc = x => x.charAt(0) + x.slice(1).toLowerCase();

function wireAlerts(dm, now) {   // the dm wire (Walter Bloomberg): retired 24 Nov, index.js no longer supplies posts, so this returns nothing; kept so the signature and the parity tests do not change
  const out = [];
  for (const p of dm || []) {
    if (!p || p.t == null || now - p.t > TTL.wire || p.t > now + 60000) continue;
    const sp = wireSplit(p);
    out.push({ id: 'dm:' + p.id, kind: 'wire', t: p.t, src: 'Walter Bloomberg', tag: 'NEW POST', h: sp.head, s: (sp.rest || '').slice(0, CUT_REST), nt: 'Walter Bloomberg', nb: sp.head, pb: pbWire(sp, p.text) });
  }
  return out;
}
function fjAlerts(fj, now, ttl = TTL) {   // FinancialJuice: every post, one alert per story (until 24 Nov only posts with the red mark alerted; those are still hot:true on the card)
  const posts = (fj || []).filter(p => p && p.t != null && now - p.t <= ttl.wire + GROUP_MS * 3 && p.t <= now + 60000).sort((a, b) => b.id - a.id);
  const out = [];
  for (const g of wireGroup(posts, [], now)) {
    const first = g.ps[0];   // the story is as old as its first post: that is when the page would have alerted
    if (now - first.t > ttl.wire) continue;
    const sp = wireSplit(g.p), hot = g.ps.some(p => p.hot === true);   // hot: the channel's red mark (single or double) on any post of the story; the card tints those red, a phone notification gets a leading red exclamation mark
    out.push({ id: 'fj:' + first.id, kind: 'fj', t: first.t, n: g.n, ...(hot ? { hot: true } : {}), src: 'FinancialJuice', tag: g.n > 1 ? 'ALERT · ' + g.n + ' POSTS' : 'ALERT', h: sp.head, s: (sp.rest || '').slice(0, CUT_REST), nt: 'FinancialJuice', nb: sp.head, pb: pbWire(sp, g.p.text) });
  }
  return out;
}
function reminderAlerts(events, now, mins = REM) {   // high-impact USD releases: 15 min and 5 min before, and at the release
  const by = new Map();
  for (const e of events || []) if (e.imp === 3 && e.src !== 'feed') { if (!by.has(e.t)) by.set(e.t, []); by.get(e.t).push(e); }
  const out = [];
  for (const [t, list] of by) for (const r of mins) {
    const at = t - r * 60000;
    if (now < at || now > at + TTL.rem) continue;
    const one = list.length === 1 ? list[0] : null, mins = now - at < 45e3 ? r : Math.max(1, Math.ceil((t - now) / 60000));   // (4 Dec) the time that was ticked, when sent on its minute; the real minutes left when it went out late. Same rule as the page's remCheck
    const tag = 'HIGH IMPACT · ' + (r ? 'RELEASE IN ' + mins + ' MIN' : 'RELEASE NOW'), h = list.map(x => x.title).join(' · ');
    const s = list.slice(0, 4).map(x => (one ? '' : x.title + ': ') + (x.fc ? 'Forecast ' + x.fc : 'No forecast yet') + (x.pv ? ' \u00b7 previous ' + x.pv : '')).join('\n');   // same text as the page's remCheck (news.html), at the release too: forecast and previous, never a claim about the actual
    out.push({ id: 'rem|' + t + '|' + r, kind: 'remind', t: at, src: 'Calendar · USD', tag, h, s, nt: h, nb: (r ? 'Release in ' + mins + ' min' : 'Release now') + '\n' + s });
  }
  return out;
}
function releaseAlerts(events, fams, seen, now, ttl = TTL) {   // actual vs forecast vs previous, one alert per report
  const by = new Map(), out = [];
  for (const e of events || []) {
    if (e.src === 'feed' || e.hol || e.imp !== 3 || e.ac == null || e.t > now + 60000 || e.t < now - ttl.rel) continue;
    const g = e.k + '|' + e.d; if (!by.has(g)) by.set(g, []); by.get(g).push(e);
  }
  for (const [g, list] of by) {
    const f = list[0], t = Math.min(...list.map(x => (seen && seen[x.id]) || x.t));
    const lines = list.slice(0, 4).map(x => x.title + ': ' + x.ac + (x.sr && x.sr.ac === 'FJ' ? (x.cf ? ' (FinancialJuice, confirmed by Finviz)' : ' (FinancialJuice, unconfirmed)') : x.sr && x.sr.ac === 'Finviz' ? ' (Finviz, unconfirmed)' : '') + (x.fc ? ' vs ' + x.fc + ' forecast' : '') + (x.pv ? ' · previous ' + x.pv : '')), tk = takeaway(f, fams), hd = relHead(f, now);
    out.push({ id: 'rel|' + g, kind: 'release', t, src: 'Release · ' + (f.agency || 'USD'), tag: 'RELEASED · ACTUAL VS FORECAST', h: hd.h, s: lines.join('\n') + (tk ? '\n' + tk.slice(0, 280) : ''), nt: hd.h, nb: lines.join('\n') });
  }
  for (const e of events || []) {   // the official number differed from the wire's first figure
    if (!e.wfix || e.ac == null || e.t < now - TTL.fix) continue;
    out.push({ id: 'fix|' + e.id, kind: 'fix', t: Math.max(e.t, (seen && seen[e.id]) || 0), sticky: true, src: 'Release · ' + (e.agency || 'USD'), tag: 'CORRECTED · OFFICIAL FIGURE', h: e.title,
      s: (e.wsrc || 'The wire') + ' showed ' + e.wfix + '. The official figure is ' + e.ac + (e.fc ? ' (forecast ' + e.fc + ')' : '') + '.', nt: 'Corrected: ' + e.title, nb: (e.wsrc || 'Wire') + ' ' + e.wfix + ' → official ' + e.ac });
  }
  return out;
}

// every alert that is alive now, newest first. seen: { eventId: ms the first actual was seen } from the actuals lag log (optional).
// pt, pb: the phone notification's title and body (P8.34 stage 3); the page's own toasts do not use them
// a FinancialJuice notification does not name its source (the app's icon already says where it comes from): the title is just "News", with a leading red exclamation mark
// when the post carries the channel's red mark, and the post count for a story that was posted several times; the headline and text are in the body
const fjTitle = a => (a.hot ? '\u2757 ' : '') + 'News' + (a.n > 1 ? ' \u00b7 ' + a.n + ' posts' : '');
const withPush = a => ({ ...a, pt: a.pt || (a.kind === 'remind' ? tc(a.tag) : a.kind === 'fix' ? a.src.replace(/^Release/, 'Corrected') : a.kind === 'fj' ? fjTitle(a) : a.src), pb: a.pb || a.h + (a.s ? '\n' + a.s : '') });   // an alert may bring its own push title (an index warning names the index and the move)
// which parts to build: the wires (D1 posts) and the calendar (events) are fed by different pollers, each of which builds only its own part
export function buildAlerts({ now, dm = [], fj = [], events = [], fams = {}, seen = {}, wire = true, cal = true, back = 0, remMins = REM }) {
  const ttl = back > 0 ? { ...TTL, wire: Math.max(TTL.wire, back), rel: Math.max(TTL.rel, back) } : TTL;   // back: the page panel's history view (GET /alerts?back=); the pollers never pass it, so pushes are unchanged
  return [...(wire ? [...wireAlerts(dm, now), ...fjAlerts(fj, now, ttl)] : []), ...(cal ? [...reminderAlerts(events, now, remMins), ...releaseAlerts(events, fams, seen, now, ttl)] : [])]
    .map(withPush).sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1));
}
// the reminder ids whose moment fell in the last TTL.rem: lets a quiet poller tick ask "is there anything to send?" without building the calendar
export function reminderIdsDue(events, now, mins = REM) {   // mins: the reminder times worth waiting for (the ticked ones); an unticked time never gets pushed, so it must not keep the poller building the calendar
  const ts = new Set(), out = [];
  for (const e of events || []) if (e && e.imp === 3 && e.src !== 'feed' && Number.isFinite(e.t)) ts.add(e.t);
  for (const t of ts) for (const r of mins) { const at = t - r * 60000; if (now >= at && now <= at + TTL.rem) out.push('rem|' + t + '|' + r); }
  return out;
}
// the test alert behind the page's "send a test" button
export const testAlert = t => withPush({ id: 'test|' + t, kind: 'test', t, src: 'Market Dashboard', tag: 'TEST', h: 'Test alert', s: 'Phone alerts are working. This was sent from the Worker.', nt: 'Test alert', nb: 'Phone alerts are working.' });
// since: only what happened after that moment; a corrected figure (sticky) is always listed, because its moment is the release, not the correction
export const filterAlerts = (list, since) => !since ? list : list.filter(a => a.sticky || a.t > since);

// ---- which kinds reach the phone (P8.34 stage 4) ----
// The phone's switches are one set for the whole Worker (one owner, one pairing key), kept in KV by push.js. They decide two things with the same function:
// whether a push is sent at all (pushNew) and what GET /alerts lists, which is what sw.js turns into notifications. Both must agree: a push that wakes the phone
// and then finds nothing to show would count as a silent push, and iOS cancels a subscription that does that too often.
//   prefs = { kinds: { fj, remind, release, fix: true|false }, at: { kind: ms the kind was last switched on } }
// A kind switched on later starts from that moment: what happened while it was off is not sent afterwards. A corrected figure (sticky) is exempt from that,
// because its moment is the release, not the correction. A test alert always passes, and so does a kind this list does not know (a new kind must not vanish silently).
export const PREF_KINDS = ['fj', 'remind', 'release', 'fix', 'mw'];
export const defaultPrefs = () => ({ kinds: { fj: true, remind: true, release: true, fix: true, mw: true }, at: {} });

// ---- market warnings on the phone (10 Dec, index rules 13 Dec) ----
// The nine conditions behind the pills in the top bar, evaluated here so the alert arrives with the app closed. The levels, their order and the clearing margin
// are the page's (MW_LV / MW_HY in news.html): keep the two in step.
// 13 Dec, after alerts every few hours over a closed weekend:
//   1. an index warning (WK) is sent once when the level is first reached, then once at each US cash open (09:30 ET, Mon-Fri) while it still holds. Nothing is sent
//      while the cash market is closed: a move seen outside the session is held and sent at the next open, so a weekend sends nothing.
//   2. only the highest level reached is sent (3 % hides 2 %), so one move gives one alert per index, not one per level.
// A key with no data keeps the state it had, so a feed that blinks does not restart an alert.
// State: { '<level>|<key>': { s: since, d: the New York day it was last sent } }; an old stored number is read as { s, d: null }.
// values: { items: the tape's items (VIX, VXN), fng: {score}, wk: the week-open card's NQ/ES/DOW/RTY items with a percentage move (pc) }
export const MW_LEVELS = [
  ['vix20', 'VIX', 'VIX above 20', 20, 1, 1], ['vix30', 'VIX', 'VIX above 30', 30, 2, 1],
  ['vxn25', 'VXN', 'VXN above 25', 25, 1, 1], ['vxn40', 'VXN', 'VXN above 40', 40, 2, 1],
  ['fgl', 'FG', 'Fear & greed below 25', 25, 2, -1], ['fgh', 'FG', 'Fear & greed above 75', 75, 2, 1],
  ['wk2', 'WK', 'Indices 2% from the week open', 2, 1, 0], ['wk3', 'WK', 'Indices 3% from the week open', 3, 2, 0], ['wk5', 'WK', 'Indices 5% from the week open', 5, 2, 0],
];
export const MW_HY = { VIX: 0.5, VXN: 0.5, FG: 1, WK: 0.2 };   // a little past the level (the page's MW_HY): no flicker at the line
const mwVal = (k, v) => k === 'FG' ? String(Math.round(v)) : k === 'WK' ? (v < 0 ? '\u2212' : '+') + Math.abs(v).toFixed(1) + '%' : v.toFixed(1);
// The value a level reads, per key: VIX and VXN from the tape, the fear & greed score, and one entry per index for the week open.
function mwCands(values) {
  const out = [];
  for (const it of (values && values.items) || []) {
    if ((it.label === 'VIX' || it.label === 'VXN') && it.p != null && !it.stale && !it.unv) out.push([it.label, it.label, +it.p]);
  }
  const g = values && values.fng && values.fng.score;
  if (g != null && isFinite(+g)) out.push(['FG', 'FG', +g]);
  for (const it of (values && values.wk) || []) if (it.pc != null && isFinite(+it.pc)) out.push([it.label, 'WK', +it.pc]);
  return out;
}
// The US cash session, from New York time: 09:30-16:00, Monday to Friday.
export function cashSession(now) {
  const p = etParts(now), m = p.h * 60 + p.mi;
  return { day: p.iso, open: p.dow >= 1 && p.dow <= 5 && m >= 570 && m < 960 };
}
const mwWas = (raw, now) => raw == null ? null : typeof raw === 'object' ? { s: Number.isFinite(raw.s) ? raw.s : now, d: raw.d || null } : { s: Number.isFinite(+raw) ? +raw : now, d: null };
const STATE_MAX = 14 * 864e5;   // an old state entry is dropped, so a level reached long ago is not held for ever
// Returns the alerts that just started, and the state to store. A key with no data keeps the state it had.
export function marketAlerts(values, state, now) {
  const st = state && typeof state === 'object' ? state : {}, cands = mwCands(values), out = [], next = { ...st };
  const sess = cashSession(now);
  for (const [key, rule, v] of cands) {
    const rows = MW_LEVELS.filter(l => l[1] === rule).map(([id, , label, lv, sev, dir]) => {
      const x = dir === 0 ? Math.abs(v) : dir * v, t = dir === -1 ? -lv : lv, ak = id + '|' + key, was = mwWas(st[ak], now);
      return { id, label, lv, sev, ak, was, held: x >= t || !!(was && x >= t - (MW_HY[rule] || 0)) };
    });
    for (const e of rows) if (!e.held) delete next[e.ak];   // this key cleared: it may start again
    const held = rows.filter(e => e.held);
    if (!held.length) continue;
    const top = held.reduce((a, b) => (b.lv > a.lv ? b : a), held[0]);   // only the highest level reached is sent
    for (const e of held) {
      if (!e.was) next[e.ak] = { s: now, d: null };                             // it started now, even when nothing is sent yet
      else if (typeof st[e.ak] !== 'object') next[e.ak] = e.was;                // the older number shape becomes an object
    }
    const fresh = !top.was, rearm = rule === 'WK' && !!top.was && top.was.d !== sess.day;
    if (!fresh && !rearm) continue;
    if (rule === 'WK' && !sess.open) continue;   // cash market closed: hold it for the next open
    for (const e of held) next[e.ak] = { s: e.was ? e.was.s : now, d: sess.day };
    const down = v < 0, mag = Math.abs(v).toFixed(1);
    const h = rule === 'WK' ? key + ' ' + (down ? 'down' : 'up') + ' ' + mag + '% from the week open' : top.label;
    const s = rule === 'WK'
      ? key + ' is ' + mag + '% ' + (down ? 'below' : 'above') + ' this week\u2019s open (' + top.lv + '% warning level).'
      : (key === 'FG' ? 'Fear & greed ' : key + ' ') + mwVal(rule, v) + (rule === 'FG' ? '' : ' \u00b7 level ' + top.lv);
    out.push({ id: 'mw|' + top.ak + '|' + now, kind: 'mw', t: now, src: 'Market warning', tag: 'MARKET WARNING', h, s, nt: h, nb: s, ...(rule === 'WK' ? { pt: h } : {}), sev: top.sev });
  }
  for (const [k, v] of Object.entries(next)) { const e = mwWas(v, now); if (!e || now - e.s > STATE_MAX) delete next[k]; }
  return { alerts: out, state: next };
}
export function normPrefs(p) {   // anything -> a complete, safe prefs object (a missing or odd value means the default, which is on)
  const out = defaultPrefs(), o = p && typeof p === 'object' ? p : {}, k = o.kinds && typeof o.kinds === 'object' ? o.kinds : {}, at = o.at && typeof o.at === 'object' ? o.at : {};
  for (const x of PREF_KINDS) {
    if (typeof k[x] === 'boolean') out.kinds[x] = k[x];
    if (Number.isFinite(at[x]) && at[x] > 0) out.at[x] = Math.floor(at[x]);
  }
  return out;
}
export function allowAlert(a, prefs) {
  if (!a || a.kind === 'test' || !PREF_KINDS.includes(a.kind)) return true;
  const p = prefs || defaultPrefs();
  if (p.kinds[a.kind] === false) return false;
  return !!a.sticky || !(p.at && p.at[a.kind]) || a.t >= p.at[a.kind];
}
export const filterPrefs = (list, prefs) => (list || []).filter(a => allowAlert(a, prefs));
export const anyKindOn = prefs => PREF_KINDS.some(k => !prefs || !prefs.kinds || prefs.kinds[k] !== false);
