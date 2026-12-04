// keep.js (4 Dec): every number a released row has shown, kept until the end of the following month.
// Why: the calendar feed (Forex Factory's file) only covers this week and next, Finviz only a short window, and the wire memo only rows FinancialJuice posts about.
// Once a week rolled out of those, its forecast and previous went blank (Retail Sales 17 Nov lost its forecast; CB Consumer Confidence and Durable Goods lost their previous),
// although the page had shown them. Now whatever a released row shows is written here, and a blank field is filled back from here.
// Rules:
//   - fills blanks only: a live source, a revision or an official figure always wins, and the newest shown value replaces the kept one;
//   - a hand-typed placeholder (sr 'ref') is never kept: typed numbers are placeholders, not data;
//   - a row is dropped when the month after its release month is over (November's rows go on 1 January), which is also when the page's window (calWindow) stops showing them.
// One KV key, written only when something changed and at most every KEEP_GAP. Pure functions apart from the KV helpers in index.js.

export const KEEP_KV = 'calendar:keep';
export const KEEP_GAP = 10 * 60000;
const F = ['ac', 'fc', 'pv'];

export const newKeep = () => ({ v: 1, rows: {} });
export function keepFromKv(j) {
  return j && j.v === 1 && j.rows && typeof j.rows === 'object' ? j : newKeep();
}
// the first moment a row may be dropped: 00:00 UTC on the 1st of the month after next (a 17 Nov row lives until 1 Jan)
export function keepUntil(d) {
  const m = /^(\d{4})-(\d{2})/.exec(String(d || ''));
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] + 1, 1);   // month index +m[2] - 1 is the release month; +2 months
}
const usable = e => e && e.id && !e.hol && Number.isFinite(e.t);

// events released by `now`: record what they show. Returns true when something changed.
export function recordKeep(k, events, now) {
  let changed = false;
  for (const e of events || []) {
    if (!usable(e) || e.t > now) continue;
    const sr = e.sr || {};
    for (const f of F) {
      if (e[f] == null || sr[f] === 'ref') continue;
      const r = k.rows[e.id] || (k.rows[e.id] = { k: e.k, r: e.r, t: e.t, d: e.d });
      const v = String(e[f]), s = sr[f] || null;
      if (r[f] && r[f].v === v && r[f].s === s) continue;
      r[f] = { v, s };
      changed = true;
    }
  }
  return changed;
}

// fills a blank (or a typed placeholder) on a released row from the kept copy, with the tag the number had when it was shown. Returns how many fields were filled.
export function applyKeep(k, events, now) {
  let n = 0;
  for (const e of events || []) {
    if (!usable(e) || e.t > now) continue;
    const r = k.rows[e.id];
    if (!r) continue;
    const sr = e.sr = e.sr || {};
    for (const f of F) {
      if (!r[f] || (e[f] != null && sr[f] !== 'ref')) continue;
      e[f] = r[f].v;
      if (r[f].s) sr[f] = r[f].s; else delete sr[f];
      if (f === 'pv') delete e.pvc;   // no revision marker for a restored previous: the revision was shown when it happened
      n++;
    }
  }
  return n;
}

export function pruneKeep(k, now) {
  let n = 0;
  for (const [id, r] of Object.entries(k.rows)) if (now >= keepUntil(r.d)) { delete k.rows[id]; n++; }
  return n;
}

// The actual of the latest earlier release of the same row (same kind and row id), from the events and then the kept rows; null when none is known.
export function priorActual(k, events, e) {
  let best = null;
  for (const x of events || []) {
    if (!x || x === e || x.k !== e.k || x.r !== e.r || !(x.t < e.t) || x.ac == null) continue;   // a typed actual counts here (November's finals were typed and match investing.com)
    if (!best || x.t > best.t) best = { t: x.t, v: String(x.ac) };
  }
  for (const r of Object.values((k && k.rows) || {})) {
    if (r.k !== e.k || r.r !== e.r || !(r.t < e.t) || !r.ac) continue;
    if (!best || r.t > best.t) best = { t: r.t, v: r.ac.v };
  }
  return best;
}

// S&P Global final PMIs (manufacturing on the 1st business day, services on the 3rd). The calendar feed gives the flash reading of the same month as "previous",
// investing.com and the other calendars give last month's final, and J goes by the latter (4 Dec: Manufacturing 54.9, not 54.5; Services 56.1, not 54.7).
// Last month's final is our own earlier row, so it is taken from there. Only rows within 45 days count, so a missing month never borrows an older number.
export const FINAL_PMI = new Set(['spg_m', 'spg_s']);
export function finalPmiPrevious(k, events) {
  let n = 0;
  for (const e of events || []) {
    if (!e || e.hol || !FINAL_PMI.has(e.k)) continue;
    const p = priorActual(k, events, e);
    if (!p || e.t - p.t > 45 * 864e5) continue;
    if (e.pv === p.v && e.sr && e.sr.pv === 'last release') continue;
    e.pv = p.v;
    (e.sr = e.sr || {}).pv = 'last release';
    delete e.pvc;
    n++;
  }
  return n;
}
