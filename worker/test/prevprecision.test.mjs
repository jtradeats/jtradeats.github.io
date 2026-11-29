// A previous that a provider only rounded takes the release's own digits (29 Nov): crude "previous" showed 1.110M, where the release said 1.109M.
// Run: node --test test/prevprecision.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chainPrevious, sameFigureRounded, overlay } from '../src/schedule.js';
import { normFv } from '../src/fvcal.js';

const IND = { kinds: { eia: { name: 'Crude Oil Inventories', imp: 3, per: 'w', dir: 'oil', rows: [{ id: 'main', t: 'Crude Oil Inventories', u: 'M', dp: 3, dir: 'oil', match: ['crude oil (stocks|inventories)', 'crude oil inventories'] }] } } };
const ev = (id, d, extra = {}) => ({ id, k: 'eia', r: 'main', d, t: Date.parse(d + 'T15:30:00Z'), u: 'M', hol: 0, ...extra });

test('sameFigureRounded: the same figure at fewer decimals, never a different one', () => {
  assert.equal(sameFigureRounded('1.1M', '1.109M'), true);
  assert.equal(sameFigureRounded('1.11M', '1.109M'), true);
  assert.equal(sameFigureRounded('1.110M', '1.109M'), false, 'three decimals against three: a different number');
  assert.equal(sameFigureRounded('7.49M', '7.523M'), false, 'a revision is not a rounding');
  assert.equal(sameFigureRounded('7.52M', '7.523M'), true);
  assert.equal(sameFigureRounded('-1.11M', '-1.109M'), true);
  assert.equal(sameFigureRounded('189K', '189K'), false, 'same precision: nothing to sharpen');
  assert.equal(sameFigureRounded('1.1M', '1.109K'), false, 'unit differs');
  assert.equal(sameFigureRounded('n/a', '1.109M'), false);
});

test('chainPrevious: a provider\'s rounded previous becomes the release before it, at its own digits', () => {
  for (const [src, pv] of [['Fair Economy', '1.1M'], ['Finviz', '1.11M']]) {
    const a = ev('eia|2026-11-25|main', '2026-11-25', { ac: '1.109M' }), b = ev('eia|2026-12-02|main', '2026-12-02', { pv, sr: { pv: src } });
    chainPrevious([a, b]);
    assert.equal(b.pv, '1.109M'); assert.equal(b.sr.pv, 'last release');
  }
});

test('chainPrevious: a genuine revision, an official previous or a typed one is left alone', () => {
  const mk = (pv, src) => { const a = ev('a', '2026-11-25', { ac: '7.523M' }), b = ev('b', '2026-12-02', { pv, sr: { pv: src } }); chainPrevious([a, b]); return b; };
  assert.equal(mk('7.49M', 'Fair Economy').pv, '7.49M');   // revised: the provider is right
  assert.equal(mk('7.52M', 'FRED').pv, '7.52M');           // an official source is never overridden
  assert.equal(mk('7.52M', 'ref').pv, '7.52M');
  const none = ev('c', '2026-12-02'); chainPrevious([ev('d', '2026-11-25', { ac: '1.109M' }), none]); assert.equal(none.pv, '1.109M');   // the old behaviour: no previous at all
});

test('chainPrevious: Finviz\'s padded previous (1.11M shown as 1.110M) is compared without the padding digit', () => {
  const mk = (pv, src) => { const a = ev('a', '2026-11-25', { ac: '1.109M' }), b = ev('b', '2026-12-02', { pv, sr: { pv: src } }); chainPrevious([a, b]); return b.pv; };
  assert.equal(mk('1.110M', 'Finviz'), '1.109M');
  assert.equal(mk('1.110M', 'Fair Economy'), '1.110M', 'Fair Economy does not pad: 1.110M would be a real three-decimal figure, left alone');
  const c = ev('c', '2026-11-25', { ac: '3.380M' }), d = ev('d', '2026-12-02', { pv: '3.380M', sr: { pv: 'Finviz' } }); chainPrevious([c, d]); assert.equal(d.pv, '3.380M');
  const e1 = ev('e', '2026-11-25', { ac: '1.109M' }), f = ev('f', '2026-12-02', { pv: '1.150M', sr: { pv: 'Finviz' } }); chainPrevious([e1, f]); assert.equal(f.pv, '1.150M', 'a real revision stays');
});

test('end to end: Finviz 1.11M then Fair Economy 1.1M over the schedule, then the chain: 1.109M, as the release said', () => {
  const NOW = Date.parse('2026-11-29T14:50:00Z');
  const base = [ev('eia|2026-11-25|main', '2026-11-25', { ac: '1.109M', title: 'Crude Oil Inventories', imp: 3 }), ev('eia|2026-12-02|main', '2026-12-02', { title: 'Crude Oil Inventories', imp: 3 })];
  const fv = normFv([{ id: 1, t: base[1].t, title: 'Crude Oil Inventories', per: null, ac: null, fc: '-', pv: '1.11M' }], IND).map(r => ({ ...r, ac: null }));
  const fe = [{ t: base[1].t, title: 'Crude Oil Inventories', imp: 1, fc: null, pv: '1.1M', ac: null }];
  const o = overlay(base, [{ name: 'Finviz', rows: fv, noTime: true }, { name: 'Fair Economy', rows: fe }], IND, NOW);
  chainPrevious(o.events);
  const e = o.events.find(x => x.id === 'eia|2026-12-02|main');
  assert.equal(e.pv, '1.109M');
});
