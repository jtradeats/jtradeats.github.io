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
| `/finviz` | Finviz news headlines for the news card (`/finviz-test` is a diagnostic probe) |
| `/earnings` (`?day=`, `&page=`, `&debug=1`) | one US trading day of Finviz's earnings calendar |
| `/heat` (`?t=`, `&st=d1`, `&part=base`, `&fresh=1`) | Finviz heat-map layout and colours, passed through as text |
| `/gex`, `/gexpx` | gamma levels (InsiderFinance) and the spot price used with them |
| `/alerts`, `/alerts/settings`, `/alerts/prefs` | the alert list the page and the phone both read, and the control center's settings |
| `/push/setup`, `/push/subscribe`, `/push/unsubscribe`, `/push/devices`, `/push/remove`, `/push/test` | Web Push pairing (needs `PUSH_KEY`) |
| `POST /ingest`, `/tv` | TradingView alert webhook target and its status |
| `/sync` | the nightly schedule sync's state |
| `/health` | status from stored state (KV and D1): calendar, tv, validation, poller, push, earnings, official lag, wire |
| `/official-probe` | **temporary** read-only probe of Census and Fiscal Data (60 s rate limit); removed when the durable goods question is settled |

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
| `CENSUS_KEY` | read only by `/official-probe` for now; remove it if no Census series is added to `SPEC` |
| `TV_OVERLAY` (variable) | `off` stops pushed prices being used by `/market` |
| `CPU_PROBE` (variable) | optional CPU measurement switch, `<mode>@<UTC expiry>`; see `src/probe.js`. Not set normally |

`FMP_KEY` is not used: Financial Modeling Prep is not available on the free plan.

## Triggers
Five crons (the free plan's limit, all used), in `wrangler.toml` and matched by `SYNC_CRONS`, `POLL_FEEDS` and `POLL_CAL` in `src/index.js`:
- `20 9 * * *`, `30 9 * * *`, `40 9 * * *` (UTC): the nightly schedule sync, one source per run (BLS pages, Treasury, calendar-feed look-ahead).
- `* * * * *`: reads the wire every minute and stores new posts in D1; then sends phone alerts.
- `*/2 * * * *`: builds the calendar (every 2 minutes from 3 minutes before a release until 90 minutes after, every 10 minutes otherwise).

## Limits to keep in mind (Cloudflare free plan)
- 10 ms CPU per invocation is the design contract (`src/trim.js`, `src/probe.js`); no new real work goes into the two ticks.
- 50 subrequests per invocation. 1,000 KV writes a day: measured use is about 65 a day. D1 stays well inside its allowance.
- `/health` costs about eight KV reads and one D1 read.

## Tests
From `worker/`: `npm i` (installs the one dev dependency, `html-rewriter-wasm`), then `node --test test/*.test.mjs`. GitHub runs the same on every push to `worker/` (Actions, "Worker tests").

## Deploy
Cloudflare dashboard, Workers & Pages, `market-dashboard`, Settings, Build: connected to this repo, root directory `worker`, deploy command `npx wrangler deploy`. After a deploy open `/health` and expect `ok:true`, `kv:true`.

## Calendar
- `config/schedule.json`: official release dates and times (ET), one line per release. Tiers in `v`: official (omitted), `tent`, `prov`, `ref`, `rule`, `check`.
- `config/indicators.json`: kinds, rows, provider title patterns, the hand-written "what to expect" text and the dated policy backdrop (source: the Fed's statements and FRED's target-range series). Edit the backdrop when the Fed's stance changes.
- `config/results.json`: numbers typed by hand (`ac`, `fc`, `pv`, revised flag). They win over the providers. Edit on GitHub; Cloudflare redeploys. Delete a line once `/calendar?debug=1` lists it under `replaced`.
- Source ladder for a number: FRED and EIA (official, `src/official.js`) > the wire (FinancialJuice, `src/wire.js`, tagged `FJ`) > Forex Factory / Fair Economy (`src/feedpoll.js`) > Finviz (`src/fvcal.js`) > typed `results.json`; `src/ledger.js` and `src/keep.js` hold what a released row showed so it survives a provider dropping it.
- `src/official.js`: actuals from FRED series for claims, payrolls, unemployment, earnings, CPI, PPI, retail sales, core PCE, GDP, JOLTS, ADP, home sales and the Philadelphia Fed index (`SPEC` lists the rows), plus EIA crude. ISM, S&P Global, Chicago PMI, Conference Board, durable goods, Treasury auctions and the Fed decision stay typed or come from the wire or Finviz.
- When FRED later returns a number the wire filled, it confirms it (tag `FRED`) or corrects it (flag `!`, a CORRECTED alert).
- Nightly schedule sync (`src/schedule_sync.js`): the result lives in KV (`schedule:synced`) and is merged over `schedule.json` on every load; nothing is written back to the file. `/sync` shows its state.
- Tests: `node --test test/calendar.test.mjs test/schedule_sync.test.mjs test/wire.test.mjs`.

## TradingView pushes
Two Pine alerts post JSON to `/ingest` (`tv_push.pine`: futures, yields, DXY, MOVE, USDJPY, bond ETFs and week opens; `tv_push2.pine`, `"id":2`: QQQ, SPY, DIA, GLD, VXN, VIX, VIXEQ). A pushed price is used as live only while its own bar is recent, so a shut market falls back to Yahoo or Treasury by itself. `/tv` shows which symbols arrived, which were `late`, `delayed` or `rejected`. An alert keeps the script version it was created with: after editing a Pine script, delete the alert and create it again.
