// node --test worker/test/schedule_agency.test.mjs
// The agency source of the nightly schedule sync: official Fed, NAR, Census, BEA and ADP pages plus rule lines for EIA, claims and the private surveys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { audit, etToMs } from '../src/schedule.js';
import {
  ruleLines, parseFedCalendars, parseNarEhs, parseCensus, parseBea, parseAdp, runAgency, mergeSchedule,
  FED_URL, NAR_URL, CENSUS_URL, BEA_URL, ADP_URL, RULE_KINDS, lineKey,
} from '../src/schedule_sync.js';

const J = f => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url)));
const SCHED = J('schedule.json'), IND = J('indicators.json');
const NOW = etToMs('2027-01-01T09:00'), TODAY = '2027-01-01';

const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PRV = d => MON[(+d.slice(5, 7) + 10) % 12];
const RULE_KINDS_SET = new Set(RULE_KINDS);

// ---- minimal real-layout fixtures ----
function fedPanel(rows, year = 2027) {
  return `<div class="panel-heading"><h4><a>${year} FOMC Meetings</a></h4></div>` + rows.map(([m, range]) =>
    `<div class="row fomc-meeting"><div class="fomc-meeting__month"><strong>${m}</strong></div><div class="fomc-meeting__date">${range}</div><div class="fomc-meeting__minutes"></div></div>`).join('');
}
const FOMC_2027 = [['January', '26-27'], ['March', '16-17*'], ['April', '27-28'], ['June', '8-9*'], ['July', '27-28'], ['September', '14-15*'], ['October', '26-27'], ['November', '16-17*']];
const FED_HTML = `<html><body>${fedPanel([['January', '27-28']], 2026)}${fedPanel(FOMC_2027)}<div class="panel-footer">Note: A two-day meeting is scheduled for January 25-26, 2028.</div></body></html>`;

function narTable(year, rows) {
  return `<h2>${year} Statistical News Release Schedule</h2><table class="table"><tbody>` + rows.map(([day, title]) =>
    `<tr><td>${day}</td><td>${title}</td></tr>`).join('') + `</tbody></table>`;
}
const EHS_2027 = ['2027-01-12', '2027-02-10', '2027-03-09', '2027-04-12', '2027-05-11', '2027-06-08', '2027-07-12', '2027-08-10', '2027-09-09', '2027-10-12', '2027-11-09', '2027-12-09'];
const ehsDay = d => { const [y, m, day] = d.split('-').map(Number); return `Tue., ${MON[m - 1].slice(0, 3)}. ${day}`; };
const NAR_HTML = narTable(2026, [['Thu., Dec. 17', 'November Pending Home Sales Index']])
  + narTable(2027, EHS_2027.flatMap(d => [[ehsDay(d), `${MON[(+d.slice(5, 7) + 10) % 12]} Existing-Home Sales`], ['Wed., Jan. 20', 'December Pending Home Sales Index']]));

const CENSUS_DATES = {
  retail: ['2027-01-15', '2027-02-17', '2027-03-16', '2027-04-16', '2027-05-14', '2027-06-16', '2027-07-16', '2027-08-16', '2027-09-16', '2027-10-15', '2027-11-16', '2027-12-15'],
  dgo: ['2027-01-27', '2027-02-25', '2027-03-25', '2027-04-27', '2027-05-27', '2027-06-25', '2027-07-28', '2027-08-25', '2027-09-27', '2027-10-27', '2027-11-24', '2027-12-22'],
  nhs: ['2027-01-27', '2027-02-24', '2027-03-23', '2027-04-23', '2027-05-25', '2027-06-24', '2027-07-26', '2027-08-24', '2027-09-24', '2027-10-26', '2027-11-24', '2027-12-22'],
};
const CENSUS_NAME = { retail: 'Advance Monthly Sales for Retail and Food Services', dgo: "Advance Report on Durable Goods--Manufacturers' Shipments, Inventories, and Orders", nhs: 'New Residential Sales' };
const censusRow = (k, d) => { const [y, m, day] = d.split('-').map(Number); const t = k === 'nhs' ? '10:00' : '08:30'; return `<tr><td><a href="/x">${CENSUS_NAME[k]}</a></td><td sorttable_customkey="${y}${String(m).padStart(2, '0')}${String(day).padStart(2, '0')}${t.replace(':', '')}">${MON[m - 1]} ${day}, ${y}</td><td>${t === '08:30' ? '8:30 AM' : '10:00 AM'}</td><td>${MON[(m + 10) % 12]} ${y}</td></tr>`; };
const CENSUS_HTML = `<html><table>${Object.entries(CENSUS_DATES).flatMap(([k, ds]) => ds.map(d => censusRow(k, d))).join('')}</table></html>`;

