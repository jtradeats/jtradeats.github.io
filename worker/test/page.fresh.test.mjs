// P8.11, page side: ?fresh=1 is sent only by the one manual refresh (the header refresh button), never by a timer, a tab return or a first load.
// Run: node --test test/page.fresh.test.mjs   (NEWS_DIR=<folder holding news.html> when it is not at ../../)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const dirs = [process.env.NEWS_DIR && process.env.NEWS_DIR.replace(/\/?$/, '/'), new URL('../../', import.meta.url).pathname, new URL('../../out/', import.meta.url).pathname].filter(Boolean);
const dir = dirs.find(d => existsSync(d + 'news.html')), skip = dir ? false : 'news.html not found next to the worker folder (set NEWS_DIR)';
const page = dir ? readFileSync(dir + 'news.html', 'utf8') : '';
const lines = page.split('\n');

test('every Worker route the manual refresh hits has a fresh parameter on its URL', { skip }, () => {
  for (const re of [/WORKER_URL\+\(fresh\?'\?fresh=1':''\)/, /FEED_URL\+\(fresh\?'\?fresh=1':''\)/, /CAL_URL\+\(fresh\?'\?fresh=1':''\)/, /CRV_URL\+\(fresh\?'\?fresh=1':''\)/]) assert.match(page, re, String(re));
});
test('only the header refresh passes true, and it is the only refresh button; no timer, visibility handler or first load does', { skip }, () => {
  const users = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /\b(loadMarket|feedLoad|nxtLoad|calGet|fetchMarket)\(true\)/.test(l));
  // the only function that may ask for a new build: the header refresh (there are no per-card refresh buttons any more)
  const ALLOWED = new Set(['refreshAll']);
  const enclosing = n => { for (let i = n - 1; i >= 0; i--) { const m = /^\s*(?:async\s+)?function\s+(\w+)\s*\(/.exec(lines[i]); if (m) return m[1]; } return null; };
  assert.ok(users.length >= 1, 'the header refresh passes true; found lines ' + users.map(([n]) => n));
  for (const [n, l] of users) { assert.ok(ALLOWED.has(enclosing(n)), 'line ' + n + ' is in ' + enclosing(n) + ', not a manual refresh function'); assert.ok(!/setInterval|visibilitychange|addEventListener/.test(l), 'line ' + n + ' is a timer or event handler'); }
  // and nothing on a timer or a tab return calls that function
  for (const [i, l] of lines.entries()) if (/\b(manualRefresh|cardRefresh|refreshAll)\(/.test(l) && !/function\s/.test(l)) assert.ok(!/setInterval|setTimeout|visibilitychange/.test(l), 'line ' + (i + 1) + ' calls a manual refresh from a timer or a tab return: ' + l.trim().slice(0, 100));
  for (const l of lines.filter(l => /setInterval\(/.test(l))) assert.ok(!/\b(loadMarket|feedLoad|nxtLoad|calGet|fetchMarket|fvLoad)\(true\)|fresh=1/.test(l), 'a timer sends fresh: ' + l.slice(0, 120));   // acDraw(true) is the alert toast's age redraw, not a Worker call
  assert.doesNotMatch(page, /manualRefresh|cardRefresh|data-a="r"|#mrefresh/, 'the per-card and tape refresh buttons are gone; only the header refresh stays');
  assert.match(page, /id="refreshall"/, 'the header refresh button stays');
  assert.match(page, /const jobs=\[loadMarket\(true\),nxtLoad\(true\),feedLoad\(true\)\]/);
  assert.match(page, /if\(!fresh&&window\.__MK0\)/, 'the first-load prefetch is never used for a manual refresh');
});
