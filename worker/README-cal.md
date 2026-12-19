# planner sync/calendar Worker (`cal`)

This Worker serves `cal.html` (titled **J. planner**) at `https://cal.jtradeats.workers.dev`. It does not change the news/market Worker (`src/index.js` and `wrangler.toml`).

## Files

- `src/cal.js` — Worker entry. Sends all `/drift/*` requests to `driftRoute`.
- `src/drift.js` — sync, calendar feed and `.ics` subscription proxy.
- `cal-standalone.js` — the two files above as one file, for pasting into the dashboard editor. Generated from them; edit the `src/` files first.
- `wrangler.cal.toml` — Worker name (`cal`) and D1 binding.
- `test/drift.test.mjs` — tests against a local SQLite adapter that acts like D1.

The route prefix stays `/drift/*` and the sync keys still start with `DRIFT-`, so existing keys, cloud copies and calendar feed links keep working.

## Deploy in the browser (no terminal)

1. Sign in at https://dash.cloudflare.com and open **Workers & Pages**.
2. Open the Worker named `cal` (URL `https://cal.jtradeats.workers.dev`). If it does not exist yet: **Create application** > **Create Worker**, name it `cal`, click **Deploy**.
3. Click **Edit code**.
4. Select all the code, delete it, and paste the whole `cal-standalone.js` file from this folder.
5. Click **Deploy**.
6. Open **Bindings** (or **Settings > Bindings**) > **Add binding** > **D1 database**.
7. Set the variable name to `DB` and pick the existing `market-dashboard` database. Click **Add binding** / **Save**.
8. Open `https://cal.jtradeats.workers.dev/drift/sync?head=1` in the browser.
   - `{"error":"Add a valid Drift sync key to continue."}` means the Worker and database binding work.
   - `Sync storage is not set up on the server yet.` means the `DB` binding is missing or has the wrong variable name.

## Deploy with wrangler (terminal)

From the `worker` folder:

```
npx wrangler deploy -c wrangler.cal.toml
```

The Worker name in `wrangler.cal.toml` is `cal`, which gives `https://cal.jtradeats.workers.dev`. `cal.html` already uses that base URL.

If an older Worker was deployed under a different name before, it can be deleted once `cal` answers the check in step 8. A device that synced to the old address carries on with the same key against the new one; the data is in the same D1 tables.

The D1 binding reuses the existing `market-dashboard` database. The Worker creates its own tables with the `drift_` prefix (`drift_sync`, `drift_chunks`, `drift_revs`) on first use. To use a separate database, create one with `npx wrangler d1 create planner-cal` and replace `database_name` and `database_id` in `wrangler.cal.toml`.

## Routes

- `GET /drift/sync?head=1` — small sync head check, bearer key.
- `GET /drift/sync` — latest payload, bearer key.
- `GET /drift/sync?rev=N` — older retained payload for merging, bearer key.
- `PUT /drift/sync` — save a new revision, bearer key.
- `POST /drift/sync/delete` — delete the cloud copy, bearer key.
- `POST /drift/feed/rotate` — make a new feed token, bearer key.
- `GET /drift/calendar/<token>.ics` — private read-only calendar feed (calendar name: J. planner).
- `GET /drift/ics?url=<https link>` — guarded read-only proxy for calendar subscriptions.

## Test

From the `worker` folder:

```
node --test test/drift.test.mjs
```
