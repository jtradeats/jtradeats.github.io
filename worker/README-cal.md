# Drift calendar/sync Worker

This is a separate Worker for `cal.html`. It does not change the news/market Worker (`src/index.js` and `wrangler.toml`).

## Files

- `src/cal.js` — Worker entry. Sends all `/drift/*` requests to `driftRoute`.
- `src/drift.js` — sync, calendar feed and `.ics` subscription proxy.
- `wrangler.cal.toml` — Worker name and D1 binding.
- `test/drift.test.mjs` — tests against a local SQLite adapter that acts like D1.

## Deploy in the browser (no terminal)

1. Sign in at https://dash.cloudflare.com and open **Workers & Pages**.
2. Click **Create application** (or **Create**) > **Create Worker**.
3. Name it `drift-cal` and click **Deploy**. The URL should be `https://drift-cal.jtradeats.workers.dev`.
4. Open the Worker and click **Edit code** (or **Edit Code**).
5. Select all the starter code, delete it, and paste the whole `cal-standalone.js` file from this folder.
6. Click **Deploy** (or the arrow next to it, then **Save and Deploy**).
7. Open **Bindings** (or **Settings > Bindings**) > **Add binding** > **D1 database**.
8. Set the variable name to `DB` and pick the existing `market-dashboard` database. Click **Add binding** / **Save**.
9. Open `https://drift-cal.jtradeats.workers.dev/drift/sync?head=1` in the browser.
   - `{"error":"Add a valid Drift sync key to continue."}` means the Worker and database binding work.
   - `Sync storage is not set up on the server yet.` means the `DB` binding is missing or has the wrong variable name.

## Deploy with wrangler (terminal)

From the `worker` folder:

```
npx wrangler deploy -c wrangler.cal.toml
```

The Worker URL is `https://drift-cal.jtradeats.workers.dev`. `cal.html` already uses that base URL.

The D1 binding reuses the existing `market-dashboard` database. The Worker creates its own tables with the `drift_` prefix (`drift_sync`, `drift_chunks`, `drift_revs`) on first use. To use a separate database, create one with `npx wrangler d1 create drift-cal` and replace `database_name` and `database_id` in `wrangler.cal.toml`.

## Routes

- `GET /drift/sync?head=1` — small sync head check, bearer key.
- `GET /drift/sync` — latest payload, bearer key.
- `GET /drift/sync?rev=N` — older retained payload for merging, bearer key.
- `PUT /drift/sync` — save a new revision, bearer key.
- `POST /drift/sync/delete` — delete the cloud copy, bearer key.
- `POST /drift/feed/rotate` — make a new feed token, bearer key.
- `GET /drift/calendar/<token>.ics` — private read-only calendar feed.
- `GET /drift/ics?url=<https link>` — guarded read-only proxy for calendar subscriptions.

## Test

From the `worker` folder:

```
node --test test/drift.test.mjs
```