const BEA_DATES = ['2027-01-28', '2027-02-25', '2027-03-31', '2027-04-29', '2027-05-27', '2027-06-25', '2027-07-29', '2027-08-25', '2027-09-30', '2027-10-28', '2027-11-24', '2027-12-22'];
const BEA_JSON = JSON.stringify({
  'Gross Domestic Product': { release_dates: ['2026-12-23T13:30:00+00:00', ...BEA_DATES.map(d => `${d}T13:30:00+00:00`)] },
  'Personal Income and Outlays': { release_dates: ['2026-12-23T13:30:00+00:00', ...BEA_DATES.map(d => `${d}T13:30:00+00:00`)] },
});
const ADP_DATES = ['2027-01-06', '2027-02-03', '2027-03-03', '2027-03-31', '2027-05-05', '2027-06-03', '2027-06-30', '2027-08-04', '2027-09-01', '2027-10-06', '2027-11-03', '2027-12-01'];
const ADP_JSON = JSON.stringify({ futureReports: [...ADP_DATES.map(d => { const [y, m, day] = d.split('-').map(Number); return { reportDate: `${MON[m - 1]} ${String(day).padStart(2, '0')}, ${y}` }; }), { reportDate: '' }, { reportDate: 'Upcoming reports (weekly NER pulse):' }, { reportDate: 'January 12, 2027' }] });

const PAGES = { [FED_URL]: FED_HTML, [NAR_URL]: NAR_HTML, [CENSUS_URL]: CENSUS_HTML, [BEA_URL]: BEA_JSON, [ADP_URL]: ADP_JSON };
const fakeGet = (map = PAGES) => async url => { if (Object.hasOwn(map, url)) { const v = map[url]; if (v instanceof Error) throw v; return v; } throw new Error('HTTP 404 from fake'); };
const recOf = agency => ({ v: 1, at: NOW, src: { agency } });

// ================= rules =================
test('rules: EIA holiday shifts, claims holiday weeks, and the private-survey patterns', () => {
  const { lines, rejected } = ruleLines(IND, NOW);
  assert.equal(rejected.length, 0);
  const at = (k, d) => lines.find(l => l.k === k && l.d === d);
  assert.deepEqual([at('eia', '2027-01-21').t, at('eia', '2027-01-21').v], ['12:00', 'rule']);
  assert.equal(at('eia', '2027-01-20'), undefined, 'MLK week moves Wednesday to Thursday');
  assert.equal(at('eia', '2027-07-08').t, '12:00', 'Independence Day observed Monday moves EIA');
  assert.deepEqual([at('ism_m', '2027-01-05').d, at('ism_s', '2027-01-07').d, at('ism_s', '2027-04-05').d], ['2027-01-05', '2027-01-07', '2027-04-05']);
  assert.equal(at('spg_f', '2027-01-22').t, '09:45');
  assert.equal(at('spg_f', '2027-02-23').d, '2027-02-23');
  assert.equal(at('cb', '2027-01-26').t, '10:00');
  assert.equal(at('philly', '2027-01-21').t, '08:30');
  assert.equal(at('chi', '2027-01-29').t, '09:45');
  const late = ruleLines(IND, etToMs('2027-11-01T09:00')).lines;
  const atLate = (k, d) => late.find(l => l.k === k && l.d === d);
  assert.equal(atLate('eia', '2027-11-10').t, '10:30', 'Veterans Day is Thursday, so the Wednesday release is normal');
  assert.equal(atLate('claims', '2027-11-10').t, '08:30', 'claims move to Wednesday when Thursday is Veterans Day');
  assert.equal(atLate('claims', '2027-11-11'), undefined);
  assert.equal(atLate('claims', '2027-12-30').t, '08:30');
  assert.equal(atLate('spg_f', '2027-12-16').d, '2027-12-16');
  assert.equal(atLate('cb', '2027-12-28').t, '10:00');
  assert.equal(atLate('chi', '2027-12-30').d, '2027-12-30', 'Chicago is one business day earlier in December');
  assert.equal(atLate('eia', '2028-01-20').t, '12:00', 'the rolling horizon already covers 2028');
  assert.ok(late.some(l => l.k === 'chi' && l.d.startsWith('2028-')), 'rules extend beyond 2027');
});

