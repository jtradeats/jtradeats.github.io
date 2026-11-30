// trim.test.mjs: the rules of the CPU trim (src/trim.js, plan P8.47). Each rule must do the work whenever it is in doubt and skip it only when the state proves there is nothing to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PUSH_REFRESH_MIN, WAKE_CAP_MS, wireSig, pushDue, remHorizonMs, policyIdleUntil, wakeUntil, wakeValid } from '../src/trim.js';

const MIN = 60000, H = 3600e3;
const AT = Date.UTC(2026, 10, 29, 4, 2, 0);   // Sun 29 Nov 2026, 04:02 UTC (a quiet minute: 4:02)

test('wireSig changes with a new post and with a post turning hot, not with a re-read of the same window', () => {
  const w = (posts, name = 'FinancialJuice') => [{ name, posts }];
  const base = wireSig(w([{ id: 10 }, { id: 9, hot: true }]));
  assert.equal(base, wireSig(w([{ id: 10 }, { id: 9, hot: true }])));
  assert.notEqual(base, wireSig(w([{ id: 11 }, { id: 10 }, { id: 9, hot: true }])));      // a new post
  assert.notEqual(base, wireSig(w([{ id: 10, hot: true }, { id: 9, hot: true }])));       // the top post turned hot
  assert.notEqual(base, wireSig(w([{ id: 10 }, { id: 9 }])));                              // an older post lost its hot flag
  assert.equal(wireSig(w([])), 'FinancialJuice:0:0');                                      // an empty window is a valid, stable signature
  assert.equal(wireSig(undefined), '');
  assert.notEqual(wireSig([{ name: 'A', posts: [{ id: 1 }] }, { name: 'B', posts: [{ id: 2 }] }]), wireSig([{ name: 'A', posts: [{ id: 1 }] }, { name: 'B', posts: [{ id: 3 }] }]));
});

test('pushDue: skip only when this isolate handled this exact state, nothing fresh, not a refresh minute', () => {
  const s = 'FinancialJuice:10:1';
  assert.equal(pushDue({ legacy: false, fresh: 0, sig: s, last: s, min: 7 }), false);        // the skip
  assert.equal(pushDue({ legacy: false, fresh: 0, sig: s, last: null, min: 7 }), true);      // cold isolate: build once
  assert.equal(pushDue({ legacy: false, fresh: 0, sig: 'x:11:1', last: s, min: 7 }), true);  // a new post (found by a page poll, not by this one)
  assert.equal(pushDue({ legacy: false, fresh: 1, sig: s, last: s, min: 7 }), true);         // this poll found one
  assert.equal(pushDue({ legacy: true, fresh: 0, sig: s, last: s, min: 7 }), true);          // the probe's pre-trim path never skips
  assert.equal(PUSH_REFRESH_MIN, 5);
  for (const min of [0, 5, 10, 25, 1795916000 / 1]) if (min % 5 === 0) assert.equal(pushDue({ legacy: false, fresh: 0, sig: s, last: s, min }), true);   // every 5th minute refreshes
  const skips = [...Array(60).keys()].filter(min => !pushDue({ legacy: false, fresh: 0, sig: s, last: s, min }));
  assert.equal(skips.length, 48);                                                             // 12 of 60 minutes refresh, 48 skip on a quiet wire
});

test('remHorizonMs: the longest reminder plus 5 minutes, from an array or an object, never below 65 minutes', () => {
  assert.equal(remHorizonMs([0, 2, 5, 10, 15, 30, 60]), 65 * MIN);
  assert.equal(remHorizonMs({ 0: true, 2: true, 90: true }), 95 * MIN);   // a longer reminder added later widens the horizon
  assert.equal(remHorizonMs([0, 2]), 65 * MIN);
  assert.equal(remHorizonMs(undefined), 65 * MIN);
  assert.equal(remHorizonMs(['x', null]), 65 * MIN);
});

