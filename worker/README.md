# Market Worker

The Cloudflare Worker behind `news.html` (https://market-dashboard.jtradeats.workers.dev). The worker name in `wrangler.toml` must stay `market-dashboard` so the URL does not change. Plan: `dashboard_plan.md`.

## Files
- `src/index.js`: the Worker (routes, the two pollers, the nightly sync). Most logic lives in the other `src/` modules.
- `config/symbols.json`: the tape's item list (labels, sources, `range` and `move` validation limits, `tv` and `tvDelay` for TradingView-pushed prices). Edit here, not in the code.
- `config/schedule.json`, `schedule_history.json`, `indicators.json`, `results.json`, `policy.json`: the calendar's data (see below).
- `test/*.test.mjs`: the test suite. Every test file must end in `.test.mjs` (the Worker tests workflow fails otherwise).

## Routes
| Route | What |
|---|---|
| `/market` | the tape: every item in `symbols.json` (Yahoo, Cboe, Treasury, with TradingView's pushed price used while it is live) |
| `/calendar` (`?debug=1`) | release schedule with forecast, previous and actual; `?debug=1` adds provider samples, `replaced`, `gaps`, the ledger and the `calendar:keep` store |
| `/feed` (`?ch=`) | the FinancialJuice wire (Telegram public preview) |
| `/curve`, `/sectors`, `/weekly` | Treasury yield curve, the 11 sector ETFs, week open against current |
| `/finviz` | Finviz news headlines for the news card |
| `/earnings` (`?day=`, `&page=`, `&debug=1`) | one US trading day of Finviz's earnings calendar |
| `/heat` (`?t=`, `&st=d1`, `&part=base`, `&fresh=1`) | Finviz heat-map layout and colours, passed through as text |
| `/gex`, `/gexpx` | gamma levels (InsiderFinance) and the spot price used with them |
| `/alerts`, `/alerts/settings`, `/alerts/prefs` | the alert list the page and the phone both read, and the control center's settings |
| `/push/setup`, `/push/subscribe`, `/push/unsubscribe`, `/push/devices`, `/push/remove`, `/push/test` | Web Push pairing (needs `PUSH_KEY`) |
| `POST /ingest`, `/tv` | TradingView alert webhook target and its status |
| `/sync` | the nightly schedule sync's state |
| `/health` | status from stored state (KV and D1): calendar, tv, validation, poller, push, earnings, official lag, wire |

`/market`, `/calendar`, `/curve`, `/feed`, `/sectors`, `/weekly`, `/heat` and `/earnings` accept `?fresh=1` (a manual refresh from the page, never from a timer).

## Secrets and variables
Set in the Cloudflare dashboard: Settings, Variables and Secrets. Secrets are never stored in the repo; `keep_vars = true` in `wrangler.toml` stops a deploy deleting dashboard-set variables.

| Name | What it switches on |
|---|---|
| `TV_SECRET` | accepts TradingView pushes at `/ingest`; the same string is the Pine scripts' `secret` input |
| `FRED_KEY` | FRED actuals for the calendar, the curve cross-check and the release-date fallback (the keyless CSV is refused from Cloudflare) |
| `BLS_CONTACT` | an email sent in the User-Agent; bls.gov returns 403 without it |
| `EIA_KEY` | EIA crude actuals (`EIA:` branch in `official.js`); without it the EIA row is skipped and the status line says so |
| `PUSH_KEY` | pairs a phone for Web Push alerts |
| `CENSUS_KEY` | no route reads it (the probe was removed 16 Dec); keep only if P8.51 adds a Census series to `SPEC` at the 23 Dec print |
| `TV_OVERLAY` (variable) | `off` stops pushed prices being used by `/market` |

`FMP_KEY` is not used: Financial Modeling Prep is not available on the free plan.

## Triggers
Three crons (of the free plan's five; two are free since the 1 Jan 2027 cron merge), in `wrangler.toml` and matched by `SYNC_CRON`/`SYNC_JOBS`, `POLL_FEEDS` and `POLL_CAL` in `src/index.js`:
- `20,30,40 9 * * *` (UTC): the nightly schedule sync, one trigger string that Cloudflare fires at 09:20, 09:30 and 09:40. The code picks the job from the run's scheduled minute: :20 reads BLS pages; :30 reads Treasury; :40 runs the calendar-feed look-ahead and the agency source (Fed FOMC, NAR, Census, BEA, ADP pages plus rolling rule lines) in the same invocation. Each run is its own invocation with its own 10 ms CPU budget; `/sync` lists the trigger and its jobs under `crons`.
- `* * * * *`: reads the wire every minute and stores new posts in D1; then sends phone alerts.
- `*/2 * * * *`: builds the calendar (every 2 minutes from 3 minutes before a release until 90 minutes after, every 10 minutes otherwise).

## Limits to keep in mind (Cloudflare free plan)
- 10 ms CPU per invocation is the design contract (`src/trim.js`); no new real work goes into the two ticks.
- 50 subrequests per invocation. 1,000 KV writes a day: measured use is about 65 a day. D1 stays well inside its allowance.
- `/health` costs about eight KV reads and one D1 read.

## Tests
From `worker/`: `npm i` (installs the one dev dependency, `html-rewriter-wasm`), then `node --test test/*.test.mjs`. GitHub runs the same on every push to `worker/` (Actions, "Worker tests").

## Deploy
Cloudflare dashboard, Workers & Pages, `market-dashboard`, Settings, Build: connected to this repo, root directory `worker`, deploy command `npx wrangler deploy`. After a deploy open `/health` and expect `ok:true`, `kv:true`.

## Calendar
- `config/schedule.json`: official release dates and times (ET), one line per release. Tiers in `v`: official (omitted), `tent`, `prov`, `ref`, `rule`, `check`.
- `config/indicators.json`: kinds, rows, provider title patterns, the hand-written "what to expect" text and the dated policy backdrop. The built backdrop refreshes itself (FRED target range, Fed statement vote and guidance, latest minutes); the file's backdrop is only the fallback.
- `config/results.json`: numbers typed by hand (`ac`, `fc`, `pv`, revised flag). They win over the providers. Edit on GitHub; Cloudflare redeploys. Delete a line once `/calendar?debug=1` lists it under `replaced`.
- Source ladder for a number: FRED and EIA (official, `src/official.js`) > the wire (FinancialJuice, `src/wire.js`, tagged `FJ`) > Forex Factory / Fair Economy (`src/feedpoll.js`) > Finviz (`src/fvcal.js`) > typed `results.json`; `src/ledger.js` and `src/keep.js` hold what a released row showed so it survives a provider dropping it.
- `src/official.js`: actuals from FRED series for claims, payrolls, unemployment, earnings, CPI, PPI, retail sales, core PCE, GDP, JOLTS, ADP, home sales and the Philadelphia Fed index (`SPEC` lists the rows), plus EIA crude. ISM, S&P Global, Chicago PMI, Conference Board, durable goods, Treasury auctions and the Fed decision stay typed or come from the wire or Finviz.
- When FRED later returns a number the wire filled, it confirms it (tag `FRED`) or corrects it (flag `!`, a CORRECTED alert).
- Nightly schedule sync (`src/schedule_sync.js`): the result lives in KV (`schedule:synced`) and is merged over `schedule.json` on every load; nothing is written back to the file. Sources: `bls` (CPI, PPI, jobs, JOLTS pages), `treasury` (announced and tentative auctions), `provider` (calendar-feed look-ahead) and `agency` (Fed FOMC decisions/minutes, NAR existing-home sales, Census retail/durable goods/new home sales, BEA GDP/PCE, ADP; plus tier-`rule` lines for EIA, claims, ISM, S&P Global, Chicago, Philly and Conference Board on a rolling 200-day horizon). `/sync` shows each source's state; a failed page keeps the last good lines and reports a warning.
- Tests: `node --test test/calendar.test.mjs test/schedule_sync.test.mjs test/schedule_agency.test.mjs test/wire.test.mjs`.

## TradingView pushes
Two Pine alerts post JSON to `/ingest` (`tv_push.pine`: futures, yields, DXY, MOVE, USDJPY, bond ETFs and week opens; `tv_push2.pine`, `"id":2`: QQQ, SPY, DIA, GLD, VXN, VIX, VIXEQ). A pushed price is used as live only while its own bar is recent, so a shut market falls back to Yahoo or Treasury by itself. `/tv` shows which symbols arrived, which were `late`, `delayed` or `rejected`. An alert keeps the script version it was created with: after editing a Pine script, delete the alert and create it again.

