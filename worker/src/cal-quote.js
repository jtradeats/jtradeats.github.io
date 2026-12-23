// Price lookup for the money tab. Only symbols arrive here, never quantities.
export async function quoteRoute(req, url) {
  const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
  const syms = (url.searchParams.get('s') || '').split(',').filter(s => /^[A-Z0-9.\-]{1,15}$/.test(s)).slice(0, 20);
  const quotes = {};
  await Promise.all(syms.map(async s => {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?range=1d&interval=1d`, { headers: { 'user-agent': 'Mozilla/5.0' }, cf: { cacheTtl: 300 } });
      const m = (await r.json()).chart.result[0].meta;
      if (m.regularMarketPrice > 0) quotes[s] = { p: m.regularMarketPrice, c: m.currency, n: m.shortName || s };
    } catch (e) {}
  }));
  return new Response(JSON.stringify({ quotes }), { headers: head });
}
