// 13 Dec: the policy backdrop quotes the Fed's own path words, from the statement and the latest minutes. Verbatim only, never a forecast.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGuidance, parseMinutes, parseVotes, policyBackdrop, minutesUrl } from '../src/policy.js';
import { etToMs } from '../src/schedule.js';

const STMT = `<html><body><p>Recent indicators suggest that economic activity has been expanding at a moderate pace.</p>
<p>In determining the size and timing of additional adjustments to the target range, the Committee will carefully assess incoming data and the balance of risks.</p>
<p>The Committee will continue to monitor the implications of incoming information for the economic outlook.</p>
<p>Voting for the monetary policy action were A, Chair; B.</p>
<p>Voting against this action were C, who preferred no change in the target range.</p></body></html>`;
const MINS = `<html><body><p>Minutes of the Federal Open Market Committee, October 27-28, 2026</p>
<p>Most participants judged that the target range should remain restrictive for some time.</p>
<p>A few participants noted that a further increase could be warranted if inflation did not slow.</p>
<p>The staff presented an update.</p></body></html>`;

test('parseGuidance quotes the statement\u2019s forward guidance and nothing after the vote', () => {
  const q = parseGuidance(STMT);
  assert.match(q, /^In determining the size and timing of additional adjustments/);
  assert.match(q, /will continue to monitor/);
  assert.ok(!/Voting/.test(q));
  assert.equal(parseGuidance('<html>not the statement</html>'), null);
  assert.equal(parseGuidance(''), null);
});

test('parseGuidance keeps a long sentence short and ends cleanly', () => {
  const long = '<p>In determining the size and timing of additional adjustments to the target range for the federal funds rate, the Committee will carefully assess ' + 'the incoming data, the evolving outlook and the balance of risks, '.repeat(20) + 'and then decide.</p>';
  const q = parseGuidance(long);
  assert.ok(q.length <= 301);
  assert.match(q, /\u2026$/);
});

// the statement as it is published: a short text, its tally up front, and no "extent and timing" sentence (9 Dec 2026)
const SHORT = `<html><body><p>The Federal Open Market Committee approved the following statement for release by a 12-0 vote:</p>
<p>The Committee decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent.</p>
<p>Today&rsquo;s policy action will help support a timely return of inflation to the Committee&rsquo;s 2 percent goal.</p>
<p>The Committee will deliver price stability.</p></body></html>`;

test('parseVotes reads a unanimous tally as no dissents', () => {
  assert.deepEqual(parseVotes(SHORT), { n: 0, dirs: {} });
  assert.equal(parseVotes('<html>not the statement</html>'), null);
});

test('parseGuidance falls back to the sentences that say what the Committee will do next', () => {
  const q = parseGuidance(SHORT);
  assert.match(q, /^Today's policy action will help support/);
  assert.match(q, /The Committee will deliver price stability\./);
  assert.ok(!/decided to raise/.test(q));
});

test('parseMinutes quotes where participants judged the policy path', () => {
  const q = parseMinutes(MINS);
  assert.match(q, /Most participants judged that the target range should remain restrictive/);
  assert.match(q, /A few participants noted that a further increase/);
  assert.ok(!/staff presented/.test(q));
  assert.equal(parseMinutes(STMT), null);   // a statement is not minutes
});

// the minutes as published in 2026: the first "participants" sentence about policy was about financial stability, not rates
test('parseMinutes skips a financial-stability sentence and quotes the outlook for policy', () => {
  const html = `<html><body><p>Minutes of the Federal Open Market Committee, October 27-28, 2026</p>
<p>Several participants stressed that monetary policy was not the appropriate tool to address financial stability risks directly, though a couple of participants noted that monetary policy implementation choices could influence the nonbank sector.</p>
<p>With regard to the outlook for monetary policy in the months ahead, almost all participants judged that further action to raise the target range for the federal funds rate would likely be appropriate.</p></body></html>`;
  const q = parseMinutes(html);
  assert.match(q, /^With regard to the outlook for monetary policy/);
  assert.ok(!/financial stability/.test(q));
});

test('parseMinutes gives no quote when no sentence is about rates', () => {
  const html = `<html><body><p>Minutes of the Federal Open Market Committee, October 27-28, 2026</p>
<p>Several participants stressed that monetary policy was not the appropriate tool to address financial stability risks directly.</p></body></html>`;
  assert.equal(parseMinutes(html), null);
});

test('minutesUrl points at the meeting date', () => {
  assert.equal(minutesUrl('2026-10-28'), 'https://www.federalreserve.gov/monetarypolicy/fomcminutes20261028.htm');
});

test('the backdrop adds the quotes when they exist and leaves the text alone when they do not', () => {
  const decs = [
    { k: 'fomc', r: 'dec', d: '2026-10-28', t: etToMs('2026-10-28T14:00') },
    { k: 'fomc', r: 'dec', d: '2026-12-09', t: etToMs('2026-12-09T14:00') },
  ];
  const now = etToMs('2026-11-19T12:00');
  const facts = { upper: 4, lower: 3.75, asOfObs: '2026-11-18', change: { eff: '2026-09-17', bp: 25, decision: '2026-09-16', range: '3.75-4.00%', from: '3.50-3.75%' },
    decision: { d: '2026-10-28', result: 'hold', reflected: true }, holds: ['2026-10-28'], next: '2026-12-09', checked: '2026-11-19', at: now };
  const plain = policyBackdrop(facts, decs, now, '2026-11-19', null);
  assert.ok(!/statement says|minutes say/.test(plain.text));
  const b = policyBackdrop(facts, decs, now, '2026-11-19', null, { stmt: { d: '2026-10-28', text: 'The Committee will continue to monitor.' }, mins: { d: '2026-10-28', text: 'Most participants judged that the range should remain restrictive.' } });
  assert.equal(b.text, 'The Fed raised the target range by 25 bp in September to 3.75-4.00% and held in October. The Fed statement says: \u201cThe Committee will continue to monitor.\u201d The latest minutes say: \u201cMost participants judged that the range should remain restrictive.\u201d Next decision: Wed 9 Dec.');
  assert.match(b.src, /background quoted from the Fed statement and minutes/);
});