test('rules: a merged schedule has future lines for every rule kind beyond 2027, and past rule lines stay', () => {
  // simulate the overlay accumulated night by night through 2027: each run keeps passed lines and adds the rolling horizon
  const byKind = Object.fromEntries(RULE_KINDS.map(k => [k, { lines: [], seen: [] }]));
  for (let m = 0; m < 12; m++) {
    const when = etToMs(`2027-${String(m + 1).padStart(2, '0')}-01T09:00`), day = `2027-${String(m + 1).padStart(2, '0')}-01`;
    for (const k of RULE_KINDS) {
      const fresh = ruleLines(IND, when).lines.filter(l => l.k === k), seen = new Set(fresh.map(l => lineKey(l, IND)));
      for (const l of byKind[k].lines) if (l.d < day) { const key = lineKey(l, IND); if (!seen.has(key)) { seen.add(key); fresh.push(l); } }
      byKind[k] = { at: when, ok: true, lines: fresh, seen: [...seen], rejected: [], prune: null, via: 'rule' };
    }
  }
  const lateNow = etToMs('2027-12-01T09:00');
  const a = { at: lateNow, day: '2027-12-01', ok: true, err: null, k: byKind };
  const m = mergeSchedule(SCHED, recOf(a), IND, '2027-12-01');
  for (const k of RULE_KINDS) assert.ok(m.releases.some(r => r.k === k && r.d > '2027-12-31'), `${k} has 2028 lines`);
  assert.ok(m.releases.some(r => r.k === 'spg_f' && r.d === '2027-06-23'), 'a passed generated line is kept');
  const a2 = audit({ ...SCHED, releases: m.releases, checked: m.checked }, IND, etToMs('2028-01-15T09:00'));
  assert.deepEqual(a2.issues.filter(i => i.lvl === 'error' && RULE_KINDS_SET.has(i.k) && i.code !== 'stale'), []);
});

// ================= official parsers =================
test('Fed calendar: meeting decisions and the three-week minutes dates, including the note for a future year', () => {
  const rows = parseFedCalendars(FED_HTML, TODAY);
  assert.equal(rows.filter(r => r.k === 'fomc').length, 9);
  assert.equal(rows.filter(r => r.k === 'minutes').length, 9);
  assert.deepEqual(rows.find(r => r.k === 'fomc' && r.d === '2027-01-27'), { d: '2027-01-27', t: '14:00', k: 'fomc' });
  assert.deepEqual(rows.find(r => r.k === 'minutes' && r.d === '2027-02-17'), { d: '2027-02-17', t: '14:00', k: 'minutes' });
  assert.ok(rows.some(r => r.k === 'fomc' && r.d === '2028-01-26'));
  assert.ok(rows.some(r => r.k === 'minutes' && r.d === '2028-02-16'));
  assert.deepEqual(parseFedCalendars('<html>nothing here</html>', TODAY), [], 'a layout change gives zero rows, not invented dates');
});