test('policyIdleUntil mirrors policyDaily\'s early returns', () => {
  const f = { at: AT - 2 * H }, base = { hasKey: true, running: false, facts: f, retry: false, pending: false, daily: 23 * H, retryAt: Infinity };
  assert.equal(policyIdleUntil({ ...base, hasKey: false }), Infinity);            // no FRED key: policyDaily returns at once, for ever
  assert.equal(policyIdleUntil(base), f.at + 23 * H);                              // fresh facts: idle until they are a day old
  assert.equal(policyIdleUntil({ ...base, running: true }), 0);
  assert.equal(policyIdleUntil({ ...base, facts: null }), 0);                      // not seeded or never run: it has work (or cannot tell)
  assert.equal(policyIdleUntil({ ...base, retry: true }), 0);
  assert.equal(policyIdleUntil({ ...base, pending: true }), 0);
  assert.equal(policyIdleUntil({ ...base, retryAt: f.at + 6 * H }), f.at + 6 * H); // a failed statement read becomes due again earlier than the daily run
  assert.equal(policyIdleUntil(undefined), Infinity);
});

const ev = (dt, extra = {}) => ({ t: AT + dt, ...extra });
const W = { at: AT, nearBefore: 3 * MIN, nearAfter: 90 * MIN, remMs: 65 * MIN, policyUntil: Infinity };

test('wakeUntil: the next event\'s attention start, or the cap when none is coming', () => {
  assert.equal(wakeUntil({ ...W, events: [ev(10 * H), ev(5 * H)] }), AT + 5 * H - 65 * MIN);   // the earlier event, minus the reminder lead
  const cap = wakeUntil({ ...W, events: [] });
  assert.equal(cap, Math.floor(AT / WAKE_CAP_MS) * WAKE_CAP_MS + 2 * WAKE_CAP_MS);             // nothing coming: the 6-hour grid cap
  assert.ok(cap > AT && cap - AT <= 2 * WAKE_CAP_MS);
  assert.equal(wakeUntil({ ...W, events: [ev(40 * H)] }), Math.floor(AT / WAKE_CAP_MS) * WAKE_CAP_MS + 2 * WAKE_CAP_MS);   // an event further than the cap: the cap wins
});

test('wakeUntil: inside any window is null (the tick must do its normal work)', () => {
  assert.equal(wakeUntil({ ...W, events: [ev(2 * MIN)] }), null);          // release in 2 minutes: near
  assert.equal(wakeUntil({ ...W, events: [ev(-30 * MIN)] }), null);        // released 30 minutes ago: still within 90
  assert.equal(wakeUntil({ ...W, events: [ev(50 * MIN)] }), null);         // 50 minutes ahead: inside the 65-minute reminder lead
  assert.equal(wakeUntil({ ...W, events: [ev(65 * MIN)] }), null);         // exactly at the lead: start <= at
  assert.notEqual(wakeUntil({ ...W, events: [ev(66 * MIN)] }), null);      // one minute beyond it
  assert.equal(wakeUntil({ ...W, events: [ev(-90 * MIN)] }), null);        // exactly 90 minutes after: the near scan still counts it (>=)
  assert.notEqual(wakeUntil({ ...W, events: [ev(-91 * MIN)] }), null);     // 91 minutes after: over
  assert.equal(wakeUntil({ ...W, events: [ev(10 * H), ev(20 * MIN)] }), null);   // one far event does not hide a near one
});

test('wakeUntil uses the same event filter as the release-near scan', () => {
  assert.notEqual(wakeUntil({ ...W, events: [ev(2 * MIN, { hol: true })] }), null);          // a holiday row never makes a tick near
  assert.notEqual(wakeUntil({ ...W, events: [ev(2 * MIN, { src: 'feed' })] }), null);        // a feed row neither
  assert.notEqual(wakeUntil({ ...W, events: [{ t: NaN }, null, undefined, {}] }), null);     // rows without a finite time are ignored
  assert.equal(wakeUntil({ ...W, events: [ev(2 * MIN, { src: 'sched' })] }), null);
});

