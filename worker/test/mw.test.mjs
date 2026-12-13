// The market warnings behind the top bar's pills, as the Worker decides them for the phone (10 Dec, index rules 13 Dec, kind 'mw' in alerts.js).
// An index warning fires once when the level is reached, then once at each US cash open while it holds; nothing while the cash market is closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { marketAlerts, cashSession, MW_LEVELS } from '../src/alerts.js';

// New York times in December (EST, -05:00)
const ET = (iso, hm) => Date.parse(`${iso}T${hm}:00-05:00`);
const SAT_NOON = ET('2026-12-12', '12:30');
const MON_0931 = ET('2026-12-14', '09:31');
const MON_1500 = ET('2026-12-14', '15:00');
const TUE_1000 = ET('2026-12-15', '10:00');

test('the cash session is 09:30-16:00 ET, Monday to Friday', () => {
  assert.equal(cashSession(SAT_NOON).open, false);
  assert.equal(cashSession(MON_0931).open, true);
  assert.equal(cashSession(ET('2026-12-14', '09:29')).open, false);
  assert.equal(cashSession(ET('2026-12-14', '16:00')).open, false);
  assert.equal(cashSession(MON_0931).day, '2026-12-14');
});

test('VIX, VXN and fear & greed: one alert when a condition starts, and no repeat while it holds', () => {
  const v = { items: [{ label: 'VIX', p: 21.5 }, { label: 'VXN', p: 30 }], fng: { score: 28 } };
  const a = marketAlerts(v, {}, MON_0931);
  assert.deepEqual(a.alerts.map(x => x.h).sort(), ['VIX above 20', 'VXN above 25']);
  assert.ok(a.alerts.every(x => x.kind === 'mw' && x.nt && x.s && x.id.startsWith('mw|')));
  assert.equal(a.alerts.find(x => x.h === 'VIX above 20').s, 'VIX 21.5 \u00b7 level 20');
  assert.equal(marketAlerts(v, a.state, MON_0931 + 6e4).alerts.length, 0);   // still above: nothing new
  const cleared = marketAlerts({ items: [{ label: 'VIX', p: 15 }, { label: 'VXN', p: 20 }] }, a.state, MON_0931 + 12e4);
  assert.deepEqual(cleared.state, {});                                        // the conditions cleared (a missing value would keep the state)
  assert.equal(marketAlerts(v, cleared.state, MON_0931 + 18e4).alerts.length, 2);   // a fresh crossing is sent again
});

test('a value that goes missing keeps the state, so a blinking feed does not restart the alert', () => {
  const s = marketAlerts({ items: [{ label: 'VIX', p: 21.5 }] }, {}, MON_0931).state;
  const gone = marketAlerts({ items: [] }, s, MON_0931 + 6e4);
  assert.equal(gone.alerts.length, 0);
  assert.equal(gone.state['vix20|VIX'].s, s['vix20|VIX'].s);   // state kept
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: 21.5 }] }, gone.state, MON_0931 + 12e4).alerts.length, 0);
});

test('the clearing margin holds a warning just under its level', () => {
  const s = { 'vix20|VIX': MON_0931 - 6e4 };   // the older number shape
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: 19.7 }] }, s, MON_0931).alerts.length, 0);
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: 19.7 }] }, s, MON_0931).state['vix20|VIX'].s, MON_0931 - 6e4);
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: 19.4 }] }, s, MON_0931).state['vix20|VIX'], undefined);
});

test('an index alert names the index and the move: "NQ down 2.9% from the week open"', () => {
  const a = marketAlerts({ wk: [{ label: 'NQ', pc: -2.9 }] }, {}, MON_0931);
  assert.equal(a.alerts.length, 1);
  const x = a.alerts[0];
  assert.equal(x.h, 'NQ down 2.9% from the week open');
  assert.equal(x.pt, 'NQ down 2.9% from the week open');   // the push title carries it too
  assert.match(x.s, /NQ is 2\.9% below this week\u2019s open \(2% warning level\)/);
  assert.equal(x.sev, 1);
  assert.equal(marketAlerts({ wk: [{ label: 'NQ', pc: 3.2 }] }, {}, MON_0931).alerts[0].h, 'NQ up 3.2% from the week open');
});

test('a closed weekend sends no index alert; the move is held and sent once at the Monday open', () => {
  const v = { wk: [{ label: 'NQ', pc: -3.4 }, { label: 'ES', pc: -2.2 }] };
  const sat = marketAlerts(v, {}, SAT_NOON);
  assert.equal(sat.alerts.length, 0);                       // nothing over the weekend
  assert.ok(sat.state['wk3|NQ'] && sat.state['wk2|ES']);    // but both are remembered
  const mon = marketAlerts(v, sat.state, MON_0931);
  assert.equal(mon.alerts.length, 2);
  assert.deepEqual(mon.alerts.map(x => x.h).sort(), ['ES down 2.2% from the week open', 'NQ down 3.4% from the week open']);
  assert.equal(marketAlerts(v, mon.state, MON_1500).alerts.length, 0);        // same day: no repeat
});

test('a condition that still holds is sent again once on the next trading day, and only then', () => {
  const v = { wk: [{ label: 'RTY', pc: -2.5 }] };
  const a = marketAlerts(v, {}, MON_0931);
  assert.equal(a.alerts.length, 1);
  assert.equal(marketAlerts(v, a.state, TUE_1000).alerts.length, 1);          // a new day, still holding
  const b = marketAlerts(v, a.state, TUE_1000);
  assert.equal(marketAlerts(v, b.state, ET('2026-12-16', '11:00')).alerts.length, 1);
  assert.deepEqual(marketAlerts({ wk: [{ label: 'RTY', pc: -1.0 }] }, b.state, ET('2026-12-16', '12:00')).state, {});
});

test('only the highest level reached is sent: 3.4 % gives one 3 % alert, not a 2 % and a 3 %', () => {
  const a = marketAlerts({ wk: [{ label: 'NQ', pc: -3.4 }] }, {}, MON_0931);
  assert.equal(a.alerts.length, 1);
  assert.equal(a.alerts[0].h, 'NQ down 3.4% from the week open');
  assert.match(a.alerts[0].s, /3% warning level/);
  assert.ok(a.state['wk2|NQ'] && a.state['wk3|NQ']);   // the lower level is marked held, so it does not fire later
});

test('the levels are the page\u2019s nine, and fear & greed below 25 fires from 25 down (the page\u2019s own rule)', () => {
  assert.equal(MW_LEVELS.length, 9);
  assert.equal(marketAlerts({ fng: { score: 26 } }, {}, 1).alerts.length, 0);
  assert.equal(marketAlerts({ fng: { score: 25 } }, {}, 1).alerts.map(x => x.h).join(), 'Fear & greed below 25');
});