test('NAR schedule: existing-home-sales rows with period, including full month names June and July', () => {
  const rows = parseNarEhs(NAR_HTML, TODAY);
  assert.equal(rows.length, 12);
  assert.deepEqual(rows[0], { d: '2027-01-12', t: '10:00', k: 'ehs', p: 'Dec' });
  assert.deepEqual(rows.find(r => r.d === '2027-06-08'), { d: '2027-06-08', t: '10:00', k: 'ehs', p: 'May' });
  assert.deepEqual(rows.find(r => r.d === '2027-07-12'), { d: '2027-07-12', t: '10:00', k: 'ehs', p: 'Jun' });
  assert.deepEqual(parseNarEhs('<html>changed layout</html>', TODAY), []);
});

test('Census list view: retail, durable goods and new home sales with sorttable date and time', () => {
  const rows = parseCensus(CENSUS_HTML, TODAY);
  assert.equal(rows.length, 36);
  assert.deepEqual(rows.find(r => r.k === 'retail'), { d: '2027-01-15', t: '08:30', k: 'retail' });
  assert.deepEqual(rows.find(r => r.k === 'dgo' && r.d === '2027-12-22'), { d: '2027-12-22', t: '08:30', k: 'dgo' });
  assert.deepEqual(rows.find(r => r.k === 'nhs' && r.d === '2027-01-27'), { d: '2027-01-27', t: '10:00', k: 'nhs' });
  assert.deepEqual(parseCensus('<table><tr><td>Something else</td></tr></table>', TODAY), []);
});

test('BEA and ADP JSON: future dates only, and ADP stops before the weekly NER pulse', () => {
  const bea = parseBea(BEA_JSON, TODAY);
  assert.equal(bea.filter(r => r.k === 'gdp').length, 12);
  assert.equal(bea.filter(r => r.k === 'pce').length, 12);
  assert.deepEqual(bea[0], { d: '2027-01-28', t: '08:30', k: 'gdp' });
  const adp = parseAdp(ADP_JSON, TODAY);
  assert.equal(adp.length, 12, 'the weekly pulse dates are not monthly ADP releases');
  assert.deepEqual(adp[0], { d: '2027-01-06', t: '08:15', k: 'adp' });
  assert.deepEqual(adp[adp.length - 1], { d: '2027-12-01', t: '08:15', k: 'adp' });
  assert.deepEqual(parseBea('not json', TODAY), []); assert.deepEqual(parseAdp('{}', TODAY), []);
});

// ================= full agency run =================
test('runAgency: official pages fill the monthly kinds, rules fill the rest, and the merged audit has no agency error', async () => {
  const a = await runAgency({ get: fakeGet(), IND, now: NOW, prev: null });
  assert.ok(a.ok); assert.equal(a.err, null);
  assert.equal(a.k.ehs.n, 12); assert.equal(a.k.retail.n, 12); assert.equal(a.k.gdp.n, 12); assert.equal(a.k.adp.n, 12);
  assert.equal(a.k.ehs.via, 'agency'); assert.equal(a.k.eia.via, 'rule'); assert.equal(a.k.eia.lines[0].v, 'rule');
  const m = mergeSchedule(SCHED, recOf(a), IND, TODAY);
  assert.equal(m.stats.removed, 0);
  const aud = audit({ ...SCHED, releases: m.releases, checked: m.checked }, IND, NOW);
  const agencyErrors = aud.issues.filter(i => i.lvl === 'error' && (i.k in a.k));
  assert.deepEqual(agencyErrors, []);
  assert.ok(m.releases.some(r => r.k === 'ism_m' && r.d === '2027-01-05'), 'the rule corrects the January ISM manufacturing date');
  assert.ok(m.releases.some(r => r.k === 'adp' && r.d === '2027-03-31' && r.p === 'Mar'), 'ADP keeps its same-month March report');
  assert.ok(m.releases.some(r => r.k === 'ehs' && r.d === '2027-12-09' && r.p === 'Nov'));
  assert.equal(a.checked, undefined);
});

