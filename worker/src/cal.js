// J. planner (cal.html) sync/calendar/alerts Worker entry, served at https://cal.jtradeats.workers.dev.
// Separate from the news/market Worker in src/index.js.
// Deploy this Worker with: npx wrangler deploy -c wrangler.cal.toml
import { driftRoute, syncIdOf, bearerKey } from './drift.js';
import { alertRoute, runDueAlerts } from './cal-alert.js';
import { CalClock } from './cal-clock.js';
import { quoteRoute } from './cal-quote.js';
import { quickRoute } from './cal-quick.js';
import { widgetRoute, dropWidget } from './cal-widget.js';
import { gate } from './cal-gate.js';

export { driftRoute, alertRoute, runDueAlerts, CalClock };

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const route = async () => {
      if (url.pathname.startsWith('/drift/push/') && req.method !== 'OPTIONS') return alertRoute(req, env, ctx, url);
      if (url.pathname === '/drift/quote') return quoteRoute(req, url);
      if (url.pathname.startsWith('/drift/quick/')) return quickRoute(req, env, url, syncIdOf, bearerKey);
      if (url.pathname.startsWith('/drift/widget/')) return widgetRoute(req, env, url, syncIdOf, bearerKey);
      if (url.pathname === '/drift/sync/delete' && req.method === 'POST') await dropWidget(req, env, syncIdOf, bearerKey);
      if (url.pathname.startsWith('/drift/')) return driftRoute(req, env, ctx, url);
      if (req.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Cal-Proof, X-ICS-ETag, X-ICS-Modified, If-None-Match, If-Modified-Since'
          }
        });
      }
      return new Response(JSON.stringify({ ok: true, service: 'cal', routes: '/drift/*' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    };
    return url.pathname.startsWith('/drift/') ? gate(req, env, url, route) : route();
  },
  // Optional Cloudflare cron trigger. Not needed: the CalClock alarm sends due alerts.
  async scheduled(event, env, ctx) {
    const job = runDueAlerts(env).catch(() => null);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job); else await job;
  }
};
