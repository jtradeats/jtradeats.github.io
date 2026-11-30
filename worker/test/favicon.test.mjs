// GET /favicon.ico (30 Nov): the Worker serves the site's icon, and its copy (src/favicon.js) is byte for byte the repo root's favicon.ico.
// Run: node --test test/favicon.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FAVICON } from '../src/favicon.js';

const tmp = mkdtempSync(join(tmpdir(), 'worker-favicon-'));
cpSync(new URL('../src', import.meta.url), join(tmp, 'src'), { recursive: true });
cpSync(new URL('../config', import.meta.url), join(tmp, 'config'), { recursive: true });
const ix = join(tmp, 'src', 'index.js');
writeFileSync(ix, readFileSync(ix, 'utf8').replace(/(import [^;\n]+ from '\.\.\/config\/[^']+\.json')/g, "$1 with { type: 'json' }"));
const { default: worker } = await import(pathToFileURL(ix).href);

test('the bytes are a real icon file with 16, 32 and 48 px images', () => {
  const v = new DataView(FAVICON.buffer, FAVICON.byteOffset, FAVICON.byteLength);
  assert.equal(v.getUint16(0, true), 0); assert.equal(v.getUint16(2, true), 1, 'type 1 = icon');
  const n = v.getUint16(4, true), sizes = [];
  for (let i = 0; i < n; i++) sizes.push(FAVICON[6 + 16 * i] || 256);
  assert.deepEqual(sizes, [16, 32, 48]);
});

test('GET /favicon.ico answers 200 with the icon, its type and a day of caching; nothing else is touched (no KV, no D1)', async () => {
  const r = await worker.fetch(new Request('https://market-dashboard.jtradeats.workers.dev/favicon.ico'), {}, { waitUntil() {} });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/x-icon');
  assert.equal(r.headers.get('Cache-Control'), 'public, max-age=86400');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), FAVICON);
});

test('the Worker icon is the same file as the site icon (repo root favicon.ico)', { skip: existsSync(new URL('../../favicon.ico', import.meta.url)) ? false : 'favicon.ico not found at the repo root' }, () => {
  const site = new Uint8Array(readFileSync(new URL('../../favicon.ico', import.meta.url)));
  assert.deepEqual(FAVICON, site, 'update src/favicon.js whenever favicon.ico changes (and the other way round)');
});