test('runAgency: a broken page keeps the last good lines, reports the failure, and rules still extend', async () => {
  const good = await runAgency({ get: fakeGet(), IND, now: NOW, prev: null });
  const prev = { k: good.k, at: NOW, day: TODAY, ok: true };
  const bad = await runAgency({ get: fakeGet({ [NAR_URL]: '<html>Access Denied</html>', [FED_URL]: new Error('HTTP 403 from www.federalreserve.gov') }), IND, now: NOW + 864e5, prev });
  assert.equal(bad.ok, true, 'the working readers and rules still produce lines');
  assert.match(bad.err, /Fed FOMC calendar: HTTP 403/);
  assert.match(bad.err, /NAR schedule: no future rows found/);
  assert.equal(bad.k.ehs.ok, false); assert.equal(bad.k.ehs.lines.length, 12, 'last good NAR lines stay');
  assert.equal(bad.k.fomc.ok, false); assert.equal(bad.k.fomc.lines.length, good.k.fomc.lines.length);
  assert.equal(bad.k.eia.ok, true);
  const m = mergeSchedule(SCHED, recOf(bad), IND, TODAY);
  assert.ok(m.releases.some(r => r.k === 'ehs' && r.d === '2027-01-12'), 'the last good official date is still used');
});

// ================= cron integration =================
test('the merged nightly trigger picks its job from the scheduled minute (:20 bls, :30 treasury, :40 provider and agency)', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'worker-agency-'));
  cpSync(new URL('../src', import.meta.url), join(tmp, 'src'), { recursive: true });
  cpSync(new URL('../config', import.meta.url), join(tmp, 'config'), { recursive: true });
  const ix = join(tmp, 'src', 'index.js');
  writeFileSync(ix, readFileSync(ix, 'utf8').replace(/(import [^;\n]+ from '\.\.\/config\/[^']+\.json')/g, "$1 with { type: 'json' }"));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async u => {
    u = String(u.url || u);
    if (Object.hasOwn(PAGES, u)) return new Response(PAGES[u], { status: 200 });
    if (/nfs\.faireconomy\.media/.test(u)) return new Response('[]', { status: 200 });
    return new Response('nope', { status: 404 });
  };
  try {
    const { default: w } = await import(pathToFileURL(ix).href);
    const pending = [];
    const CRON = '20,30,40 9 * * *', at = hh => Date.parse(`2027-01-01T09:${hh}:00Z`);
    const state = async () => (await (await w.fetch(new Request('https://x.workers.dev/sync'), {}, { waitUntil() {} })).json());
    const run = async hh => { await w.scheduled({ cron: CRON, scheduledTime: at(hh) }, {}, { waitUntil: p => pending.push(p) }); await Promise.all(pending); pending.length = 0; };
    await run('40');
    let j = await state();
    assert.equal(j.crons.trigger, CRON, '/sync reports the merged trigger');
    assert.deepEqual(j.crons.jobs['40'], ['provider', 'agency']);
    assert.ok(j.sources.provider, 'provider source ran');
    assert.ok(j.sources.agency, 'agency source ran');
    assert.equal(j.sources.agency.ok, true);
    assert.equal(j.sources.agency.kinds.eia.n > 0, true);
    assert.equal(j.sources.agency.kinds.ehs.ok, true);
    assert.equal(j.sources.bls, undefined, 'the :40 run does not run the bls source');
    assert.equal(j.sources.treasury, undefined, 'the :40 run does not run the treasury source');
    await run('20');
    await run('30');
    j = await state();
    assert.ok(j.sources.bls, 'the :20 run ran the bls source');
    assert.ok(j.sources.treasury, 'the :30 run ran the treasury source');
    const before = JSON.stringify(j.sources.agency);
    await run('25');
    j = await state();
    assert.equal(JSON.stringify(j.sources.agency), before, 'a minute outside 20, 30 and 40 runs no sync source');
  } finally { globalThis.fetch = realFetch; }
});
