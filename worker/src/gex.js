// GET /gex?t=QQQ -> InsiderFinance's gamma page for one ticker, passed through as text.
// The page carries its option rows (strike, expiry, gamma, open interest) in a __NEXT_DATA__ block of about 2.5 MB. Reading or parsing that here would use up
// the free plan's CPU limit, so the Worker only streams it on: news.html cuts the block out and does the sums (GEX per strike, walls) in the browser.
// Only the tickers listed below are fetched, so the route cannot be pointed at any other page.
export const GEX_TICKERS = ['QQQ', 'SPY', 'DIA', 'GLD'];

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const TIMEOUT_MS = 12000;   // the body is about 3 MB: allow for a slow read as well as a slow start
const EDGE_TTL = 300;       // Cloudflare may reuse one upstream copy for 5 min (open interest only changes overnight); ?fresh=1 skips it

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
    return new Response(up.body, { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': fresh ? 'no-store' : 'public, max-age=120', 'X-Server-Time': String(Date.now()) } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message) }), { status: 502, headers: json });
  }
}
