// Drift planner calendar/sync Worker entry (separate from the news/market Worker in src/index.js).
// Deploy this Worker with: npx wrangler deploy -c wrangler.cal.toml
import { driftRoute } from './drift.js';

export { driftRoute };

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/drift/')) return driftRoute(req, env, ctx, url);
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-ICS-ETag, X-ICS-Modified, If-None-Match, If-Modified-Since'
        }
      });
    }
    return new Response(JSON.stringify({ ok: true, service: 'drift-cal', routes: '/drift/*' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
};
