// The market warnings behind the top bar's pills, as the Worker decides them for the phone (10 Dec, kind 'mw' in alerts.js).
// One push when a condition starts; it must clear (with the page's small margin) before it can be sent again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { marketAlerts, MW_LEVELS } from '../src/alerts.js';

test('each condition that starts is one alert, and it is not repeated while it holds', () => {
  const now = 1000, v = { items: [{ label: 'VIX', p: 21.5 }, { label: 'VXN', p: 30 }], fng: { score: 28 }, wk: [{ label: 'RTY', pc: -2.9 }] };
  const a = marketAlerts(v, {}, now);
  assert.deepEqual(a.alerts.map(x => x.h).sort(), ['Indices 2% from the week open', 'VIX above 20', 'VXN above 25']);
  assert.ok(a.alerts.every(x => x.kind === 'mw' && x.nt && x.s && x.id.startsWith('mw|')));
  assert.equal(a.alerts.find(x => x.h === 'VIX above 20').s, 'VIX 21.5 \u00b7 level 20');
  assert.equal(a.alerts.find(x => x.h === 'Indices 2% from the week open').s, 'RTY \u22122.9% vs the week open');
  assert.equal(marketAlerts(v, a.state, now + 6e4).alerts.length, 0);   // still above: nothing new
  const cleared = marketAlerts({ ...v, items: [] , fng: {}, wk: [] }, a.state, now + 12e4);
  assert.deepEqual(cleared.state, {});                                   // the tape lost the value: the warning is no longer active
  assert.equal(marketAlerts(v, cleared.state, now + 18e4).alerts.length, 3);   // a fresh crossing is sent again
});

test('the clearing margin holds a warning just under its level, and a missing value keeps the state', () => {
  const s = { 'vix20|VIX': 1 };
  const a = marketAlerts({ items: [{ label: 'VIX', p: 19.7 }] }, s, 5000);   // 0.5 under: within the page's margin
  assert.equal(a.alerts.length, 0);
  assert.equal(a.state['vix20|VIX'], 1);
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: 19.4 }] }, s, 5000).state['vix20|VIX'], undefined);
  assert.equal(marketAlerts({ items: [{ label: 'VIX', p: null }] }, s, 5000).alerts.length, 0);
});

test('the levels are the page\u2019s nine, and fear & greed below 25 fires from 25 down (the page\u2019s own rule)', () => {
  assert.equal(MW_LEVELS.length, 9);
  assert.equal(marketAlerts({ fng: { score: 26 } }, {}, 1).alerts.length, 0);
  assert.equal(marketAlerts({ fng: { score: 25 } }, {}, 1).alerts.map(x => x.h).join(), 'Fear & greed below 25');
});
