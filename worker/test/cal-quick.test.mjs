import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick, parseTap, quickRoute } from '../src/cal-quick.js';

const AU = '2027-01-02 Australia/Melbourne', MY = '2027-01-02 Asia/Kuala_Lumpur';
const pick = p => p && [p.cur, p.amount, p.text];

test('a Wallet tap keeps its own currency, wherever the phone is', () => {
  assert.deepEqual(pick(parseTap('Ls W Cosmetics', 'A$15.00', MY)), ['AUD', 15, 'Ls W Cosmetics']);
  assert.deepEqual(pick(parseTap('Jaya Grocer-Starling', 'RM\u00a011.55', AU)), ['MYR', 11.55, 'Jaya Grocer-Starling']);
  assert.deepEqual(pick(parseTap('Shop', 'S$6.50', AU)), ['SGD', 6.5, 'Shop']);
  assert.deepEqual(pick(parseTap('Shop', 'RM 1,204.50', AU)), ['MYR', 1204.5, 'Shop']);
  assert.deepEqual(pick(parseTap('Shop', '¥1,540', AU)), ['JPY', 1540, 'Shop']);
  assert.deepEqual(pick(parseTap('Shop', '$4.00', MY)), ['MYR', 4, 'Shop']);
});

test('a merchant name is never read as a date or a list', () => {
  for (const name of ['Sunday Market', 'Bar, Grill & Co', 'Pss-Usj 4']) {
    const p = parseTap(name, 'A$18.00', AU);
    assert.deepEqual([p.text, p.date, p.amount], [name, '2027-01-02', 18]);
  }
});

test('refunds, zero and unreadable amounts are skipped', () => {
  for (const a of ['-A$12.00', 'A$0.00', '', 'Declined', '?12']) assert.equal(parseTap('Shop', a, AU), null, a);
});

test('typed quick log reads A$, S$ and US$', () => {
  for (const [line, cur] of [['spent Shop A$15', 'AUD'], ['spent Shop S$15', 'SGD'], ['spent Shop US$15', 'USD'], ['spent Shop $15', 'AUD'], ['spent Shop RM15', 'MYR']])
    assert.deepEqual(pick(parseQuick(line, AU)[0]), [cur, 15, 'Shop'], line);
});

test('the quick log link accepts a tap', async () => {
  const saved = [];
  const DB = {prepare: sql => { let args = []; const q = {bind: (...a) => (args = a, q),
    run: async () => { if (/INSERT INTO drift_quick_items/.test(sql)) saved.push(JSON.parse(args[3])); return {}; },
    first: async () => /COUNT/.test(sql) ? {n:0} : {id:'x', who:'j'}}; return q; }};
  const url = new URL('https://x/drift/quick/' + 'a'.repeat(32));
  const post = body => quickRoute(new Request(url, {method:'POST', body:JSON.stringify(body)}), {DB}, url);
  const ok = await post({merchant:'MUJI', amount:'RM 69.00', date:AU});
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).msg, 'spend: MUJI · MYR 69.00 · 2027-01-02');
  assert.deepEqual([saved[0].who, saved[0].kind], ['j', 'spend']);
  assert.equal((await post({merchant:'MUJI', amount:'-RM 69.00', date:AU})).status, 400);
  assert.equal(saved.length, 1);
});
