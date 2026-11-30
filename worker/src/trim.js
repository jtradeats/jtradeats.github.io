// trim.js: the CPU trim of the two cron ticks (plan P8.47, measured 28-29 Nov with probe.js). Small pure functions, so each rule can be tested without the Worker; index.js holds the glue.
// What the probe showed (plan §4.2 P8.47 results): the minute tick drops from about 6 ms to about 2 ms only when BOTH the heavy feed path and the alert build are skipped; a quiet */2 tick is
// 0 ms up to loadSync and costs something once the schedule and release-near scan has run; the */2 ticks at minutes 0, 10, 20... carry the tail. So:
//   (a) the minute tick polls with pollFeedsBg (feed.js) and (b) builds the alert list for pushNew only when something may have changed (wireSig, pushDue);
//   (c) a quiet */2 tick first asks "is anything due before <wake time>?" (wakeUntil, wakeValid); if not it returns before the schedule, the scan and the policy check.
// Every rule has the same fallback: nothing known, nothing cached or a doubt means "do the work", exactly as before the trim. The probe mode `legacy` switches the whole trim off for an A/B hour.

export const PUSH_REFRESH_MIN = 5;        // pushNew still runs on every 5th minute, so a phone alert that failed to send is retried within 5 minutes even when no post is new
export const WAKE_CAP_MS = 6 * 3600e3;    // a wake time is never kept further than 6 to 12 hours ahead (it is rebuilt on every full tick anyway); the cap steps in 6-hour grid lines so the stored record changes at most 4 times a day

// A short signature of the wire windows: per channel, the newest post id and how many posts are hot. A new post, or a post that turned hot, changes it.
// An older post edited without becoming hot does not; the 5-minute refresh (above) and any poll that finds the change itself (fresh > 0) cover it.
export function wireSig(windows) {
  return (windows || []).map(w => {
    const posts = (w && w.posts) || [];
    let hot = 0;
    for (const p of posts) if (p && p.hot) hot++;
    return ((w && w.name) || '') + ':' + (posts[0] && posts[0].id ? posts[0].id : 0) + ':' + hot;
  }).join('|');
}

// true = run pushNew (and build the alert list it needs). False only when this isolate has already handled exactly this state, this poll found nothing new or changed, D1 holds nothing newer than
// what this isolate last handled, and it is not a refresh minute.
// db / lastDb: the newest post id per channel as D1 holds it now / when this isolate last handled the wire (dbNewest in index.js). A post written to D1 by another isolate, or by anything other than this
// isolate's own poll, moves db but not sig. Both undefined (an older caller) means the check is not used.
export function pushDue({ legacy, fresh, sig, last, min, db, lastDb }) {
  if (legacy) return true;
  if (last == null || sig !== last) return true;     // a cold isolate (nothing handled yet) or a new / hot-flagged post
  if (db !== lastDb) return true;                    // D1 has a newer post than this isolate has handled (or the D1 read failed: it returns a value that never repeats)
  if (fresh > 0) return true;                        // this poll itself found a new or changed post
  return min % PUSH_REFRESH_MIN === 0;
}

// the longest reminder the push control center offers (REMIND_MINS in pushctl.js: 0, 2, 5, 10, 15, 30, 60) plus 5 minutes of slack, in ms. Accepts an array or an object keyed by minutes.
export function remHorizonMs(mins) {
  const m = (Array.isArray(mins) ? mins : Object.keys(mins || {})).map(Number).filter(Number.isFinite);
  return (Math.max(60, ...m) + 5) * 60000;
}

// When would policyDaily (index.js) next have something to do, as far as the state tells? 0 = it has work now (or cannot tell): do not skip. Infinity = it never does anything (no FRED key).
// p: { hasKey, running, facts, retry, pending, daily, retryAt }. The conditions are policyDaily's own early returns; retryAt is when a failed statement read becomes due again.
export function policyIdleUntil(p) {
  if (!p || !p.hasKey) return Infinity;
  if (p.running || !p.facts || p.retry || p.pending) return 0;
  let until = p.facts.at + p.daily;
  if (Number.isFinite(p.retryAt) && p.retryAt < until) until = p.retryAt;
  return until;
}

// The time before which a quiet */2 tick has nothing to do, or null when it may have (an event is inside its window, or the policy run is due).
// An event needs attention from `lead` before it (the release-near window of 3 minutes, or the longest reminder, whichever is longer) until `nearAfter` after it.
// Same event filter as the release-near scan in pollCalendar: not a holiday, not a feed row, with a finite time.
export function wakeUntil({ events, at, nearBefore, nearAfter, remMs, policyUntil, cap = WAKE_CAP_MS }) {
  const lead = Math.max(nearBefore, remMs || 0);
  let next = Infinity;
  for (const e of events || []) {
    if (!e || e.hol || e.src === 'feed' || !Number.isFinite(e.t)) continue;
    if (e.t + nearAfter < at) continue;              // over
    const start = e.t - lead;
    if (start <= at) return null;                    // inside a window: the tick must do its normal work
    if (start < next) next = start;
  }
  if (!(policyUntil > at)) return null;
  if (policyUntil < next) next = policyUntil;
  return Math.min(next, Math.floor(at / cap) * cap + 2 * cap);
}

// A stored wake record { sig, day, until } holds for this tick when it was made for the same schedule (the sync record's time) and New York date, and the tick is before `until`.
export function wakeValid(rec, sig, day, at) {
  return !!rec && rec.sig === sig && rec.day === day && Number.isFinite(rec.until) && at < rec.until;
}