test('wakeUntil: the policy run bounds the wake, and is null when it is due', () => {
  assert.equal(wakeUntil({ ...W, events: [ev(10 * H)], policyUntil: AT + 2 * H }), AT + 2 * H);   // policy comes first
  assert.equal(wakeUntil({ ...W, events: [ev(3 * H)], policyUntil: AT + 5 * H }), AT + 3 * H - 65 * MIN);   // the event comes first
  assert.equal(wakeUntil({ ...W, events: [], policyUntil: 0 }), null);            // policyDaily has work: no wake
  assert.equal(wakeUntil({ ...W, events: [], policyUntil: AT }), null);           // due this very tick
});

test('a longer reminder widens the window: the lead follows remMs', () => {
  assert.equal(wakeUntil({ ...W, remMs: 95 * MIN, events: [ev(80 * MIN)] }), null);
  assert.notEqual(wakeUntil({ ...W, remMs: 65 * MIN, events: [ev(80 * MIN)] }), null);
  assert.equal(wakeUntil({ ...W, remMs: 0, events: [ev(10 * MIN)] }), AT + 10 * MIN - 3 * MIN);   // no reminder lead: only the 3-minute near window
});

test('wakeValid: same schedule, same New York date, before the wake time', () => {
  const rec = { sig: 5, day: '2026-11-29', until: AT + H };
  assert.equal(wakeValid(rec, 5, '2026-11-29', AT), true);
  assert.equal(wakeValid(rec, 5, '2026-11-29', AT + H - 1), true);
  assert.equal(wakeValid(rec, 5, '2026-11-29', AT + H), false);          // at the wake time it is over
  assert.equal(wakeValid(rec, 6, '2026-11-29', AT), false);              // the sync record changed: the events may have
  assert.equal(wakeValid(rec, 5, '2026-11-30', AT), false);              // the New York date turned: the schedule is rebuilt
  assert.equal(wakeValid(null, 5, '2026-11-29', AT), false);
  assert.equal(wakeValid({ sig: 5, day: '2026-11-29' }, 5, '2026-11-29', AT), false);
  assert.equal(wakeValid({ sig: 5, day: '2026-11-29', until: 0 }, 5, '2026-11-29', AT), false);   // an invalidation record (until 0) never holds
});

test('a week of quiet ticks: a Monday release wakes the Worker on time and not before', () => {
  const monday = Date.UTC(2026, 10, 30, 13, 30);                              // Mon 30 Nov, 13:30 UTC release
  const events = [{ t: monday }];
  const w = wakeUntil({ ...W, at: Date.UTC(2026, 10, 29, 2, 2), events });
  assert.equal(w, Math.floor(Date.UTC(2026, 10, 29, 2, 2) / WAKE_CAP_MS) * WAKE_CAP_MS + 2 * WAKE_CAP_MS);   // 29 Nov: the cap, a day ahead is beyond 12 hours
  assert.equal(wakeUntil({ ...W, at: monday - 8 * H, events }), Math.floor((monday - 8 * H) / WAKE_CAP_MS) * WAKE_CAP_MS + 2 * WAKE_CAP_MS);   // 8 hours before: the grid cap (12:00 UTC) still comes first
  assert.equal(wakeUntil({ ...W, at: monday - 5 * H, events }), monday - 65 * MIN);   // 5 hours before: the next wake is the reminder lead
  assert.equal(wakeUntil({ ...W, at: monday - 65 * MIN, events }), null);     // at the lead the tick works as before
});

test('pushDue: D1 holds a newer post than this isolate handled (another isolate wrote it): build, even with an unchanged window on a quiet minute', () => {
  const s = 'FinancialJuice:100:0', st = { legacy: false, fresh: 0, sig: s, last: s, min: 7 };
  assert.equal(pushDue({ ...st, db: '100', lastDb: '100' }), false);       // D1 unchanged: the skip still holds
  assert.equal(pushDue({ ...st, db: '101', lastDb: '100' }), true);        // a newer post in D1
  assert.equal(pushDue({ ...st, db: 'err:2', lastDb: 'err:1' }), true);    // a failed D1 read never repeats: build
  assert.equal(pushDue({ ...st, last: null, db: '100', lastDb: null }), true);   // cold isolate
  assert.equal(pushDue({ ...st, legacy: true, db: '100', lastDb: '100' }), true);
  assert.equal(pushDue(st), false);                                        // a caller without db / lastDb behaves as before
});
