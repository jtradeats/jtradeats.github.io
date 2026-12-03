// TEST ONLY, read only (plan D114: any new source is probed from the Worker before anything is built on it). GET /official-probe
// Asks, from the Worker's own address, whether two free official sources answer and how fresh they are:
//   1. Census advance durable goods (api.census.gov, dataset eits/advm3, new orders), plus the latest advance report PDF's headers (Last-Modified says when it was posted)
//   2. Treasury Fiscal Data auctions (auctions_query and upcoming_auctions): newest rows, to see the lag and whether result fields (high yield, bid-to-cover) are filled
// ?url=<https URL on api.census.gov or api.fiscaldata.treasury.gov> adds one more look (to try a new endpoint name without a deploy). Nothing is written or stored.
// With the secret CENSUS_KEY set (free key: api.census.gov/data/key_signup.html) the Census request carries it; the key is never printed.
// One run at most every 60 s (the last answer is returned in between). Remove with the route once the decision is made.
const TIMEOUT = 7000, GAP = 60000;
const HOSTS = new Set(['api.census.gov', 'api.fiscaldata.treasury.gov']);
const UA = 'market-dashboard-probe/1 (personal dashboard; read-only)';
const FD = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/';
const CENSUS = 'https://api.census.gov/data/timeseries/eits/advm3?get=cell_value,data_type_code,category_code,seasonally_adj,time_slot_id,time_slot_date,error_data&for=us:*&data_type_code=NO&seasonally_adj=yes&time_slot_id=0&time=from+2026-06';
let last = null;

async function look(name, url, opts = {}) {
  const t0 = Date.now(), o = { name, url: opts.hide ? url.replace(/&key=[^&]*/, '&key=(secret)') : url };
  if (opts.keyed != null) o.key_set = opts.keyed;
  try {
    const r = await fetch(url, { method: opts.method || 'GET', headers: { 'User-Agent': UA, Accept: 'application/json,*/*' }, signal: AbortSignal.timeout(TIMEOUT), redirect: 'follow' });
    o.status = r.status; o.ms = Date.now() - t0;
    for (const h of ['content-type', 'content-length', 'last-modified', 'age', 'date']) if (r.headers.get(h)) o[h.replace('-', '_')] = r.headers.get(h);
    if (opts.method === 'HEAD') return o;
    const body = await r.text();
    o.bytes = body.length;
    o.body = opts.sum ? opts.sum(body, o) : body.slice(0, 1500);
  } catch (e) { o.error = String(e && e.message || e).slice(0, 200); o.ms = Date.now() - t0; }
  return o;
}

// Census EITS answers [header row, ...rows]. Summarise: which months it holds and the durable goods rows, not the whole table.
function sumCensus(body) {
  let j; try { j = JSON.parse(body); } catch (_) { const t = /<title>([^<]*)<\/title>/i.exec(body); return t ? 'not JSON; page title: ' + t[1] : body.slice(0, 600); }
  if (!Array.isArray(j) || !Array.isArray(j[0])) return JSON.stringify(j).slice(0, 600);
  const H = j[0], ix = n => H.indexOf(n), rows = j.slice(1);
  const iC = ix('category_code'), iT = ix('time_slot_date'), iV = ix('cell_value');
  const months = [...new Set(rows.map(r => r[iT]))].sort();
  const cats = [...new Set(rows.map(r => r[iC]))].sort();
  const pick = rows.filter(r => /^(DGD|ADXT|ADXD)/i.test(String(r[iC]))).map(r => `${r[iC]} ${r[iT]} = ${r[iV]}`);
  return JSON.stringify({ header: H, rows: rows.length, months, categories: cats.slice(0, 60), durable_rows: pick.slice(0, 40) });
}

// Fiscal Data answers { data: [...], meta: {...} }: keep the newest rows, trimmed.
function sumFd(body) {
  let j; try { j = JSON.parse(body); } catch (_) { return body.slice(0, 600); }
  if (!j || !Array.isArray(j.data)) return JSON.stringify(j).slice(0, 800);
  return JSON.stringify({ count: j.meta && j.meta.count, rows: j.data.slice(0, 4) }).slice(0, 2500);
}

export async function officialProbe(reqUrl, env) {
  const now = Date.now();
  let extra = null;
  try { const u = new URL(new URL(reqUrl).searchParams.get('url') || ''); if (u.protocol === 'https:' && HOSTS.has(u.hostname)) extra = u.href; } catch (_) { /* none */ }
  if (!extra && last && now - last.at < GAP) return JSON.stringify({ ...last.out, cached: true, cached_age_s: Math.round((now - last.at) / 1000) }, null, 1);
  if (extra && last && now - last.at < 10000) return JSON.stringify({ error: 'wait 10 s between runs' });
  const jobs = [
    look('census_advm3_new_orders', CENSUS + (env && env.CENSUS_KEY ? '&key=' + encodeURIComponent(env.CENSUS_KEY) : ''), { sum: sumCensus, hide: env && env.CENSUS_KEY, keyed: !!(env && env.CENSUS_KEY) }),
    look('census_advance_report_pdf', 'https://www.census.gov/manufacturing/m3/adv/pdf/durgd.pdf', { method: 'HEAD' }),
    look('fiscal_auctions_newest', FD + 'auctions_query?sort=-auction_date&page[size]=4', { sum: sumFd }),
    look('fiscal_auctions_10y', FD + 'auctions_query?filter=security_term:eq:10-Year&sort=-auction_date&page[size]=3', { sum: sumFd }),
    look('fiscal_upcoming', FD + 'upcoming_auctions?sort=-auction_date&page[size]=4', { sum: sumFd }),
  ];
  if (extra) jobs.push(look('extra', extra, { sum: extra.includes('census') ? sumCensus : sumFd }));
  const out = { at: new Date(now).toISOString(), note: 'read-only probe; compare each answer with the release the agency published (Census advance durable goods: 08:30 ET on its release day)', results: await Promise.all(jobs) };
  if (!extra) last = { at: now, out };
  return JSON.stringify(out, null, 1);
}
