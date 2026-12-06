// GET /gex?t=QQQ -> InsiderFinance's gamma page for one ticker, passed through as text.
// The page carries its option rows (strike, expiry, gamma, open interest) in a __NEXT_DATA__ block of about 2.5 MB. Reading or parsing that here would use up
// the free plan's CPU limit, so the Worker only streams it on: news.html cuts the block out and does the sums (GEX per strike, walls) in the browser.
// Only the tickers listed below are fetched, so the route cannot be pointed at any other page.
// GET /gexpx -> {"QQQ":{"p":666.26,"t":ms},...}: the four tickers' official regular-session price (the last close once the market has shut), from Yahoo's chart endpoint.
// InsiderFinance's own spot is a few cents off the official close, so the card draws this one.
// (4 Dec) While the second TradingView alert (tv_push2.pine) is pushing and the ticker's own 1-minute bar is recent, its price is used instead, so the spot line matches
// the TradingView chart; Yahoo stays the fallback (market shut, push missing or late). Each ticker says which it used: src "tradingview" or "yahoo".
import { tvLive } from './tv.js';
export const GEX_TICKERS = ['QQQ', 'SPY', 'DIA', 'GLD'];

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const TIMEOUT_MS = 12000;   // the body is about 3 MB: allow for a slow read as well as a slow start
const EDGE_TTL = 45;        // Cloudflare may reuse one upstream copy for 45 s, so one visitor's refresh serves the others but adds almost no lag to the site's own 10 min; ?fresh=1 skips it

export async function gexRoute(req, { cors, json, fresh }) {
  const t = (new URL(req.url).searchParams.get('t') || '').toUpperCase();
  if (!GEX_TICKERS.includes(t)) return new Response(JSON.stringify({ error: 'ticker not offered', offered: GEX_TICKERS }), { status: 400, headers: json });
  try {
    const up = await fetch('https://www.insiderfinance.io/gamma-exposure/' + t, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      cf: fresh ? { cacheTtl: 0 } : { cacheTtl: EDGE_TTL, cacheEverything: true },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!up.ok) return new Response(JSON.stringify({ error: 'upstream ' + up.status }), { status: 502, headers: json });   // 403 or 503 here = a bot check; 404 = no page for that ticker
    return new Response(up.body, { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': fresh ? 'no-store' : 'public, max-age=30', 'X-Server-Time': String(Date.now()) } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message) }), { status: 502, headers: json });
  }
}

export async function gexPxRoute(req, { cors, json, fresh, tv = null }) {
  const out = {}, now = Date.now();
  await Promise.all(GEX_TICKERS.map(async t => {
    const live = tvLive(tv, t, now);
    if (live && live.p > 0) { out[t] = { p: +Number(live.p).toFixed(4), t: live.t || null, src: 'tradingview', live: true }; return; }
    for (const host of ['query1', 'query2']) {
      try {
        const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${t}?range=1d&interval=1d`, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          cf: fresh ? { cacheTtl: 0 } : { cacheTtl: 30, cacheEverything: true },
          signal: AbortSignal.timeout(6000),
        });
        if (!r.ok) continue;
        const m = (await r.json()).chart.result[0].meta, p = Number(m.regularMarketPrice);
        if (p > 0) { out[t] = { p: +p.toFixed(4), t: m.regularMarketTime ? m.regularMarketTime * 1000 : null, src: 'yahoo' }; return; }
      } catch (e) { /* try the other host; a ticker that fails is left out and the card keeps the page's own spot */ }
    }
  }));
  return new Response(JSON.stringify(out), { headers: { ...json, 'Cache-Control': fresh ? 'no-store' : 'public, max-age=15', 'X-Server-Time': String(Date.now()) } });
}
