# J. planner (cal.html) — project plan and record

Last updated: 29 Dec 2026 (round 44; open items are in section 9). **Read section 0 before changing anything.**
Page title: `planner`. Header: a small, light **J.** with a larger bold serif **planner** (lowercase) beneath it. File name: `cal.html`.
Live address of its worker: `https://cal.jtradeats.workers.dev`

This file records what the planner is for, what was built, the design rules, and every file that belongs to it. It sits next to the dashboard project because both share the same `worker/` folder, so the shared parts are marked clearly in section 8.

---

## 0. Standing rules (these take precedence)

### 0.1 How to use this section
1. Read it before every change. It wins over the history below, over older notes and over your own defaults.
2. This planner is **one artifact**. A change to something that appears on more than one tab is made on **every** tab, in the same round, without being asked.
3. Reuse the shared function or style. Do not write a second version for one tab.
4. New features follow these rules from the first build.
5. If a request conflicts with a rule, say so and ask before building. If the owner changes a rule, edit this section in the same change.
6. A later round must not undo an earlier rule. Run the checklist in 0.7 before handing over.

### 0.2 One set of habits
- **Data:** each thing (habit, habit tick, entry, calendar, profile mark, setting) is stored once and read by every tab. No tab keeps its own copy. A habit added or ticked anywhere shows the same everywhere. Each profile has one habit list, shared by all its tabs.
- **Behaviour:** the same control looks, sits and responds the same way on every tab. The same gesture does the same thing.

### 0.3 Layout and controls
- Thin, comfortable, even spacing from the one scale (`--sp1..4`). No empty rows or gaps that look as if something is missing.
- Add is an icon-only **+** at the right of the card header, and it opens a popup. No inline add boxes.
- Planner goals card (28 Dec 2026, asked by the owner): no header, rings only, with a + ring last that adds a goal. Rings are neutral until picked, then take the goal colour. The goal summary card has a painted walker whose place on the path is the progress.
- Phone popups (28 Dec 2026, asked by the owner): mid-screen, moving to the top while typing, never a bottom sheet. Fields are 16px or larger so nothing zooms. The picked goal has no box behind it.
- Character animation (28 Dec 2026, asked by the owner): people and animals in the month pictures are their own layers with joints (helpers jt, actor, birdRig, batRig), never painted flat into the background. No box behind the goal rings. A zoomed popup keeps its title bar on screen.
- Art style (28 Dec 2026, asked by the owner): modern 2.5D. New shapes get their light from volume(); looping poses go through flow() splines. Improve what moves rather than adding movement.
- Computers (28 Dec 2026, asked by the owner): the tabs float at the bottom as glass, as on phones, and the header is glass on its own layer (a blur on .topwrap itself would trap the fixed tabs).
- Picture size (28 Dec 2026, asked by the owner): the frame keeps its fixed height. Background scenery may be cropped; characters may not. Side characters come from flank(m) as .sp.edge, anchored to the frame edges. Fix a cut figure by moving it, never by removing it.
- Icon buttons, with as little text as possible. No hint or filler sentences.
- An action whose icon reads at a glance (undo, delete, copy, refresh, download, upload, link, cancel, confirm) is icon only, never icon plus word. This includes the navigation and confirmation boxes. Words stay where an icon would be a guess (Create sync key, Join with key, Set passphrase) and on choices such as day / week / month (round 36). Every icon button keeps an `aria-label`.
- Every popup keeps its title bar in view while its contents scroll.
- A delete icon that needs a second tap widens from the icon to show the question (`growSure`).
- A goal from an older planner copy (its id starts `old-`) opens the Page layout sheet; that sheet now carries the delete icon, so such a goal can be removed.
- One dropdown list everywhere. On touch screens the phone's own picker is shut off, so it never opens on top.
- Number fields open the number pad. Fields that can go below zero (`data-signed`) keep the keyboard with a minus key.
- Wallet, money, planner, calendar day view, habits and to-do: a double tap on a card header folds or opens the card, remembered on the device (round 32; planner added in round 38, the last three in round 40).
- Calendar day view, habits and to-do open with the same summary card as a planner goal, one colour per tab (day blue, habits sage, to-do lavender). They have no eye, as they show no money figure. Habits are ticked on ring tiles (day view, the month view's picked day, the habits tab's today card) and on each habit's month grid (round 40, asked by the owner).
- Money (net worth) shows every account in every currency, never filtered by currency. One swipeable card per group: the ring of accounts first, then one slide per account. Accounts run A to Z; fixed deposits by maturity date, undated last (round 38, asked by the owner). Fixed deposits maturing on the same date share one group (round 39, asked by the owner). 26 Dec 2026: the fixed deposits card keeps the swipe cards (the ring first, then one card per maturity date). Inside a card, deposits that share a rate share one row, and a shared rate is named once in the header; cards with more than one rate row lay the rows in two columns. This halves a card of many deposits. A merged row opens with a tap and lists each deposit as its own line, so every deposit in the row can be opened and edited (26 Dec 2026, asked by the owner).
- Weekend dates are one bright red (`#FF3B30`) in both modes, in the month grid, the mini calendar and the Scriptable calendar widget (26 Dec 2026, asked by the owner). Today keeps its jade pill.
- The month view has one painted, moving picture per month above the grid, with its own colours in light and dark. The calendar day card is a seascape that follows the sun: sunrise, day, sunset and night, with no clock, hour labels, event dots or time-of-day wording (round 44, asked by the owner). The planner tab rule below is unchanged.
- Planner has no sun or moon art (round 38, asked by the owner). Each kind of goal has its own layout, chosen from the goal's shape, never from its name.
- Currency pills show the currency only, with no dot. The selected pill looks like every other pill (soft fill, thin edge, coloured label) in that currency's colour, the same one as the card below, on wallet and money. A yellow, gold or pale header colour is shown as picked, with dark text, never darkened into brown or olive (round 44, asked by the owner). It is changed with the palette icon on that card and is never fixed (round 43, asked by the owner). The Home Screen widgets still use their own fixed currency colours.
- Goal tiles at the top of the planner are the ring and icon only, with no name or percentage (round 42, asked by the owner). Both are in the tile's screen-reader label and on the goal card below.
- Day view week strip: yellow means today and nothing else; the inner ring is the day being viewed. No ticked-day tint and no red dot (round 42, asked by the owner). A selection ring stays inside its own tile.
- Money has a **forex** section (section id `xfx`, so a device on an older page keeps its items). Any currency the rate feed prices can be added; it converts to the currency chosen under "total in" (round 42).
- The eye beside the big figure hides the figures of the tab it sits on, and only that tab: each money currency (AUD, MYR, USD) and each page has its own switch (`cal_hidefig` holds a list such as `["money:USD"]`). It hides amounts plus percentages and quantities on money. Format money through `money()`, `compactMoney()` or `fmtNum()`. Calendar files and alerts keep real amounts.
- Every confirmation box: 20px around and between the question and two equal-width buttons.
- One close button per popup. Confirmations are in the page, never system alerts. Delete in a popup asks first; swipe or × deletes at once with undo.
- Every delete shows a message with the undo icon. That icon only ever reverses the change it was shown for: the message goes away as soon as anything else changes.
- Dated items are added through the popup.
- Every colour picker includes the colour wheel (`colourPickerHTML`), for both add and edit.
- Lists the person orders themselves (calendars) can be dragged.

- Alerts: three master timings (at time, 15 min, day before). 1 and 2 share one on/off switch per kind and calendar; 3 has its own. Each of the three can be Off (round 42). Two collapsible sections, saved as the default with the header tick. An entry follows these ("Default") unless it sets its own.
- **Glass and motion (round 46, from the owner liking Liquid Glass).** Glass is only for what floats over the page: the phone tab bar, menus, lists, messages, popup title bars, the edit sheet's bottom bar and the chart value bubble. Cards stay solid, and the top header stays solid (round 6). On phones the tab bar floats at the bottom and tucks in while scrolling down. Tabs and segmented controls can be pressed and slid, then released to choose. Charts show a value when pressed or slid across. All motion respects reduced motion; glass turns solid with reduced transparency or higher contrast.
- The one-row goal tiles apply to your own goals only; the starter list keeps its grid with names.

### 0.4 Calendar, dates and sync
- Month grid spacing follows Apple Calendar: date, lunar day under it, red line under the first day of a lunar month, a clear gap, events, space at the bottom of the row.
- **No** busy-day background tint, in the month grid or the planner year view. The month calendar on a goal page is different (round 25, asked by the owner; a full year grid until round 38): a day fills only when something was done towards that goal, never for how busy the day is.
- Calendar tab: no year stepper (removed round 29, asked by the owner). The header year pill is hidden there. Tapping the date label jumps to today. Planner has no lone "today" row. No tab has a separate "today" button: tapping the month or date (calendar, habits, wallet, vision) jumps to today.
- The period bar (arrows, date, day / week / month) is part of the sticky header, on every tab that has one, so it is reachable at any scroll position. Changing view or date from the calendar bar starts at the top (week by days on phones still opens on today).
- Week by days on desktop is a 4 x 2 grid: a tasks & reminders card (tasks, reminders, bills, income, goal actions, grouped by day), then Sun to Tue; Wed to Sat below. Day cards hold events only. Phone week view keeps one card per day with its tick items first. Hours view is unchanged.
- Morning and evening routines start unticked each day, including on a page left open overnight. They do not count towards habits.
- Money tab icon is the money bag (`moneybag`). The line-chart icon (`money`) is unused and kept for a future investment tab.
- Year lists run to 2099.
- Sync status is a dot and the italic "last synced" time, with no "Synced" heading; in the Sync popup it sits under the title, and a box appears only when something needs attention. The dot turns red when sync or a calendar fails. Offline alone stays amber.

### 0.5 Swipe and assign
- Swipe right on a task or event row shows only the assign icon. A full swipe marks done; with nothing to tick it opens the assign menu.
- Grocery is shared and never assigned. Each row shows who added it; swipe right marks done.
- Swipe left follows the person's swipe settings.
- Calendar rows: delete on the right side, archive (or restore) on the left, icons only.
- The assign menu opens upwards when there is no room below. It offers J and W. **Unassigned means everyone**; choosing both is the same.
- Each person shows as their initial, or a symbol or emoji chosen in Profile.
- Edit sheet: "Assign to" sits above a fixed bar holding "Goal action" and "Show in reminders". The goal list shows only when "Goal action" is ticked.
- Subscribed events are not assigned; they stay with whoever subscribed.

### 0.6 Money categories
- Spending (things bought), most to least common: 🛒 Groceries, 🍽️ Dining, 🚕 Transportation, 🛍️ Shopping, 🏡 House (vacuum, cleaning and other things bought for the home; added 29 Dec 2026), 🛁 Personal Care, 💊 Health, 🎡 Fun, 💪🏻 Fitness, 💐 Gifts, ✈️ Travel, Other.
- Bills (things billed: memberships, hospital bills): 🏡 Housing, 🔌 Utilities, 🎵 Subscriptions, ⛑️ Insurance, ⛽️ Gas, 🏋🏻 Fitness, 🏥 Health, 🏛️ Council tax, Other.
- Health and Fitness appear in both on purpose. They are never merged or added together.
- Old spending saved as Bills or Business keeps its label; neither is offered for new spending.

### 0.7 Checklist before handing over
- Is the change applied on every tab that has this element (planner, calendar, to-do, habits, money, vision, popups)?
- Does it work on phone and desktop, in light and dark, for J and W?
- Are sections 0 and 3 still true?
- Say plainly what was not tested.

---

## 1. Intention

- One personal planner page that matches the other three pages in the repo (`index.html`, `live.html`, `news.html`): minimalist, calm, one file, works offline, same theme switch.
- It replaces the first `cal.html` ("Drift"), which felt cluttered, off-palette and not minimalist.
- It should plan a whole life, not only a calendar: dates, to-dos, habits, routines, money, goals and a vision board, all in one place and all reading from the same data.
- Anything with a date must appear on the calendar and be tickable as done, wherever it is added from.
- It should look finished and a bit playful (line-art landscapes, a sun, a hiker), not like a plain grid. From round 38 the planner has no sun, summit or hiker.
- Data stays in the browser first. Cloud sync through the worker is optional.

## 2. Context

- **Repo pages:** `index.html`, `live.html`, `news.html` (market dashboard side) and `cal.html` (planner). The dashboard pages were only read for style and behaviour. They were not changed.
- **Shared with the other pages:** the theme key `wss_theme` (default dark) and the layout key `wss_viewmode`, so switching theme on one page carries over.
- **Worker:** the planner has its own Worker (`cal`) that lives in the same `worker/` folder as the dashboard Worker and uses the same D1 database (see section 8).
- **Inspiration material supplied:**
  - `Daymark_2027_Planner_Reel_-_Consolidated.md`: breakdown of a planner reel (year, month, vision board and goal tabs; contour-line mountains, sun on an orbit, hiker with a % marker, a scene per month, 365-day timeline, serif display type plus small sans labels).
  - `drift_complete_colour_palette.md`: the colour palette (section 5 below).
  - A 19-image WhatsApp folder: the Daymark reel frames. Used for the art, the month scenes, the week view and the month flip.
  - An 11-image Project folder: the "Life Planner" reel. Used for plan (day/week by days or hours), habits, routines, money, your year and goals.
  - `news.html`: how its favicon is done (PNG with real transparency, swapped for the theme).
  - A screenshot of the original Drift top bar, which the user wanted kept.
- **Not inferred from the reels:** the reels show screens only. The code, data model and sync were written here, not copied.

## 3. What was done

### Round 1: restyle
- Restyled `cal.html` to match the other pages, using the Drift palette.
- Favicon: calendar glyph only (no circle), green, fully transparent, same method as `news.html`. Embedded as a data URI so the file still works from disk.
- Renamed to **planner**, with a "J." brand line above the heading.
- Checked then: 29 UI checks and 8 worker tests passed.

### Round 2: rebuild
1. **Worker name.** All files point at `cal.jtradeats.workers.dev`. The old name `drift-cal` is gone from every file.
2. **Consistency.** One type scale, one sans font plus one serif for display, colours only from variables, one shared tick circle for every "mark done" control.
3. **Everything dated is an entry**, so it shows everywhere (section 4).
4. **Look.** New line-art scenes, month-page flip, week view, and three new tabs (plan, habits, money).
5. **Top bar.** The original Drift bar is back (serif wordmark, centred pill nav with the sliding highlight, year pill, icon buttons). It reads "J. planner" with no icon.

### Round 3: phone fixes and small features (19 Dec 2026)
1. **Top of page cut off on phones.** The sticky header ran under the status bar. It now pads for the safe area (`.topwrap`).
2. **One button gap.** Every row of buttons uses `--btn-gap` (6px): button rows, card headers, modal footers, copy rows and the top bar icons. Change the one variable to change them all.
3. **Pull to refresh** (touch devices, at the top of the page only). It syncs, refreshes subscribed calendars and redraws, then says "Refreshed." It is ignored inside modals, scrolling grids, the vision board and while dragging. It is a data refresh, not a page reload.
4. **Headings.** Card headings (`.plbl`) are now 13px semibold, the same size as the text under them, instead of 11px. Phone text inputs stay at 16px, because iPhones zoom the page when a smaller input is focused.
5. **Top priorities** has no placeholder rows. A + button in the header adds one (up to three). The card is only a header when empty and grows as priorities are added. Clearing a priority removes it.
6. **Habits** (plan, day) has no "no habits yet" line. It has a + button that opens the new-habit form. "all habits" shows once habits exist.
7. **Currency.** MYR, AUD, USD, SGD and JPY are built in. Other 3-letter codes can be added (up to 12) from the money tab's currency button. That currency applies to the money tab, bills and income only (from round 6; see below). Changing it only changes how amounts are shown; nothing is converted. Stored as `currency` and `currencies` in the planner data, so it syncs and backs up. The default was USD until round 5 (see below).

### Round 4: calendar colours (19 Dec 2026)
- Each subscribed calendar has its own colour (the same eight palette colours as events). New subscriptions start with a colour no other calendar uses. Calendars from before this change get a distinct colour the first time the page opens.
- Change it in the sync and calendar dialog: a row of swatches under each calendar. Every event from that calendar changes at once, and it syncs to other devices.
- A coloured dot sits beside the calendar name, and an event's detail line now shows its calendar name instead of "subscribed".
- Planner-made events still use their own type colours. Edits to an individual event's colour are not possible yet (subscribed events are read-only; see section 9).
- Tested in jsdom (7 checks). Not tested on a device.

### Round 5: currency default, subscribed-calendar updates, week-by-days on phones (19 Dec 2026)
No Worker files changed in this round (`cal.js`, `drift.js`, `cal-standalone.js` are as before), so nothing needs redeploying.
1. **Currency default from the device.** A new planner starts in the currency of where the device is. Order: the device time zone (about 530 zones in a table in the page), then the region in the language settings (for example en-AU), then USD. No permission prompt, works offline. It is picked **once** and then kept, so amounts already entered are never relabelled just because the phone travels. Change it from the money tab; that choice is marked `currencyPinned`.
   - Planner data saved before this change stored USD for everyone with nothing to say whether it was chosen. Unmarked USD is treated as the old default and replaced by the device currency the first time it loads. A currency other than USD is kept as it was. USD chosen on purpose from now on is kept.
   - The money tab button shows the code with a note that it was set from the device until a currency is picked. A detected currency that is not in the built-in five (for example GBP) is listed in the picker.
2. **Subscribed calendars did not follow deletes, moves and renames.** Causes found in the code and reproduced with a test feed:
   - A moved or renamed single date of a repeating event arrives as a second event with the same UID. The page used the UID as the only key, so that one date overwrote the whole series (in the test the series was replaced by the single moved date).
   - Deleted single dates (`EXDATE`) and cancelled events (`STATUS:CANCELLED`) were ignored, so they stayed on the calendar.
   - A series that ends after N times (`COUNT`) repeated forever.
   - Undo restored the calendar copy from before the last refresh, and the refresh then answered "not modified", so the old events stayed until the source changed again.
   - Fixes: a moved or renamed date becomes its own one-off entry (uid `UID#original-date`) and the series skips the original date; entries can now carry `exdates` (dates a repeating entry skips); cancelled events are dropped; `COUNT` ends the series on its Nth date (when there is no `BYDAY`, or only one day); undo no longer touches subscribed events; "not modified" is trusted for 30 minutes at most (the whole file is read after that), and the refresh button and pull to refresh always read the whole file.
   - Still depends on the source calendar: Google, Outlook and iCloud publish their feeds with their own delay, so a change made there can take a while to show in any subscribed copy.
3. **Plan, week, "days" showed empty cards on phones.** The phone rule that hides event chips in the month grid (it shows dots there) used the same class as the week-by-days cards and the all-day row of the hours grid, so on phones the chips were present but hidden. The rule now applies to month cells only. Desktop was never affected.

### Round 6: top of the page on phones (19 Dec 2026)
- The sticky header was 90% see-through with a 12px blur, and the status-bar area above it is part of that header, so cards scrolling underneath showed blurred behind the clock. The header is now solid (`--bg`, no blur), and a fixed strip of the same colour covers the safe area at the very top (`body::before`). Checked for page errors in jsdom only; the look has to be confirmed on the phone.
- **Dialogs (backup, sync, entry forms) on phones.** They were centred on the whole screen with 12px margins, so the title sat under the status bar: blurred by the system there, and pulling down showed it, then it snapped back. Dialogs now sit between the top and bottom safe areas (`top`/`bottom` and `max-height` use `env(safe-area-inset-*)`), full-screen dialogs are unchanged, and the page behind cannot scroll while a dialog is open (`html:has(dialog[open])`). jsdom has no layout, so this is untested on a phone.

- **Times in calendar feeds** were shown as written, so UTC times (ending in `Z`: flights from TripIt and similar) were 8 hours out in Kuala Lumpur and Outlook zone names such as `Central Standard Time` were 14 hours out. Both are now converted to the device's time zone (the Calendar app does the same): UTC, IANA names, about 60 Windows names, and `(UTC+hh:mm)` names; also for end times, `EXDATE`, `RECURRENCE-ID` and `UNTIL`. All-day events and times with no zone are untouched. A name with a colon inside quotes used to drop the whole event; fixed. A timed event that ends exactly at midnight now ends at 23:59 of its last day. Saved subscriptions are re-read in full once (`ICS_PARSER_V`), so existing events get corrected times on the next refresh. Checked against the iOS Calendar times from the phone screenshot (flights 12:05, 01:45, Sales Ops 21:00, Q4 23:00) and in three device time zones.
- **Feed freshness.** Each subscription now shows the newest `LAST-MODIFIED` found in the feed ("latest edit in the feed …") next to "Checked …". If that date is older than a change made in the live calendar, the delay is in the published feed, not in the planner. Worker unchanged (it already sends `no-store`).
- **Start time moves the end time.** In the add/edit form, changing the start time or date moves the end by the same amount, so the length stays the same. With no end time, only the date follows.
- Dialogs: see the item above. Tested in jsdom only (no layout, no phone).

- **Two currencies (round 6).** The trading goal side is always **USD**: goal target and starting point, monthly targets and chart, results, learning and tools costs, net after costs, the year hero, and the suggestion and AI-prompt text. The money tab, bills and income entries, spending, and the "left to spend" figures use the planner currency, which starts from the device location and is changed from the money tab (round 5, item 1). The currency picker says so. The goal currency is fixed at USD in the code (`usd()`), with no setting; making it changeable would need a stored field and a picker. Nothing is converted between them. Checked in jsdom with a Kuala Lumpur and a Sydney device: goal views show `$` only, money views show RM or A$.

### Round 7: restructure, to-do columns, swipe, real alerts (20 Dec 2026)
1. **Header.** Wordmark is "J." with "PLANNER" underneath, on phones too.
2. **Segmented buttons** (timeline/grid, day/week/month, hours/days, list switcher): active colour is dusty pink in dark mode and mauve/maroon in light mode (`--seg-bg/--seg-bd/--seg-tx`).
3. **Tabs are now planner, calendar, to-do, habits, money, vision.** *Planner* replaces year, month and goal: hero, year timeline/grid, the selected month (target, actual, actions, log result, priority and checkpoints, theme, journal) with its own month arrows, then the goal chart, month table and costs. The month book-flip is gone. *Calendar* replaces plan and has a month mode next to day and week (grid plus the picked day's list and habits); subscribed calendars, reminders and tasks all show there.
4. **To-do is three columns** (a switcher on phones): reminders, to-do, grocery list. Sections: overdue, today, this week, next week, later, done. A repeating item shows **one open date**; ticking it brings up the next. Items from earlier than the grace window (6 days weekly, 27 monthly, 60 yearly) are skipped, not piled up. Reminders = entries with the bell on; to-do = other tickable entries (tasks, bills, goal actions). The grocery list is `state.grocery` (id, text, done), merged by id in sync and included in backups.
5. **Swipe actions** on every list row (to-do, reminders, grocery, calendar day lists, planner next action): drag right or left to reveal buttons; pull past about half the row to run the first one. Choose them with the sliders button (calendar and to-do bars): up to three per side, from done, edit, delete, remind, snooze (to tomorrow), goal ◆. Stored per device (`cal_swipe_v1`). Not on month-grid chips, timeline bars or week cards (they are tap and drag targets).
6. **Inputs** are 12px everywhere (`--finput`); the 16px phone rule is removed. The mobile layout already sets `maximum-scale=1`, which stops the iPhone focus zoom, but it has not been checked on a device.
7. **Minimal text.** Hints, explanatory boxes, empty-state sentences, counts like "0 plans", "no result logged yet", foot notes and dialog subtitles removed. Warnings that report a problem stay.
8. **Alignment.** The year timeline target column is a grid: ◆ in a fixed slot, amounts right-aligned in tabular figures, actual below in the same column. The inline ◆ in list rows is gone (the ◆ button and swipe action show it) so titles line up; legend symbols have a fixed slot.
9. **Alerts when the page is closed** (item 7 of the old open list, now built). Details in `worker/README-cal.md`. Needs a sync key, the VAPID variables on the Worker, and an outside timer calling `/drift/push/tick` (Cloudflare cron is not available). In-page toasts still work as before.
10. Start date moving the end date was already in round 6; checked again: a new entry's end follows the start date.
- Tested: 14 worker tests (8 old, 6 new: encryption decrypted the way a phone does it, VAPID signature, endpoint allow-list, routes, one-time sending, tick auth); browser runs (Chromium, dark and light, desktop and 390px phone) over all tabs, dialogs, swipe gestures with a mouse, to-do rules, grocery add/tick/delete, alert enable flow against a mock Worker. **Not tested:** real touch swipes, a real push to a real device, iPhone Home Screen install, the live Worker.

### Round 9: deletions, planner scope, spacing, page curl (21 Dec 2026)

**Why the same problems kept coming back**
- Deleting a subscribed event removed it locally, but nothing remembered the delete, so the next refresh added it back. Now a deleted subscribed event is recorded in `state.hidden` (`subId|uid`) and skipped on refresh. The whole series is hidden. "Restore N deleted" in the Calendars modal brings it back. A record is dropped once the feed stops listing that event.
- Events deleted at the source (Gmail) stayed because the feed fetch could fail without anyone seeing it. The worker proxy cut feeds at 2 MB and 9 s; a large Gmail feed goes over that. Now 12 MB, 25 s, and no edge caching. A failed refresh shows a warning icon in the calendar bar. This is the most likely cause but was not confirmed against the real feed. Google can also lag hours before its secret feed shows a delete, and an imported `.ics` file (not a subscription) never removes anything.
- The planner and the calendar read one list. Entries now carry `scope` (`planner` or `cal`). The planner shows only planner-scoped entries, goal actions and old project/milestone/trip entries. It never shows subscribed or imported events, bills, income, routines, tasks or reminders. The calendar still shows everything.
- Each card had its own hand-written spacing, and empty lists left padded blanks. Now there is one spacing scale (`--sp1..4`), empty bodies collapse, and `t/audit` (a Playwright script) measures card gaps, asymmetry, overlaps and overflow on every tab.

**Changed**
- Page curl back: planner month panel and calendar month. Next curls from the right, previous from the left. Also on arrow keys and a swipe over 70 px.
- Header buttons are icon-only (no "edit bill", "set budget"). Card labels (habits, tasks & bills, routines, date) are the links.
- Week header is `SUN 20` left and `+` right. Day hero has no repeated weekday. Swipe buttons are roomier.
- Planner year legend no longer lists bills.

**Limits**
- Not tested on a real phone or against the real Gmail feed.
- Old entries with no `scope` and a type of event or task no longer show in the planner.
- During a curl, a 6-row month turning to a 5-row month overlaps the card below for under a second.

### Round 11: multi-currency money (21 Dec 2026)
- **Each amount has its own currency.** Every spending entry and every bill or income entry stores a currency code in `cur`. Amounts in different currencies are never converted and never added together. Each currency has its own totals, budgets, month chart, calendar and lists on the money tab.
- **Wallet strip.** The top of the money tab lists each currency in use as a chip (code plus this month's left or spent amount in that currency). Tap a chip to switch the whole tab to that currency. The `+` button opens the Currencies dialog. When the device is in a country whose currency is not listed yet, that code is pre-filled in the Add field.
- **Active currency.** `state.currency` is now the active wallet and the default for new entries. Switching wallets no longer changes any saved amount. It only changes which currency you are looking at and what the add forms start with.
- **Forms.** Add spending, add bill and add income have a Currency field, starting at the active wallet. Picking another currency records the entry there; it shows in that wallet's lists and totals.
- **Budgets per currency.** `state.budgets` is now `{CUR: {category: monthly amount}}`. The budget dialog edits the active wallet's budget. Old flat budgets move to the planner currency on first load; a mixed copy (old and new shapes together) keeps both.
- **Old data.** Entries and spending saved before this round had no currency. They take the planner currency they were entered in (`state.currency` at load), then keep it. The trading goal side stays USD (`usd()`), unchanged.
- **Where amounts show.** Entry amounts in chips, lists, toasts, tooltips and the calendar feed description now use the entry's own currency. `curOptionsHTML`, `walletCurrencies` and `curOf` hold the shared logic.
- Checked: `node --check` on the inline script, plus 6 Node checks on the extracted functions: old flat budgets move to the base currency, per-currency budgets load, a mixed old/new budget copy keeps both, spending entries default to the base currency and keep their own, and the code check accepts only 3 capital letters. No browser or jsdom run was available in this environment, so the wallet strip, dialogs and phone layout are not verified.

### Round 12: wallet fix, money layout, all-day and repeat ends, page curl, art fit (21 Dec 2026)
- **Fixed: a wallet vanished after switching currency.** Built-in codes (MYR, AUD, USD, SGD, JPY) were never kept in `state.currencies`; adding or selecting one and then switching to another left it only while it was active. Now `state.currencies` holds every currency the person added or used, including the built-in five (up to 24), and `rememberCur()` keeps the old and new code on every switch (strip, dialog, Add). A wallet with data always shows.
- **Money layout.** Money in, bills to pay and spending now sit together in the left column; the month calendar, spent-each-month bars and budget sit in the right column. The calendar is no longer between money in and money out. On phones the three money lists come before the calendar.
- **Entry form (Apple Calendar style).** Starts / Ends with a **No end date** box (Ends locks to Starts). An **All-day** switch hides and disables the time fields and time zone (stored as `allDay`). Repeat adds **Every day**. The old free-text "Repeat until" is replaced by **End repeat**: Never, After a number of times (count), or On a date (until). `recurrence.count` ends the series on its Nth date, including when the visible range starts later. ICS import reads `DAILY` and `COUNT`; the outgoing feed writes `COUNT=`.
- **Page curl.** The flat card spin is replaced by a segmented curl: the turning sheet is a chain of narrow strips, each turning around its own edge, so the paper bends into a roll (Apple Books style). It now runs on calendar day and week views too, wrapped in `#calbook`/`#calpage`; arrow keys and swipe work in all three calendar modes. The planner month panel and calendar month use the same curl.
- **Art no longer cut off.** Every scene SVG used `preserveAspectRatio="… slice"` with a fixed pixel height, which cropped the drawing on narrow screens and short boxes. Scenes now use `meet`, `.art` has `height:auto`, and the fixed heights on hero, month, day, habit and tide art are removed (desktop and mobile), so the whole drawing fits its box.
- **Overlap clean-up.** Add spending hides its spending category when Type is Money in (categories are spending-only, and were never counted for money in). Repeat controls collapsed into one End repeat choice. Type keeps the eight palette colours as its default; the colour row stays a manual override. The spending category "Bills" still exists next to the Bill entry type; left alone so old budgets keep their category.
- Checked: `node --check` on all inline scripts; 11 Node checks on extracted functions (wallet list keeps MYR/AUD after a switch, data currencies appear; daily/weekly/monthly with count N, count from series start, until, never, labels, nth date). No browser or jsdom is available in this environment, so the curl, the layout and the phone art fit are not visually verified.

### Round 14: lunar calendar, week/day headers, day schedule list, quarterly and bi-annual repeats, box lines (21 Dec 2026)
- **Chinese lunar calendar.** `lunarParts`, `lunarShort` and `lunarFull` read the device's own Chinese calendar through `Intl.DateTimeFormat('zh-CN-u-ca-chinese')`, cached by date, so the page stays offline and single-file. Month names follow Apple: 正月, 二月 … 十月, 冬月, 腊月, with 闰… for a leap month. Day names run 初一 … 初十, 十一 … 十九, 二十, 廿一 … 廿九, 三十. The first day of a lunar month shows the month name (冬月); other days show the day name. The lunar label sits under the day number in the calendar month grid, in the day/week headers, in the picked-day heading and in the day heading in the period bar. If the device has no Chinese calendar, the labels stay empty; nothing breaks.
- **Week header order.** The week cards and the week hours header now read number, weekday, lunar day: `20 SUN 十二` (the hours header stacks them: 20, SUN, 十二).
- **Day view.** Day mode now opens on an Apple-style schedule list: every entry for that day, all-day first then by start time, with a coloured bar, title, meta line and the time on the right. Tapping opens the entry; swipe actions still work. A list / hours toggle in the period bar switches to the old hours grid; the choice is saved (`ui.plan.dayStyle`, default `list`).
- **Quarterly and bi-annual repeats.** `quarterly` (every 3 months) and `biannual` (every 6 months) are now repeat choices in the entry form and the quick add form. They work with the Every interval, After N times, On a date and Never ends, and with `nthRepeatDate` and the occurrence list. iCalendar export writes them as `FREQ=MONTHLY` with interval 3 or 6 so other calendars understand them; import of `MONTHLY;INTERVAL=3` keeps working as monthly every 3 months.
- **Missing box lines.** Text boxes in dialogs and forms used a 0.5px border, which can drop out on iOS and at some zoom levels. All `.input` fields, selects, textareas and `.field` controls now use a solid 1px border, `appearance:none`, and a `:disabled` state that keeps its line. The planning suggestion, busy-week and target inputs also use 1px borders.
- Checked: `node --check` on all inline scripts; 19 Node checks on the extracted functions (lunar labels for 20 Dec 2026 → 十二, 22 Dec 2026 → 冬月十四, 28 Nov 2027 → 冬月, leap 25 Jul 2025 → 闰六月 / 闰六月初一, 10 Feb 2024 → 正月初一, 6 Feb 2027 → 腊月三十; quarterly and bi-annual occurrence lists, count stops and labels). No browser or jsdom is available in this environment, so the lunar layout, day list, toggle and box lines are not visually verified.

### Round 19: circles without bars, lunar month underline, entry sheet, two-row header (22 Dec 2026)
- Entries with a completion circle no longer have a colour bar (day list, lists, month chips, hour blocks).
- The first day of a lunar month has a thin red line under it (month grid, week headers, week cards, selected-day heading). It is a bottom border, because the text underline did not show on the iPhone.
- Entry details: separate When (the tapped occurrence) and Time rows; Repeats drops "forever" and shows the start date in italics. The subtitle uses a three-letter weekday and the tapped date.
- Delete moved from the edit header to a fixed footer, bottom left, with the same confirmation. Fixed the mobile padding rule that inset the entry sheet's header.
- Header: **J.** on its own row (small, light, muted sans, as on news.html), then **planner** (lowercase, 22px bold serif) with the buttons, then the view tabs.
- Removed the coral dot beside a date number (it marked a day with more than three entries).
- Fixed: entry details showed an unticked item as paid, received or done. It now shows unpaid, not received or not done until ticked.
- The delete footer is icon only, with no extra space beneath it.
- Fixed: the pull-to-refresh icon could stay on screen. It now hides after at most 8 s (the update carries on in the background), and a second finger or ignored touch hides a half-pulled icon.

### Round 18: speed across the whole page (22 Dec 2026; patch was written as round 16)
- **Cause 1, script.** `deviceZone()` asked the browser for the time zone (`Intl.DateTimeFormat().resolvedOptions()`) every time it was called, and it is called for every event on every redraw. It is the single biggest cost on every tab once a large calendar feed is loaded (the Worker's 12 MB limit lets a Gmail feed of about 2,300 events in). It is now cached for 30 s.
- **Cause 2, paint.** The scene art in the hero cards (planner, habits, money) has stars that twinkle forever. Each frame repaints the whole masked SVG scene. The planner page had 22 running animations and used about 15% of a throttled phone CPU while doing nothing. Now: at most 4 twinkling stars per scene, the twinkle and the hiker move in a few steps instead of a smooth fade (a handful of repaints a second instead of 60), and all art animation pauses while you touch, scroll or type (`html.calm`, back after 1.1 s). `prefers-reduced-motion` still switches it off.
- **Measured** (Chromium, phone size, CPU slowed 4x, 2,300 feed events): planner tab 2.7 s to about 0.3 s; money tab 3.8 s to about 0.3 s; page load 3.3 s of blocked time to about 0.1 s; adding a reminder 2.0 s to 0.33 s; calendar next-month 1.5 s to 0.33 s; planner idle cost over 3 s 440 ms to 25 ms.
- **Not measured:** a real iPhone. Browser paint cost on a real device can differ. If it still feels slow, the next suspects are the sticky header blur (`backdrop-filter`) and the number of DOM nodes on the money tab (about 2,400).
- Test scripts used (not in the repo): `perf.py` (tab switches), `prof.py` (CPU profile by function), `rend.py` (idle and switch cost: style, layout, script), `anim.py` (lists running animations), `edit.py` (add and navigate with a big feed).

### Round 17: month name on 初一, bars instead of dots, today ring spacing (22 Dec 2026)
- **初一 shows the month.** Month cells now show the lunar month name (`冬月`, `腊月`, `闰六月`) on the first day of a lunar month instead of `初一`. Other days keep the day name.
- **Colour bars replace indicator dots in the lists.** The month-grid dot row is unchanged (round, on phones). Day view rows, the picked-day, to-do and planner lists, week chips and the entry sheet now use the entry colour as a bar: a 3 px vertical bar on a list row (`.listbar`), the existing bar in the day schedule (`.devbar`), the chip's left edge in week and month chips, and a small 3 px bar in the sheet's type row (`.ds-cbar`). The old symbol dots are deleted from those places: the chip dot, the money month-at-a-glance chip dot (`.gdot`, now gone), and the row dot. Tickable entries (tasks, bills, income, reminders, goal actions) keep the round check circle; habits keep their ring.
- **Today's ring no longer touches the lunar row.** The lunar label now sits 3 px below the gold circle in today's month cell (`margin-top:3px`), and 1 px below a normal day number, so the ring and the lunar label keep a gap.
- Checked: `node --check` on both inline scripts. **Not checked:** no browser is installed here, so the bars, the 初一 month name and the ring spacing are not seen.

### Round 16: entry details before the form (22 Dec 2026)
- **A tap opens the details, not the form.** `openEntryModal` now routes an existing entry to `openEntryDetails`; the form is only reached through the edit icon. This covers every place an entry is tapped: calendar day and week lists, month chips, planner timeline and grid, to-do rows, bills and income, and the swipe "edit" action.
- **The sheet.** A frozen header (`position:sticky` at the top of the dialog) holds the entry name on the left and two icons on the right: edit (pencil) and close (×). Under it, content only: when (date, time, all-day), time zone, type with its colour, done state, amount with its own currency, location, repeat, reminder, the subscribed or imported calendar note, and notes. There is no footer, so nothing competes with the content.
- **Edit mode.** The same header becomes three icons: save (check), delete (bin) and close (×). Save submits the form, so the field checks and toasts are the same as before. The form has no footer of its own in this mode. A new entry still opens the plain form with Cancel and Add plan.
- **Delete asks first.** The bin opens a confirmation panel over the sheet ("Delete “Rent”?", Keep it / Delete) before anything is removed. A subscribed entry says in that panel that it is hidden here only. The delete itself is the same `deleteEntryById` path, so undo and the hidden-event record still apply.
- Checked: `node --check` on both inline scripts. **Not checked:** no browser is installed here, so the sheet, the sticky header, the icon swap and the confirmation panel are not seen.

### Round 15: lunar table, month cells, dots, colour wheel, currency order, gold dark mode, alert settings (21 Dec 2026)
- **Lunar calendar from a built-in table.** The labels no longer ask the device. `LUNAR_INFO` holds the lunar years 1900-2100 (the leap month and the length of every month); `lunarFromTable` counts days from 31 Jan 1900 (正月初一 of lunar 1900). The table is fixed, so the labels are the same on every phone and do not change when a browser updates its calendar data. Dates outside 1900-2100 fall back to `Intl` (`lunarFromIntl`), read at midday UTC, and the day number is taken from digits only, so a locale that returns `13日` can no longer produce 初一.
  - Checked against the Hong Kong Observatory conversion tables: 21 Dec 2026 → 冬月十三, 22 Dec 2026 → 冬月十四, 9 Dec 2026 → 冬月初一, 17 Feb 2026 → 正月初一, 25 Jul 2025 → 闰六月初一, 10 Feb 2024 → 正月初一, 6 Feb 2027 → 正月初一. A day-by-day run for 1901-2100 agrees with the browser's Chinese calendar except on 477 days, and on the samples checked (HKO tables for 2027 and 2018) the table is the one that is right. **Re-check every six months:** compare a few dates against `https://www.hko.gov.hk/en/gts/time/conversion.htm` (the table does not change, so a match means nothing has broken).
  - The old round 14 check expected 6 Feb 2027 to be 腊月三十; that was the browser being a day out. It is 正月初一.
- **Month cells show the lunar day, and the month name on 初一.** Calendar month cells show `初二`, `十四`, `廿一`, `三十`; on the first day of a lunar month they show the month name (`冬月`, `闰六月`) instead of `初一`, so the change of month is clear. The week cards, the week hours header, the picked-day heading and the day heading show the full `冬月十四`, where there is room.
- **Colour dots under a phone month cell.** The dots are smaller (5 px), always one row (`flex-wrap:nowrap` with the overflow hidden), and the cell is centred with equal space above and below: date, lunar day, dots, with the same padding on both sides of the group. No number of events can add a second row or push the box taller.
- **Colour wheel rewritten.** The browser's own colour dialog closed while the colour was being dragged, and closed on its own after a few seconds without a pick. The wheel is now drawn by the page: a hue ring that captures the pointer until it is let go, a lightness slider, a preview with the hex value, and Cancel / Done. Escape or a tap outside closes it; only Done writes the colour. It works for entry colours, habit colours, vision-note paper and subscribed calendars, and it opens inside the dialog when one is open, so the dialog stays in front. The old `<input type="color">` is kept for the stored value but is hidden.
- **Currencies stay in alphabetical order.** The wallet strip, the currency dialog and the entry currency lists are sorted A-Z and no longer move the active currency to the front. Switching a wallet changes what is shown, not the order.
- **Gold dark mode.** The dark theme's mint accent (`--jade`, and its tint and text colours) is now gold: `--jade:#EFCB6B`, `--jade-hl:#4A3E22`, `--jade-tx:#F5E3B4`, `--on-jade:#241C07`. Gold reads clearly on the deep green where mint washed out; buttons, goal marks, today's circle and progress bars all follow it.
- **Alert settings (patch).** `state.alertPrefs` holds per-category alert settings: Reminders, To-dos, Events, Bills, Income, Routines, Birthdays, Planner and Subscribed calendars. Each row has Off / On (or Off / Bell only / All), a header and message template, a lead time and a time for items with none, a live sample, a test button and a reset. `buildAlertList` now reads those settings. The Worker's `/drift/push/test` accepts the title and body sent by a category test. The sliders button next to Send test in Sync & calendar opens it.
- Checked: `node --check` on both inline scripts; the lunar table against HKO; the worker's `test/cal-alert.test.mjs` (6 pass). The standalone Worker was rebuilt from `src/` (36,719 characters). **Not checked:** no browser is installed here, so the month grid dots, the colour wheel, the gold dark theme and the alert dialog are not seen.

### Round 13: colour wheel, backward curl, habits hero, currency to location, money glance chips (21 Dec 2026)
- **Colour wheel.** Every colour picker now ends with a rainbow wheel circle that opens the device colour picker: calendar entries, habits, vision-note paper and subscribed calendars. Custom colours are stored as hex (`#rrggbb`) in the same fields as the palette names (`color`, `noteColor`, `sub.color`). `validColour`/`safeColor` accept a palette name or a hex value; `colourClass` gives a custom colour a generated `.cx-rrggbb` class with the same `--ec`/`--ebg`/`--etx` variables (text is mixed with the theme text colour, so it stays readable in light and dark). Old names and backups still load. The colour wheel takes priority once used; picking a palette circle turns it off.
- **Page curl backwards.** The backward curl used the new page as the turning sheet and hid the real page under a copy, so the roll went the wrong way (or did not show). The sheet that turns is now always the page that was showing: forward curls from the right edge to the left, back curls from the left edge to the right (segments anchored to the right edge, `.curl-seg.rev`), and the new page stays underneath in both directions. The finish handler now sits on the segment that finishes last, so the turning sheet is not removed early.
- **Habits hero.** The month and the weekly percentage were separate positioned blocks, and on phones the percentage dropped below the art on its own line. One flex row (`.hrow`) now holds both: month on the left, `0%` and `of this week` side by side on one line (baseline aligned) on the right. On phones the row sits above the art, wrapping only when the screen is very narrow.
- **Currency sets Location.** Added `placeForCur()` (from the existing `CUR_REGION` table, with a few multi-country overrides such as EUR → Euro area). In the entry form, a new bill or income starts with Location set to the country of its currency (MYR → Malaysia, AUD → Australia). Changing the Currency field while Location is still automatic changes Location with it, and the time zone hint follows. Typing a place marks Location as manual and later currency changes do not overwrite it; clearing the field makes it automatic again. A hint under the field says where the place came from. `placeForCur` uses `Intl.DisplayNames` for country names.
- **Month at a glance chips.** Bills and income in the money calendar are now coloured chips (same chip look as the mini calendar: tinted background, coloured left edge, dot, ellipsis) that open the entry when tapped, with the amount and time in the tooltip. Spending stays a coral chip. Up to three entries show per day, then `+N` with the hidden titles in its tooltip.
- Checked: `node --check` on all inline scripts; 14 Node checks on `placeForCur`, `validColour`/`safeColor`, `NOTE_COLOR_SAFE` and `noteBg` (MYR → Malaysia, AUD → Australia, USD → United States, EUR override, unknown code empty, hex accepted and lowercased, palette and legacy names kept, bad colour rejected). No browser or jsdom is available in this environment, so the colour wheel, the backward curl, the habits hero and the glance chips are not visually verified.

### Round 10: honest feed status and durable hides (21 Dec 2026)
- **Feed freshness is now real.** "latest edit in the feed" came from the maximum event `LAST-MODIFIED`. A delete never changes that value, so it could show a date older than the subscription. Now each subscription stores the result of the last check (`full`, `304`, `error`), the time of the last full read, a fingerprint of the parsed feed, and the time that fingerprint last changed. The dialog shows "Full read …", "not modified when checked …", "feed unchanged since …" and "newest event edit …" (the old value, relabelled). A 304 reply no longer reads as a full check.
- **Hides survive sync and work by swipe.** `state.hidden` now merges key by key in the three-way cloud merge, so two devices hiding different events keep both. Swipe delete is enabled for subscribed events. Delete on a subscribed event says it is hidden in the planner and that the source is not changed; the entry dialog shows the calendar name, the time of the last full read that still listed the event, and that imported files never update themselves. Imported `.ics` entries show "imported file (does not update)" in the list.
- Tested in jsdom and the worker suite; not against the real feeds.

### Round 8: patch applied (20 Dec 2026)
Applied `cal_2.patch` to the round 7 page. Six of its 39 parts did not fit the newer code and were redone by hand with the same intent (list-row amounts, to-do zone handling, week days layout, entry form time zone field, start-up timers).
- **Time zones.** A timed entry stores the zone it was made in (`tz`) and shows in the zone this device is in now. The entry form has a Time zone field; a location it recognises (city, country or airport code in capitals) switches it. Checks every minute and on return to the page; alerts are re-sent when the zone changes. Ticks on repeating entries are stored against the date in the entry's own zone. Subscribed calendars are re-read when the zone changes.
- **Habits.** One chart of all habits for the month, then one calendar grid per habit. Frequencies: every day, 1 to 6 times a week, once a month.
- **Money.** Amounts always show full decimals (S$5.00, not S$5); compact amounts show two decimals (S$1.23k). List rows show the full amount.
- **Subscriptions.** Full reads use a throwaway query value to dodge stale caches; a reply that is not a calendar no longer clears events; leftover events from removed calendars are dropped.
- **Week (days).** Add button beside the date; empty days collapse.
- Checked: all earlier browser checks again (0 errors), plus zone conversion (New York 09:00 shows 22:00 in Singapore, London 09:00 shows 17:00), weekly series in another zone, location to zone, monthly habit, money format, week and habits at desktop and phone width.
- Note: the patch adds small hint lines (time zone field, habit frequency, year heat map caption). They are kept as supplied.

### Round 20: drag, curl, yearly to-do, spacing
- Page curl: a new swipe settles any unfinished curl, and the touched element is kept (hidden) after the redraw so the finger lift still arrives. The stuck second flip was not reproduced, so this fix is unconfirmed.
- All-day and untimed entries show their amount flush right, vertically centred. Timed entries are unchanged.
- Yearly routine works like a to-do list: inline add box, tick circles, done section.
- Routines and yearly are divided by an inset vertical line with wider spacing on desktop, and a horizontal line on mobile.
- Drag to arrange (priorities, timeline bars, hour-grid blocks) follows the pointer and snaps on release. Collage items lift and ease down.
- Currencies sit in a pill like the header's, which grows with each currency; + is at the far right.
- Month view on mobile: event dots are spaced further below the lunar date.
- Checked: script syntax only. Not tested in a browser or on a phone.

### Round 21: week-by-days event height
- Events in week, days are at least 52px tall, the same as a day-list row, so the start and end times sit inside the box. The title button no longer has a fixed 18px height there. Other chips (month, hours grid) are unchanged.
- Checked in Chromium at phone (390px) and desktop widths with sample entries. Not checked on an iPhone.

### Round 22: two profiles, J and W (22 Dec 2026)
- **One base, two profiles.** Same file, same sync key, no account. Code changes apply to both.
- **Personal:** planner (goal, targets, results, costs, journal), vision, habits, routines, yearly list, top priorities, alert settings. **Shared:** calendar, to-do, grocery, money, subscribed calendars. Goal actions and top priorities show on the calendar for both; goal numbers count only your own.
- **Initials:** items the other person added carry their initial.
- **Storage:** J's personal data stays where it was; W's sits under `w`. Shared items added by W carry `by:'w'`. Profiles (picture, PIN, sections) under `profiles`. In memory the top level is the profile on screen (`swapProfile`); anything saved, synced or backed up goes through `canon()`.
- **Older pages:** a copy saved by the page before profiles has none of the new fields. `adoptProfiles` takes them from a copy that does, so an out-of-date phone cannot erase W.
- **Per device:** chosen profile, unlock, default page (`cal_profile`, `cal_unlock`, `cal_home`).
- **PIN:** 4 to 8 digits, asked when a device switches into the profile, and on other devices after it changes. It is a screen lock only. Both profiles' data is on every synced device, unencrypted.
- **Sections:** each profile can switch tabs off.
- **Alerts:** each profile gets only its own items. The Worker keeps a separate list for `?who=w`; redeploy `cal-standalone.js`. Until then W cannot turn alerts on.
- **Next:** before a net worth section, personal data needs real encryption (a passphrase, stored as its own bundle). A PIN is not enough.
- Checked: two simulated phones against the real Worker code (sharing, separation, PIN, old-page sync and upgrade, undo, backup and restore), worker tests. Not checked on an iPhone or the live Worker; push to a real device not tried.

### Round 23: name (22 Dec 2026)
- The small line above **planner** reads **JUJUWUWU** (was J.). Same on both profiles. Also renamed in the calendar feed and the web app manifest.

## 4. What the planner does

### Tabs (the pill nav, in order)
| Tab | What it is |
|---|---|
| planner | Ring tiles for every goal, then the picked goal (round 38): summary card, this week, month bars with one month calendar, journal, costs, and a layout to suit the goal: monthly income (month by month), saving or net worth (milestones and progress), body weight (ruler), race time (where to find time by station), race finish (stations), habit (week bars), steps, count or limit. The original 2026 goal page keeps its timeline and monthly table. |
| calendar | Day, week (hours or days) or month. Day (round 40): summary card, with a morning-to-night sky across its top since round 41 (done out of everything tickable, next timed item, overdue, a week strip that picks the day, counts), then schedule, numbered top priorities, tasks & bills, habit ring tiles, routines. Month is that month's picture, the grid and the picked day's list. |
| to-do | Summary card (open, overdue, due today; its three counts switch the list on phones), then reminders, to-do, grocery list. Ticked rows wait behind an "n done" button. Swipe rows for shortcuts. |
| habits | Summary card (today, this week's bars, month ticks, full days, best run), today's ring tiles, the all-habits month chart, one swipe card holding every habit's month grid (side by side on desktop), routines, yearly list, year heat map. |
| money (wallet) | Wallet strip, then per active currency (round 37): summary card (left to spend, or spent when there is no income; per day, today, change on last month; ring of % used; in, spent, bills due). Desktop left: bills, spending by day, money in; right: budget rings, where it goes, in and out (six months), month calendar. Phone order: bills, budget, where it goes, spending, money in, in and out, calendar. |
| money (net worth) | Me or joint; summary card (total in AUD, MYR or USD, change on last month, history line, assets and debts); where it sits donut; retirement and debt-free tiles; one swipe card per asset type holding every account (round 38); empty types as small chips. |
| vision | Vision board. |

The original page had four tabs (year, month, goal, vision). Plan, to do (as its own tab), habits and money are new.

### Entries and ticking done
- Entry types include event, task, reminder, goal action, routine, and two new ones: **bill** (has an amount, gold) and **income** (has an amount, jade).
- Task, reminder, goal action, bill and income can be ticked done. For a bill, done means paid. For income, done means received.
- The same tick circle is used on month, plan, to do, the year "today" list and money. Ticking in one place updates all of them.

### Several things on the same day
- **Year:** each day is tinted by how busy it is. Each month shows at most 4 bars, then "+N more · show all". One-day items are narrow symbols. Bills and income stay hidden until picked in the legend.
- **Month:** up to 3 chips per day, then a clickable "+N more" that opens that day's full list. On phones it shows colour dots; tap the day for a tickable list.
- **Week by hours:** overlapping events are packed side by side. All-day items sit in a sticky row at the top.
- **Plan grid:** drag a block to move it, drag the edge to resize (15-minute steps, mouse only). Click an empty slot to add an entry with that time filled in. Repeating entries change time only when dragged.

### Habits, routines, money (new data)
- `habits`, `habitLog` (done days per habit), `routines`, `routineLog` (ticks per week or day), `txns` (spending, each with `cur`), `budgets` (per currency, per category), `prio` (top three priorities per date), `alertPrefs` (per-category alert settings, only what differs from the defaults). Bills and income entries carry `cur` too. Entries carry `allDay`; `recurrence` is `{freq, interval, until, count?}` where `freq` can be `daily` too and `count` ends the series after N times.
- Weeks start on Sunday.
- Money: left = received − spent − still due, worked out separately for each currency. Paid bills count as spent. Nothing is converted between currencies.

### Storage and sync
- Saved to the browser first (`drift_planner_v1`). Sync to the worker is optional and merges three ways, so edits on two devices do not overwrite each other. New data types merge the same way (tested).
- Backup export and restore includes all the new data.
- **Subscribed-calendar cache (IndexedDB).** Events from subscribed `.ics` links are no longer saved in localStorage or sent in the cloud sync payload. They live in IndexedDB (database `drift_planner_cache_v1`, store `subs`, one record per subscription) and are loaded into memory at start-up, so every view reads them exactly as before. localStorage keeps only your own data, the subscription links and the sub status. Each device refetches subscribed events itself. The pre-restore safety copy also leaves them out. A normal backup export still includes them.
  - Old data moves over by itself: the first load after this change copies subscribed events from localStorage into IndexedDB, and only after that write is confirmed does localStorage stop holding them.
  - If IndexedDB is unavailable or too slow to open (1.5 s), the page falls back to the old behaviour for that session (`subCache.mode = 'ls'`) and nothing is lost.
  - A refresh that only changes the cache no longer triggers a cloud sync, because the saved copy did not change.
  - If the cache is empty but a remembered ETag exists, the refresh ignores the ETag and fetches the full file instead of accepting a 304.
  - A calendar added on another device arrives through sync as a link only. This device then fetches its events itself.
  - The footer no longer shows the local copy size or cached event count.
- Internal names kept on purpose so old keys, cloud copies and calendar feed links keep working: storage key `drift_planner_v1`, routes `/drift/*`, sync keys starting `DRIFT-`, tables `drift_*`.

## 5. Colour palette

Source: `drift_complete_colour_palette.md`. Direction: elegant botanical, deep ocean, jade green, burgundy, dusty rose, champagne gold. Light mode is parchment, dark mode is deep ocean green.

### Foundation
| Role | Light | Dark |
|---|---|---|
| Background | `#F4EFE5` | `#112A27` |
| Surface | `#FFFCF6` | `#18332F` |
| Surface 2 | `#EAE5D9` | `#1B3732` |
| Elevated | `#FFFFFF` | `#25423A` |
| Text | `#263D35` | `#F1E9DC` |
| Text 2 | `#788078` | `#A8B9AD` |
| Text 3 (muted) | `#A5A79D` | `#7E9589` |
| Border | `#DDD9CE` | `#30483F` |
| Border strong | `#C7CEC2` | `#466257` |
| Ocean (structure) | `#21443D` | `#112A27` |
| Overlay | `rgba(23,38,34,.55)` | `rgba(7,22,21,.66)` |

### Accents (pop = icons and dots, highlight = soft background, shade = pressed, text = readable on highlight)
| Accent | Light pop / highlight / shade / text | Dark pop / highlight / shade / text | Used for |
|---|---|---|---|
| Jade | `#0D897B` / `#DCEDE5` / `#075E55` / `#315B49` | `#69D4C4` / `#19463F` / `#9ADFD0` / `#C5EEE4` | Brand, buttons, active nav, goals, income |
| Burgundy | `#A34F68` / `#F1DEE4` / `#713247` / `#793B50` | `#C77F98` / `#4A303C` / `#E5A2B3` / `#F0C6D1` | Important personal items, special events |
| Rose | `#C77F91` / `#F5E5E9` / `#934F64` / `#874B60` | `#E5A2B3` / `#4B303B` / `#F0C1CE` / `#F2DCE2` | Relationships, lifestyle |
| Coral | `#E98778` / `#F8E5DF` / `#B85A4C` / `#9D4D42` | `#F09A89` / `#4B3028` / `#FFB6A5` / `#FFD0C5` | Urgent, priority |
| Gold | `#C69B4D` / `#F3E9D3` / `#92702E` / `#866322` | `#E9C77F` / `#594A2E` / `#F4DDA5` / `#F5E6BF` | Milestones, bills (used sparingly) |
| Blue | `#648BA7` / `#E1EAF0` / `#3D617C` / `#405E76` | `#91BEDB` / `#263F4D` / `#B5D6E9` / `#D0E5F0` | Calendar, appointments |
| Lavender | `#927DB8` / `#ECE7F3` / `#68548B` / `#64517F` | `#BBA5E0` / `#382D4A` / `#D2C2ED` / `#E2D7F2` | Ideas, creative, notes |
| Sage | `#77966A` / `#E7EDDF` / `#4D6845` / `#506844` | `#A7CB8C` / `#33442C` / `#C3DDAA` / `#D5E8C6` | Habits, routines, wellbeing |

### Semantic
| | Light | Dark |
|---|---|---|
| Success | `#27846A` | `#78C9A4` |
| Warning | `#B67B26` | `#E8BD70` |
| Danger | `#B95C50` | `#F08E83` |
| Info | `#547C98` | `#91BEDB` |

### Rules followed
- Balance target from the palette file: about 60% neutral, 25% jade and ocean, 15% accents.
- Category meanings are the same in light and dark.
- Gold is for milestones and money only. Pastel highlight backgrounds always take the "text" shade, never pale text.
- Colours outside the variables are deliberate only: the vision board paper (`--paper`), the full-screen dialog and the `#ffbf00` toggle.
- Added to the palette file's values: `--paper` (`#FBF6EA` light, `#F3ECDD` dark) for the vision board, and `--pill-bg` / `--pill-tx` for the nav pill (ocean on light, cream on dark).

### Type
- Scale: 10 / 11 / 12 / 13 / 15 / 20 / 28 px (`--f2xs` to `--fxl`). No other sizes, except the 16px phone input (stops iOS zoom) and the vision-board `cqw` sizes.
- Sans: system font stack (labels, UI). Serif: Iowan Old Style, Palatino, Georgia (display headings, month names, "J. planner"). `--mono` is just an alias of sans.
- Radii 8px and 12px.

### Art
- Since round 41: painted month pictures and the day card's sky use their own colours. The old line art (never shown anywhere by then) was removed. Moving parts are HTML layers animated with transform and opacity; small SVG parts (wings, paddles) are the exception. Everything stands still while touching, scrolling or typing, and with reduce motion. The day arc and the habit sprouts were removed in round 40. Wallet and net worth show a water level inside the summary card instead of the old tide scene (round 37). The year and goal hero scene was removed from the planner (round 38).
- Motion respects "reduce motion".

### Favicon
- Calendar glyph only, flat green `#6FA888`, transparent background (corner alpha 0). PNG, not SVG, so browsers do not draw it on a white tile.
- Embedded as a data URI in `cal.html`. `apple-touch-icon` is also embedded (home screen icon from the supplied image).
- Theme colour meta: `#112A27` dark, `#F4EFE5` light.

## 6. Tested

- 8 worker tests (`node --test test/drift.test.mjs`): sync key rules, create / head / pull / old revision / feed, conflicts and pruning, feed token rotation and delete, oversize handling, subscription URL guard and `.ics` proxy, cal entry dispatch, standalone file matches module worker. All passed.
- About 50 browser checks (headless Chrome, Playwright): title and header, all 8 tabs, dated to-do shows on month and week and ticks in sync, overlap packing, drag and undo, "+N more", month flip, year density and lane cap, habits, routines, bills, budget, theme, backup and restore, no page errors.
- 10 merge and repair checks: habits, ticks, spending, budgets, routine ticks, bill amounts and priorities merge across two copies; remote deletes; bad data is repaired or dropped.
- Sync client checked against a **mock** worker only: requests go only to `cal.jtradeats.workers.dev/drift/...`.
- Screenshots reviewed, dark and light, desktop and phone.

**IndexedDB cache patch (jsdom with a fake IndexedDB, 37 checks, all passed):** fresh start; migration of an old localStorage copy; reload from the cache; edits, refresh, unsubscribe and undo keep the cache in step; fallback when IndexedDB is missing; sync payload carries no subscribed events; an old cloud copy that still carries them does not pull them in; refetch when the cache is empty but an ETag is remembered; restore keeps cached calendars and the safety copy leaves them out; 12,000 events (4.8 MB as the old format) leave a 3 KB localStorage copy.

**Round 3 (jsdom, 21 checks):** currency formats for MYR, AUD, USD, SGD, JPY and a custom code; bad code rejected; money tab shows the currency button; priorities and habits cards have no placeholder text; + opens one input; adding, clearing and shrinking work. **Not tested on a device:** the safe-area header fix, pull to refresh, the 6px button gap and the new heading size (all need a real phone).

**Round 5 (jsdom: 39 checks in the main suite, plus 13 detection runs, 5 week-view checks and 4 smoke checks, all passed):** currency detection in 13 cases (9 time zones, 4 language-only cases), migration of old data (unmarked USD, kept AUD, pinned USD), picker pins a choice, a fresh state counts as fresh, money format; a test feed with a repeating event (one date deleted, one moved and renamed, one cancelled), a cancelled event and a normal one: first apply, same feed again (no changes reported), then deletes, renames and a moved date reach the calendar, exdates survive the cache reload, the one-time `.ics` import handles the same feed; ETag is sent soon after a full read and not after a manual refresh, a pull to refresh, or 30 minutes; undo keeps the refreshed calendar and still restores an unsubscribed one; every tab renders on desktop and phone layout; week-by-days chips are not matched by the phone rule. The same feed through the previous `cal.html` shows the bug (cancelled event still there, series replaced by the moved date). jsdom has no layout, so the phone result was checked by selector, not by pixels.

**Not tested:** the cache patch in a real browser (Chrome, Safari, Firefox, phone), IndexedDB quota or eviction on a real device, two tabs open at once, the live worker (the build sandbox could not reach it), real touch devices, Safari, and calendar apps subscribing to the `.ics` feed.

### Round 37: wallet and money redesign (26 Dec 2026)

Asked: an uplift of both tabs, easy to read at a glance and nice to look at, using the reference screenshots only where they make sense.

Built:
- Shared pieces: `moneyHero` (summary card), `ringHTML`, `donutHTML`, `shortMoney`, `bareMoney`.
- Wallet: summary card with a + for spending; bills with a paid / overdue / due bar, unpaid first; budget rings for budgeted categories and all bills; where it goes donut with the J / W split; spending grouped by day, 8 rows then expand (every row in exported pictures); six-month in and out bars; shorter calendar figures.
- Money: history line moved into the summary card (the "over time" card is gone); where it sits donut; retirement and debt-free tiles; section emoji in headers; empty sections as chips.
- A card with nothing to show is hidden. Unbudgeted spending appears in the donut, not in the budget rings.

**Checked:** headless Chromium with sample data at 360, 390, 820, 950, 1280 and 1440px, light and dark: no sideways scroll, no page errors; figures hidden by the eye; net worth popups; expand, fold, swipe and picture export. **Not tested:** iPhone or Safari, live sync, real exchange rates and prices, the share sheet, W with her own data.

Not built (new features): moving money between budgets, type-to-add box, savings goals on the wallet.

### Round 38: planner redesign and net worth swipe cards (26 Dec 2026)

Asked: the planner tab in the same design as wallet and money, without the sun and moon, with a layout to suit each goal; then, bank accounts seemed to have disappeared, the account lists could look better and be swiped like photos, sorted A to Z or by maturity.

Built:
- Planner: goal ring tiles; a summary card per goal; layouts chosen by the goal's shape (`goalShape`); this week; month bars and a one-month calendar in place of the year grid; cards fold. Sky and summit art and their page options removed.
- Accounts "missing": the list only showed the currency tab selected, and round 37 turned the other groups into small chips. No data was touched. The currency strip is gone from net worth and every account shows.
- One swipe card per group (`nwCard`): ring and share of each account, then one slide per account; dots, and arrows on desktop. Tap a slide to edit; delete is in that popup. The old row swipe is gone. Another person's linked item in the joint view has its own remove button.
- A retirement tile with nothing set up says so instead of standing blank; a folded tile no longer stretches to its neighbour.
- Fixed from round 37: a stray "\n" in the CSS had switched off the small currency line inside the donuts.

**Checked:** headless Chromium with made-up data at 360, 390 and 1280px, light and dark: no sideways scroll, no page errors; every goal shape, the empty and not-yet-started states, the 2026 goal page; popups from tiles, stations and accounts; slide position kept after a redraw and a fold; delete; joint view; amounts hidden by the eye. **Not tested:** iPhone or Safari, a real finger swipe, live journal feed, Apple Watch, sync, real exchange rates and prices.

### Round 39: compact bars and fixed deposits by date (26 Dec 2026)

Asked: why the gap right of the month amounts; more compact progress bars; one card for all deposits maturing on the same date.

Built:
- Month by month: the target column is left out when no month has a target (it was kept empty, which made the gap). Thinner bars, tighter rows, amounts sized to fit; the month bars in the summary card are shorter.
- A monthly money goal with no target set shows the month's amount only: no ring, pace or target figure.
- Fixed deposits: the ring and the slides are by maturity date. A date's slide has the total, days left and one line per deposit, each opening its own popup. A ring colour shared by several accounts is shaded so they can be told apart.

**Checked:** headless Chromium with made-up data at 360, 390 and 1280px, light and dark. **Not tested:** iPhone or Safari.

### Round 40: day view, habits and to-do in the new design (27 Dec 2026)

Asked: overhaul the day view, habits and the to-do, grocery and reminders tab to match planner, money and wallet.

Built:
- One summary card for the three, shared with the goal card's style (`tabHero`).
- Day view: the sun arc is gone. The week strip marks days with something ticked (tinted) or everything ticked (filled). Priorities are numbered; the number is the drag handle.
- Habits show as ring tiles (`habitTilesHTML`): the ring is the week or month so far, a filled middle means done that day. A leading emoji in the name is used as the picture.
- Habits tab: the sprouts are gone. Every habit's month grid is in one swipe card (`nwNav`, shared with net worth). Swiping a habit's header to delete is gone; the pencil does it.
- To-do: lists show counts, overdue is tinted, ticked rows are folded away.
- Saved pictures of a swipe card now show every slide (net worth too).

**Checked:** headless Chromium with made-up data at 360, 390 and 1280px, light and dark: ticking, priorities, fold, week strip, list switching, grocery swipe and clear, popups, page turn. **Not tested:** iPhone or Safari, a real finger swipe on the habit card, saving a picture to file, sync.

### Round 42: forex, alerts off, goal tiles, week strip (27 Dec 2026)

Asked: a foreign currency wallet on the Money tab; every alert able to be Off; goal tiles without name and percentage; the selected-day ring not to cover the next day; yellow in the week strip to mean today, with no red dot.

Built:
- Money: forex section. Rates now come from Frankfurter v2 (about 200 currencies; v1 had about 30).
- Alerts sheet: First and Third alert have Off (Second already did). With 1 and 2 both Off, all-day items no longer alert from them. Tapping a bell with 1 and 2 Off sets an at-time alert.
- Goal tiles: ring and icon only.
- Week strip: ring drawn inside the tile; yellow is today; ticked-day tints and the dot are gone.

**Checked:** headless Chromium with made-up data and made-up rates at 390 and 1280px, light and dark: no sideways scroll, no page errors. **Not tested:** iPhone or Safari, the live rate feed, sync, real notifications.

### Round 43: currency pills in the currency's colour (27 Dec 2026)

Asked: no colour dot on AUD / MYR / USD; the selected pill takes the currency's chosen colour, on wallet and money; the colour must be changeable.

Built: dots removed; selected pill filled with the colour chosen by the palette on the summary card, with a dark or white label to suit it. Wallet and money share one colour per currency.

**Checked:** headless Chromium at 390 and 1280px, light and dark: changing a preset and a custom colour, reset to default, both tabs, theme switch. **Not tested:** iPhone or Safari, sync.

### Round 44: pills, colour picker, yellow, day sky (27 Dec 2026)

Asked: currency pills with the same opacity and layout as the other pills; AUD colour hard to change; yellow turning brown or green; a day card that shows sunrise, morning, sunset and night, without the current time; then no time-of-day wording on it.

Built:
- Pills: same recipe as me / joint.
- Picker fault: tapping a preset did not switch off the custom wheel when the picker's field had another name (the header colour one), so the old custom colour was saved again.
- `headLight()`: yellow, gold and pale colours paint the card as picked, with dark text (header cards and goal cards).
- Day card: `daySky()`. Sunrise and sunset are worked out from the city of the device's time zone (`SKY_PLACES`; other zones are estimated from the UTC offset). The moon's phase follows the date; its path is illustrative. Today sweeps up to now once per opening; a tap plays one day and a second tap stops it. With reduced motion, taps step through the moments.

**Checked:** headless Chromium with made-up data at 390 and 1280px: ten times of day, tap and swipe on the sky, preset and wheel saving, yellow cards, pills light and dark, reduced motion, saved picture. **Not tested:** iPhone or Safari, sync, battery on a real phone.

## 7. Known limits and open items

- Reminders fire in the page while it is open. With alerts turned on (round 7) they also arrive when it is closed, if the timer and Worker variables are set up. Alerts cover the next 30 days and are refreshed whenever the planner is opened or changed.
- **Subscribed calendar parsing:** a series on several weekdays (`BYDAY=MO,WE`) is split into one weekly series per weekday. A repeating event keeps the clock time of its first date converted to the device zone, so across a daylight-saving change in the source zone the converted time can be an hour off. A time zone name the page does not know (not IANA, not in its Windows-name table, no `(UTC+hh:mm)` in it) is shown as written. `RANGE=THISANDFUTURE` edits are not handled.
- Round 5 changes were tested in jsdom only, not on a phone, not against a live calendar feed, and not through the live worker.
- Grid drag is mouse only. On touch the grid scrolls.
- Bills and income are hidden in the year timeline until chosen in the legend.
- The file is still called `cal.html`, and internal names still start with `drift` (kept for old data and links).
- **Cache patch limits:** subscribed events still sit in the undo snapshots and in `deepCopy(state)` on every edit, so very large calendars cost memory and time per edit (not a storage problem). Two tabs open together each keep their own copy of the cache and the last write wins. If IndexedDB writes fail, a toast says so and the calendars refetch next time. Backup export still includes subscribed events, so a large subscription makes a large backup file. Browsers can evict IndexedDB under disk pressure; the page then refetches.
- The reels do not show how the originals were built, so the layout of plan, habits and money is an interpretation of the screens, not a copy.
- A subscribed event can be edited in the form, but a full refresh puts the feed's title, dates, times and location back (section 9).
- Not built: the "Reset" screen from the Life Planner reel (no separate reset flow yet). Push notifications are built (round 7 onward).

## 8. Files

### 8.1 Repo root (pages)
| File | Status | Notes |
|---|---|---|
| `cal.html` | **Rebuilt (this project)** | The planner. About 6,700 lines, one file, no external requests except the optional worker. Includes the IndexedDB subscription cache (section 4). |
| `index.html`, `live.html`, `news.html` | Unchanged | Read only, for style and behaviour. `news.html` is the favicon reference. |

### 8.2 `worker/` folder (shared with the dashboard)
The folder holds two Workers that do not touch each other's code. They share one D1 database.

| File | Belongs to | Status | Notes |
|---|---|---|---|
| `worker/src/cal.js` | Planner | Changed | Entry point for the `cal` Worker. Sends `/drift/push/*` to `alertRoute`, the rest of `/drift/*` to `driftRoute`. Replies 404 JSON otherwise. |
| `worker/src/drift.js` | Planner | Changed | Sync, private calendar feed (`.ics`), and guarded `.ics` subscription proxy. Round 7: exports three helpers for the alert code. |
| `worker/src/cal-alert.js` | Planner | **New** | Alert subscriptions, reminder-time list, due-alert sender, `/drift/push/*` routes. |
| `worker/src/cal-push.js` | Planner | **New** | Web Push encryption and VAPID signing. |
| `worker/cal-build-standalone.mjs` | Planner | **New** | Rebuilds `cal-standalone.js`. |
| `worker/cal-vapid-keys.mjs` | Planner | **New** | Makes the alert key pair. |
| `worker/test/cal-alert.test.mjs` | Planner | **New** | Alert and push tests. |
| `worker/src/cal-clock.js` | Planner | **New** | Durable Object alarm that sends due alerts without a cron slot. |
| `worker/src/cal-quick.js` | Planner | **New** | Quick log link and inbox. |
| `worker/src/cal-quote.js` | Planner | **New** | Stock and coin prices for the Money tab. |
| `worker/src/cal-widget.js` | Planner | **New** | Widget summary and read-only link. |
| `cal-widgets.js` (repo root) | Planner | **New** | Scriptable script for the Home Screen widgets. |
| `worker/test/cal-clock.test.mjs`, `cal-lock.test.mjs`, `cal-watch.test.mjs` | Planner | **New** | Timer, encryption and backup, and workout tests. |
| `.github/workflows/worker-tests.yml` | Both | **New** | Runs the Worker tests when a file in `worker/` changes. |
| `cal-sw.js`, `cal.webmanifest` | Planner | **New** (repo root) | Service worker (alerts and a saved copy of the page, scope `/cal.html`) and install manifest. |
| `.github/workflows/cal-alerts.yml` | Planner | **New** (optional) | Timer that calls the tick route every 5 minutes. |
| `worker/cal-standalone.js` | Planner | Changed | `cal.js`, `drift.js`, `cal-alert.js` and `cal-push.js` as one file, to paste into the Cloudflare dashboard editor. Generated, so edit `src/` first. |
| `worker/wrangler.cal.toml` | Planner | Changed | Worker name is `cal`. Binds D1 as `DB`. |
| `worker/README-cal.md` | Planner | Changed | Deploy steps (browser and terminal), routes, test command. |
| `worker/test/drift.test.mjs` | Planner | Changed | 8 tests against a local SQLite stand-in for D1. |
| `worker/src/index.js` | Dashboard | Not touched | Dashboard Worker entry. Named in the README; not opened here. |
| `worker/wrangler.toml` | Dashboard | Not touched | Dashboard Worker config. Named in the README; not opened here. |

### 8.3 What the two projects share
- **Same D1 database** (`market-dashboard`), bound as `DB` in both configs. The planner only creates and uses tables starting with `drift_`: `drift_sync`, `drift_chunks`, `drift_revs`. Do not reuse that prefix for dashboard tables.
- **Same repo and the same browser keys** for theme and layout (`wss_theme`, `wss_viewmode`).
- **Different Workers and addresses:** dashboard Worker via `wrangler.toml`; planner Worker `cal` via `wrangler.cal.toml` (always pass `-c wrangler.cal.toml`, or you will deploy the dashboard config).
- `keep_vars = true` is set, so variables added in the Cloudflare dashboard survive a deploy.
- Deploy planner: from `worker/`, `npx wrangler deploy -c wrangler.cal.toml` (or paste `cal-standalone.js` in the editor and add the `DB` binding).
- Quick check after deploy: open `https://cal.jtradeats.workers.dev/drift/sync?head=1`. Expect `{"error":"Add a valid Drift sync key to continue."}`. If it says "Sync storage is not set up", the `DB` binding is missing or misnamed.
- The old `drift-cal` Worker, if it was ever deployed, can be deleted once `cal` answers that check. The data is in the same tables, so a device keeps its sync key.

### 8.4 Routes (planner Worker)
- `GET /drift/sync?head=1` quick head check (bearer key)
- `GET /drift/sync` latest copy · `GET /drift/sync?rev=N` older copy for merging
- `PUT /drift/sync` save a new revision
- `GET /drift/push/key` public alert key · `PUT /drift/push/subscription` · `POST /drift/push/unsubscribe` · `PUT /drift/push/alerts` · `POST /drift/push/test` (bearer key) · `POST /drift/push/tick` (bearer `CAL_TICK_SECRET`)
- `POST /drift/sync/delete` delete the cloud copy
- `POST /drift/feed/rotate` new calendar feed token
- `GET /drift/calendar/<token>.ics` private read-only feed (calendar name "J. planner")
- `GET /drift/ics?url=<https link>` guarded read-only proxy for subscribing to other calendars
- `POST /drift/quick/token?who=j|w` make a quick log link (bearer key) · `POST /drift/quick/<token>` log one line (no key) · `GET /drift/quick/inbox` · `POST /drift/quick/done` (bearer key)
- `/drift/widget/*` widgets · `/drift/quote` prices · `/drift/hook/token`, `/drift/workout/<token>`, `/drift/inbox` workouts · `/drift/backup*` backup link

### 8.5 Favicon and previews
| File | Notes |
|---|---|
| `icons/planner-favicon-32.png` | 32×32, transparent, green. Tab icon (already embedded in `cal.html`). |
| `icons/planner-favicon-512.png` | 512×512 master. Re-export other sizes from this. |
| `icons/planner-preview-month.png`, `planner-preview-plan.png`, `planner-preview-habits.png` | Dark desktop screenshots. |
| `cal-plan.md` | This file. |

### 8.6 Source and test files used to build (not part of the repo)
These lived in the build workspace only and were **not delivered**. `cal.html` is the built result of them. If you want to keep editing by pieces instead of editing the single file, ask for them to be packaged.
- Build: `assemble.py`, `a_head.html`, `a_css2.css`, `b_consts.js`, `b_icon.js`, `c_art.js`, `d_render.js`, `e_init.js`, `f_model.js`, `g_views.js`, `h_views.js`.
- Tests and previews: `seed.py` (sample data), `shot3.py` (screenshots), `func3.py` (browser checks), `sync.py` (mock worker), `cal_hook.html` (merge tests).
- Inputs: the earlier `cal.html` ("Drift" version) and the files and zips listed in section 2.

## 9. Not built (checked against the repo, 26 Dec 2026)

Checked by reading and searching the code at commit 2d45d04. The planner Worker tests (36) passed. Nothing here was tried on a phone. Round 37 (wallet and money redesign) is recorded from its own notes: its code is not in that commit.

**Money tab**
- Holdings grouped under a broker account, and average cost.
- Property linked to its loan, and debt linked to its bill.
- Deposit maturity dates on the calendar (the Money tab shows them).
- The net worth goal reading the Money tab total (readings are still typed in).
- Moving money between budgets.
- A type-to-add box.
- Savings goals on the wallet.

**Goals**
- Shared goals (the "shared by both" switch).
- Saving your own template.

**Subscribed calendars**
- The local override layer (rename, move, location, "reset to original", "changed upstream" badge). Today an edit is overwritten by the next full refresh. Deleting does work and stays deleted.
- "Copy to my planner".
- Local-only extras that survive on every device: notes, done tick, colour, reminders.
- Two-way sync (CalDAV or Google API): decide later.

**Storage and sync**
- Shared lists stored item by item (sync still saves the whole planner; near-live sync is built).
- Subscribed events kept out of undo snapshots and `deepCopy(state)`.
- Cross-tab handling for the calendar cache.
- `navigator.storage.persist()`, and cache size shown separately.
- Vision board photos moved out of localStorage.

**Smaller items**
- The "Reset" screen.
- Removing a currency from the wallet list.
- Page swipe on vision.
- Planner empty state and the "this year" label (never settled).
- `README-cal.md` setup steps for quick log, widgets and prices.
- Tests for the quick log, widget and price routes.
- Strava: waiting on the owner (paid API).

**Built, but no live test is recorded here:** alerts without cron (`cal-clock.js`), Apple Watch workouts, the backup link Shortcut.

### 9.1 Built from this list

**Quick log, including Back Tap (round 33, 24 Dec 2026; owner confirmed Back Tap done, 26 Dec 2026).** `worker/src/cal-quick.js` reads one line of text (grocery, spend, bill, reminder, to-do) and holds it in an inbox; `cal.html` files it (`loadQuick`). This replaced the 22 Dec design (menu, amount prompt, location, quick token).

- **Link:** Sync and calendar > Sync & Encryption > Quick log > Make link. One per person (J or W). It can only add. Making a new link replaces the old one.
- **Shortcut sends:** `POST` to the link, JSON body with `text` and `date` (`yyyy-MM-dd VV`). The time zone sets the currency unless the line names one. The reply's `msg` says what was logged.
- **Back Tap:** Settings > Accessibility > Touch > Back Tap, then choose the Shortcut.
- **Follow-up:** a spend reuses the category last used for that name, or takes a category word at the end of the line; spending rows show the owner mark; quick-logged entries set "Assign to" from the link.

**Ticking off by Back Tap (27 Dec 2026; not run on a phone).** The same Shortcut and link also tick things off. `bought X` ticks a grocery item (adds it as bought if none fits; with a price it stays a spend). `done X` (also did, completed, finished, ticked, tick off, check off) ticks a to-do, reminder, bill, habit or grocery item; `done habit X`, `done reminder X`, `done todo X`, `done bill X` narrow it. `paid X` with no number ticks a bill. Commas separate items; `yesterday` at the end dates the tick. Every word said must be in the title (plurals ignored; a habit name may also sit inside what was said); an exact title wins; two or more fits tick nothing. The other person's to-dos and reminders are left alone. Routines, yearly items and goals are not covered.

**Capitals (27 Dec 2026; not run on a phone).** To-dos and reminders now follow the grocery rule, typed or quick-logged: each all-lowercase word gets a capital first letter, words with any capital stay as typed. Other fields are unchanged.

**Emoji habits (29 Dec 2026; not run on a phone).** A habit's emoji now ticks it (`💩`, `done 💧`, `💩💧`; skin tone and gender ignored). A habit with no name also answers to everyday words for its emoji (`MARK_WORDS` in `cal.html`, e.g. 💩 poop, 💧 water, 📚 read), said exactly. For any other word, give the habit that name and tick Hide name on day view. Page only; the Worker is unchanged.

**Habit phrases and swipe (27 Dec 2026; not run on a phone).** `habit X`, `X done` and a bare habit name (also past tense) tick the habit; `X done` that fits nothing stays a to-do. Swipe: the first button stretches with the pull and its icon moves to the row edge past the finishing point; a short pull holds the buttons open, a long unfinished one snaps back.

**Widgets (round 35).** Scriptable script `cal-widgets.js`, view only. 26 Dec 2026: the calendar widget is plain white in light mode; dark mode and the other widgets are unchanged (not run on a phone). 26 Dec 2026 (later, not run on a phone): today's date is a rounded 20×11 pill in one bright red (`#FF3B30`) in both modes, with 1pt of air inside the 13pt date line and the 3pt gap to the events kept, so it touches neither the weekday row nor the events. Every event chip now uses one width and starts at the top of its line, and the colour bar is as tall as the title's lines, so a two-line Shift entry no longer has a bar that sits off the one-line entries. 26 Dec 2026 (later, not run on a phone): the weekend date numbers (Sunday and Saturday columns) are the same bright red `#FF3B30` in both modes; before, Sunday was the muted page red and Saturday was the text colour.

### 9.2 Design notes for the subscribed calendar items

Discussed 19 Dec 2026. The IndexedDB cache was done first because the rest builds on it. Order below is the suggested build order.

**Editing subscribed events (local only, never written back to the source calendar)**
(Round 5 note: subscribed entries can now carry `exdates`, and a moved or renamed single date is its own entry with uid `UID#original-date`. The override layer below should key on those uids and treat `exdates` as part of the upstream state.)
1. **Override layer.** A small map keyed by `subId | uid | original date`, holding only the changed fields, applied when drawing. Refreshes keep updating the base event and the override stays on top.
   - Delete: a hidden flag (a "tombstone"). Undo already exists.
   - Edit date and time, name and location: store only what changed, plus a hash of the upstream event at edit time. Show a "changed upstream" badge if the source later changes. "Reset to original" removes the override.
   - Repeating events: first version covers "this occurrence" (delete, rename, location, time of day, move one date). Whole-series edits and moving a series start come later.
   - Orphaned overrides (the source dropped or renamed the event) are kept for about 30 days, then removed.
   - Overrides are tiny, so they live in localStorage and go in the sync payload.
2. **"Copy to my planner".** Turns a subscribed event into a normal local entry and hides the original. Escape hatch for anything the override layer cannot do.
3. **Local-only extras** on subscribed events: notes, done tick, colour or type, reminders.
4. **Merged read path.** Before step 1, audit every place that reads `state.entries` directly, so overrides apply everywhere (month, plan, year, to do, reminders, feed).

**Creating events**
- Creating already works and makes a normal planner entry. It does not belong to the subscribed calendar and the source never sees it.
- Open question: an optional tag so a new entry takes a subscribed calendar's colour and filter group. Still local only.
- Open question: whether edited subscribed events should appear in the planner's own outgoing feed (default: no).

**Other ways to get calendar data (decide later)**
- One-time `.ics` import (already built). Check first how re-importing treats edited events before relying on it.
- Two-way sync for one calendar you own: CalDAV (iCloud, Fastmail, Nextcloud; app password) or the Google Calendar API (OAuth, token kept on the worker). Microsoft Graph for Outlook (work accounts often block it). Only worth it for a specific calendar you must edit at the source.
- Planner feed subscribed from Google or Apple Calendar: already available, one way, planner to phone.

**Cache follow-ups**
- Keep subscribed events out of the undo snapshots and out of `deepCopy(state)`.
- Cross-tab handling for the cache.
- Optional `navigator.storage.persist()` to protect the cache from eviction (Firefox shows a prompt).
- Show cache size separately from the localStorage meter.
- If it ever matters: move all persistence to IndexedDB (a bigger refactor, because `persist()` is synchronous with rollback).

**Currency follow-ups**
- Per-entry currencies without conversion are built (round 11). Wallet amounts are never converted: the user wants currencies kept apart. The Money tab (round 27) does convert for its net worth total.
- Round 12: `state.currencies` keeps every added or used currency (built-in five included) so a wallet does not vanish on switch. Removing a currency from the wallet list is still not built (it only hides when it is not active, not added and has no data). The trading goal side stays USD.
- Maximum-scale viewport tag on the phone layout: built (not tested on a device).

### 9.3 Parked: Google Drive backup for each person (discussed 2 Jan 2027; **do not build until the owner asks**)

**Purpose.** People without the owner's sync key keep their planner only in their browser. This would give them a copy in their own Google Drive. There is no Google Drive backup or sync in `cal.html` today.

**Design**
- A **Back up to Google Drive** button beside the existing export. Backup only, never a second sync.
- Browser to Drive directly. No Worker change; `CAL_SYNC_ID` does not affect it. The iCloud Shortcut (which reads the Cloudflare cloud copy) is unchanged.
- Dated files in the format the existing import reads. Permission: `drive.file` only (files the page itself made).
- No silent daily run: Google's browser access is short-lived and renewing it needs a tap. Show "last backed up N days ago".

**Encryption**
- Encrypt on the device before upload, as `live.html` does for its journal mirror. Never upload a readable copy.
- Each person chooses a passphrase; ask for one if they have none (no sync key). A forgotten passphrase cannot be recovered.
- A profile PIN only locks the screen. It does not protect the file.

**Restore and profiles**
- Before restoring, warn and save a copy of the current data: on a synced device the restored (older) data could spread to the other devices.
- The file should hold only what the signed-in profile can see, not the other profile's private data.

**Setup**
- Other people need no API keys, folders or sharing settings: sign in, approve, choose a passphrase.
- Owner, once: `live.html` already has a Google OAuth client ID that asks for `drive.file`, so `cal.html` on the same site can likely reuse it.
- In Google Cloud > Google Auth Platform > Audience: in **Testing**, only listed test users (up to 100) can sign in. Publishing opens it to any Google account; Google may require verification (app name and logo, or sensitive permissions).

**To test first:** Google sign-in pop-up from an iPhone Home Screen app.

**Open question:** offer it only to people without a sync key, or to the owner too as a second backup?

## 10. Naming rule

Existing files keep their names (`cal.html`, `cal.js`, `drift.js`, `drift.test.mjs`, `cal-standalone.js`, `wrangler.cal.toml`, `README-cal.md`). Nothing is renamed. **Every Worker file for the planner must have `cal` in its name** (confirmed 19 Dec 2026), for example `cal-alert.js` or `cal-overrides.js`, so the planner and the news Worker never pull each other's files. Use `cal-` with the hyphen: the news Worker already has `fvcal.js` and a `POLL_CAL` job, and `cal-` cannot be mistaken for those. New files in round 7 follow it (`cal-alert.js`, `cal-push.js`, `cal-build-standalone.mjs`, `cal-vapid-keys.mjs`, `cal-alert.test.mjs`). The one existing planner Worker file without it is `src/drift.js` (imported only by `cal.js`; the news Worker's `index.js` does not import it). Renaming it to `cal-drift.js` would also mean changing the import in `cal.js`, the test import, `README-cal.md` and regenerating `cal-standalone.js`; not done unless asked. Every file that belongs to the planner is listed in section 8; add new ones there.

## 11. Housekeeping

- Everything is stored in the browser. The page has no passwords, keys or tokens in it. The sync key is typed in by the user and stays in the browser.
- The D1 database id in `wrangler.cal.toml` is not copied into this file. Keep it out of anything shared.
- Keep work or customer data out of this planner. It is a personal tool, not a company system.
- Before relying on it, get a human review and a basic security check of the worker (key handling, the `.ics` proxy guard, feed tokens).

## 22 Dec 2026
No owner initials on calendar/schedule. Add-<type> titles. Custom dropdown. Blank goal per profile. Colour wheel in top layer. Confirm on other profile's to-do/reminder. Location in week-by-days. J only: delete cloud copy, W's sections. Up to 2 alerts per entry. Push always shown; failed sends retried.
Add sheet matches edit (fixed header/footer). To-dos and bills only in Tasks & bills (day, month). Week view text sizes match day view. New year starts with no goal. Alerts live in the more menu. Goals page redesign: proposed, not built.
Goals page: named goals per year as pills; layouts add-up, start-to-target, milestones; J's trading goal carried over; empty skeleton. All add sheets use a fixed header. Fixed alert crash for entries without custom alerts.
Goals page (summit and sun/moon removed in round 38): restored summit climb, sun/moon, year timeline, journal, costs. Each goal chooses which blocks show. J's trading goal uses the original page.

---

## 12. Goals redesign (designed 22 Dec 2026)

This repo is public, so personal targets are not written here.

"Decided" means the owner said so. "Proposed" was suggested in the discussion and not yet confirmed.

### 12.1 Decided
- Goals are annual and measurable: at year end you can see how far you got. Each profile has several, of different kinds.
- No AI in the page. Everything is pre-coded; the person only answers.
- A new year must need no code change.
- Fitness and wealth recur (repeated or with new targets). Hobbies, skills, knowledge and travel come later.
- Trading: a monthly income goal in USD, built up month by month to a December target. Trading tools and learning costs are USD too.
- Net worth goal is in MYR. If not reached in a year, the progress counts towards the next.
- Both Hyrox goals are different races: one is "finish" (mixed doubles), one is a time target.
- Trading profit is pulled from the trade journal (`index.html` data), not typed twice. No journal text or reflections.
- Paper trades count for now; the goal itself needs real profit.
- Workouts come in by the free route (Shortcuts automation). Setup walkthrough wanted later.
- A net worth tab comes later (yearly net worth, big-ticket items). `cal` is to be the one place for household admin.
- Widgets later for to-do, goals, calendar, reminders, grocery and more, editable without opening the page, with live sync: the planner is a household tool.
- It stays completely free to run.
- Back Tap (double or triple) logs expenses and more into the money tab.

### 12.2 Design (proposed)

Built in 12.7 and later rounds, except shared goals.

- **Code the shapes, never the goals.** A goal is saved data: name, year, area, shape, unit, start, target, weekly action.
- **Five shapes:** total built up, number that moves, how often, milestones, made of parts.
- **Switches:** monthly targets, stay under a limit, shared by both, carry into next year.
- **Areas** (Fitness, Wealth, Travel ...) with their own name and colour replace the fixed Money / Health / Hobby types. An area keeps its history across years.
- **Templates** are ready-filled goals; they are suggestions, not limits.
- **Explore goal:** a session count with a review date; then set a real target or drop it.
- **Overview:** every goal as a percentage with a "should be here today" mark.
- **Weekly action:** one thing fully in your control per goal, on the calendar, linked to that goal.
- **Year end:** carry on, start again with a new target, or retire. Past years stay viewable.
- **Monthly targets are fixed in January.** A missed month is never added to later ones.
- **December trading result = that month's trade results after fees minus that month's tool costs.** One-off course fees count in the year total only. Paper is drawn differently, and the December pass is judged on live accounts.
- **Hyrox finish:** nine rows (running and eight stations), each "done in training / your share". **Hyrox time:** a split budget per row plus transitions; estimated finish is the sum of the latest splits (use splits done tired). Stations: SkiErg 1000 m, sled push 50 m, sled pull 50 m, burpee broad jumps 80 m, row 1000 m, farmers carry 200 m, sandbag lunges 100 m, wall balls 100 (hyrox.com, read 22 Dec 2026). Doubles run every km together and split stations freely.
- **Net worth tab:** assets and debts monthly, big-ticket items owned and planned; the net worth goal reads from it. Needs exchange rates typed in for one MYR total, and automatic backups.
- **Admin scope rule:** it belongs in `cal` only if it has a date, an amount or a goal.

### 12.3 Constraints found (22 Dec 2026)
- *(Fixed 23 Dec 2026, see 12.8.)* **The cloud copy is not encrypted.** No encryption is in the sync code, so the line in section 9 saying the page "merges and encrypts state" is not correct. The PIN only locks the screen.
- Before net worth: encrypt net worth and personal data. Shared lists stay readable by the Worker so widgets can use them.
- **Sync is near-live while the page is open** (corrected 23 Dec 2026): it pushes about half a second after an edit and checks for changes every 12 seconds. Widgets still need lists the Worker can read without opening the page.
- The cloud keeps only the last 8 saves, so it is not a backup.
- A web page cannot make a widget or read Apple Health. Free route: Shortcuts buttons for adding and ticking, Scriptable for view-only widgets, a Shortcuts "Apple Watch Workout" automation that logs type and date. Ticking inside a widget needs a native app (paid developer account); widgets have no text fields.
- Free limits: Cloudflare Workers free plan (100,000 requests a day, 10 ms CPU each) and D1 free plan, shared with the dashboard Worker. GitHub Actions timers can run late and stop after 60 days without repo activity.
- The journal's Drive mirror is readable by anyone with the link and holds reflections. Never put net worth in it.

### 12.4 Back Tap changes to section 9
Superseded by the one-line quick log (section 9.1).

- Double tap: expense (amount, item, category, **currency**, since location guesses wrong for USD subscriptions). Triple tap: menu for to-do, reminder, grocery.
- One token and Shortcut per person, so entries carry who added them. A "Trading" category also counts as a trading cost.

### 12.5 Build order
1. Goals page (shapes, areas, templates, overview, weekly action, journal feed, year end). Done.
2. Back Tap quick log and workout automation. Done.
3. Shared lists stored item by item; live sync. Live sync done; item-by-item not built.
4. Widgets. Done (view only).
5. Encryption (done 23 Dec 2026, moved up), then net worth tab. Done.

### 12.6 Open
- Net worth: personal, joint or both? Answered: both (round 27).
- Do both people wear an Apple Watch?
- Is a tap that opens a prompt enough for widgets? Widgets were built view only (round 35).

### 12.7 Built (23 Dec 2026): step 1, the goals page

- Built in `cal.html`: the five measures (total built up, number that moves, how often, milestones, parts), monthly targets, stay-under limit, templates plus Blank, areas and colours, overview with pace mark, weekly action linked to calendar entries (`goalId`), year end (Carry on / New target / Retire), review date for a new hobby, trade-journal profit with live and paper split.
- Trading headline is the current month against the December target, so it restarts at zero on the 1st.
- Not built yet: shared goals, saving your own template. (Net worth tab built in round 27.)
- Tested in desktop Chrome at phone and desktop widths with a stand-in journal feed. Not tested on an iPhone or against the live feed.

### 12.8 Built (23 Dec 2026): encryption and backups

Decided by the owner: one household passphrase; the calendar feed carries titles, times and places only (notes and amounts stay in cal); daily cloud copies; an iCloud copy.

- `cal.html`: passphrase set, unlock and change; the cloud copy is encrypted before upload; a device that cannot open it sends nothing; locked backup file (readable export still offered); restore a daily copy; backup link.
- `worker/src/drift.js`: daily copies (30 days), backup link routes, new tables `drift_snaps`, `drift_snap_chunks`, `drift_backup`. New test `worker/test/cal-lock.test.mjs`.
- Setup, routes and the iCloud Shortcut: `worker/README-cal.md`.
- Not encrypted: the calendar feed, alert titles and times, and data in the browser itself. The PIN is still only a screen lock, and both people can read everything.
- Older readable cloud revisions roll off after 8 saves. Daily copies and locked files keep the passphrase they were made with.
- Storage: 30 daily copies of a planner with many photos could reach a large share of the 500 MB D1 database shared with the dashboard.
- Later widgets need their own readable lists; encryption does not block that.
- Tested: Worker tests, and two simulated devices against the Worker code. Not tested on an iPhone, the live Worker or the Shortcut.

### 12.9 Built (23 Dec 2026): workouts from Apple Watch, journal status line

- A Shortcuts automation posts each finished workout to the `cal` Worker; the page files it into goals that have **Count Apple Watch workouts** ticked, once the planner is unlocked, and clears it from the Worker after the cloud copy holds it.
- A ticked calendar entry and a watch workout on the same day count as one session.
- The journal line now shows when it was read, how many trades fall in the goal's year and the latest trade date.
- Setup and routes: `worker/README-cal.md`. Tables `drift_hooks`, `drift_inbox`; test `worker/test/cal-watch.test.mjs`.
- Tested with simulated devices against the Worker code. Not tested with a real watch, iPhone or Shortcut.
- Strava: not built. Its API has needed a paid Strava subscription since June 2026, against the free-to-run rule. Waiting on the owner.

---

### Consistency pass (23 Dec 2026)

Rule: one planner, so the same gesture does the same thing on every tab.

- Swipe follows the side chosen in Swipe actions (right side of rows now set by section 0.5). Delete and edit on every swipeable row; done and snooze only where they apply; archive or restore sits beside delete on calendars.
- Now swipeable: bills and income, wallet entries, routine headers (habit calendars sit in a swipe card since round 40, so they are edited and deleted from the pencil). Priorities keep × (the row is a text box).
- Delete in a popup asks first; swipe or × deletes at once with an undo button.
- The other profile's to-do or reminder prompts before delete, snooze, bell or goal too.
- One close button per popup. "No end date" is now "One day only". The app opens on the current year.
- Still open: page swipe on vision, planner empty state and "this year" label. Since settled (checked 26 Dec): a wallet entry tap opens its details, habits swipe turns the page, the weekly count is a "How often" dropdown, and to-do adds through + like the other cards.

### Removed calendars coming back (23 Dec 2026)

- Cause: the Worker keeps 8 revisions. A device whose last synced revision was pruned (or could not be fetched) merged with no base, which is a union.
- Fix: a previously synced device with nothing unsent now takes the cloud copy. Removed calendar ids are kept in `removedSubs` and filtered out of every merge.
- Each device also keeps its own last synced copy (IndexedDB `cal_syncbase`) and merges against that first, so deletions of any kind survive pruning. Update both phones and sync each once.
- New features follow the consistency rules: icon buttons, in-app confirmation (no system alerts), popup add for dated items. Also done: wallet entries open details first, habits and vision swipe between months (not on the board itself), goal "How often" is one list, the empty planner is a "goals +" card.

### Sync & calendar page (23 Dec 2026)

- Calendar rows: colour dot, eye, pencil; compact height. Pencil and + open a popup stacked above Sync & calendar (name, link, colour).
- Calendar swipe: see section 0.5 (sides swapped in round 24). Delete still asks first.
- Section renamed Sync & Encryption; each setting is one row. Sync icon hover shows "last synced" time.

### Round 24: calendar fixes and assigning (23 Dec 2026)
- Month grid spacing, no busy tint, colour wheel for calendars, drag to reorder calendars, shorter sync status, year stepper on calendar, goal years to 2099, + in to-do and reminder headers, calendar swipe sides swapped.
- Assigning: swipe icon and menu, badges, own mark in Profile, "Assign to" and fixed bar in the edit sheet.
- Checked: JavaScript syntax only. Not tried in a browser or on a phone.
- Then brought into line: badges on month chips, + popups for grocery and yearly, month label replaces "today", no tint in the year view.

### Round 25: goal graph, fill-in year grid, costs (24 Dec 2026)

**Goal page, top to bottom (round 38):** goal tiles, summary card, then the layout for the goal's shape with its costs, this week, month bars and calendar, journal.

**Goal card.** Three stats and a graph of the monthly target (dashed) against actual, with paper months as squares. It replaces the stepped month bars and week rows. The same layout serves every goal type.

**Year grid.** Days across, months down, with a count of filled days per month. Each goal has "A day fills when" in its editor:

| Goal | A day fills when | How it gets there |
|---|---|---|
| Trading | A trade was made (paper is lighter) | Automatic, from the trading journal (J only) |
| Weight loss, Hyrox, workouts | A workout was done | Automatic, from Apple Watch (needs sync on). Tap a day to add by hand |
| Savings | Money was added | Tap the day, enter the amount |
| Spending limit | Money was spent | Automatic, from the Money tab. It counts every money-out entry in the goal's currency, because the Money tab is shared |
| Net worth | A reading was logged | Tap the day, enter the reading |
| Books, certification, hobby | A session was done | Tap the day to fill or clear it. A finished book or course also fills its day |
| Places and other milestone lists | A milestone was done | Tick the milestone |

A dot marks a day with an entry that does not fill it, such as a weigh-in.

**Costs.** The earlier form and ledger are back. A cost can repeat monthly, quarterly, half-yearly or yearly, with an optional end date; blank means it repeats forever. A repeat counts only once its date arrives. Cost rows swipe for edit and delete like other rows.

**Also in this file, from the repo's `cal.html` and not recorded here before:** new habits and vision tab icons, a profile colour and uploaded icon in Profile, and one vision board per year. They were carried over as they were and not tested in this round.

**Before using it:** reload every device after uploading. An older copy of the page drops the repeat settings of goal costs when it saves.

**Checked:** JavaScript syntax; headless Chrome at 390 px and 1200 px, light and dark; J, and creating a goal as W; merging two devices' new goal entries in code.

**Not tested:** a real iPhone or Safari, a real Apple Watch feed, the live trading journal feed, the live Worker and sync between two real devices. Worker tests were not run; no Worker file changed.

### Alerts without cron (24 Dec 2026)

- Cause: no free Cloudflare cron slot, and the GitHub Actions timer (set to 5 minutes) ran far less often.
- Fix: `worker/src/cal-clock.js`, a SQLite-backed Durable Object. Its alarm is set to the earliest unsent alert; alert upload, subscribe, test and tick re-arm it. A failed send retries after 60 s; the 6-hour drop rule is unchanged.
- `.github/workflows/cal-alerts.yml` is now only a backup and can be deleted once alerts are confirmed.
- Tested against a stand-in alarm and database. Not yet tested on the live Worker or a phone.

Net worth tab (built in round 27; open items in section 9): personal first; a joint view later, where items are added directly or linked from personal (linked, not copied).

### Round 26: screenshot export (24 Dec 2026)

- **Asked by the owner:** export the cards picked (one or many, from any tab), select or unselect calendars and colours, looks like the planner itself, light or dark, share sheet and download.
- **Where:** more menu, image icon. Starts with the current tab's cards, current calendar filters and theme.
- **How:** the real cards are redrawn with the filters and cloned into a hidden frame with its own theme, then saved as PNG. Add buttons and board tools are hidden. Nothing is saved or changed in the planner. New `section.card` cards appear in the picker without extra code.
- **Calendar:** month, week and day, using the date now selected.
- **Filters:** calendars, colours, types. Grocery items have none, so they always show.
- **Library:** modern-screenshot 4.6.6 (MIT), inside `cal.html`; no outside request.
- **Checked:** headless Chromium at 390 px and 1200 px, all cards, both themes, download. **Not tested:** iPhone or Safari, the share sheet, photos on the vision board.

### Round 27: money (net worth) tab (24 Dec 2026)
- Wallet stays shared and unchanged. `nw` is personal, `nwj` is joint. Joint pulls are links (`owner|id`, percent); nothing is pulled by default.
- FX: Frankfurter, daily. Stocks and coins: Yahoo Finance through `worker/src/cal-quote.js` (`/drift/quote`), codes only.
- Added same day: tide hero, allocation bar, history graph (a point is recorded when something is saved), colours per item and section, editable sections, debt repayment and payoff, swipe.
- Not built yet: holdings grouped under a broker account, average cost, property to loan link, debt to bill link, deposit maturity on the calendar, net worth goal reading this total.

### Round 28: week by days (24 Dec 2026)

- **Asked by the owner:** keep the phone week view as it is, except open it on today, and put each day's tasks first.
- **Order:** in each day card, everything with a tick circle (tasks, reminders, bills, income) comes before events. Each group keeps its time order. Same on desktop.
- **Open on today (phone only):** on opening the calendar tab, week or days, pressing today, starting the app, PIN unlock, or returning after 5 minutes away. Today's card sits under the header; spacing is added below so Friday and Saturday can reach the top. Paging to another week does not scroll, and the first touch releases the position so ticking does not jump. Hours view unchanged.
- **Checked:** headless Chromium, phone and desktop widths, Sunday, Wednesday, Friday, Saturday. **Not tested:** iPhone or Safari.

### Round 29: period bar, money icon, routines (24 Dec 2026)

- **Asked by the owner:** remove the year beside the calendar date; keep the date and day / week / month bar on screen while scrolling; routines ticked one day must not need unticking the next; money bag icon on the money tab.
- **Routines.** Ticks were already stored by date. The page did not redraw when the date changed, so an app left open showed yesterday's ticks (reproduced). It now checks on return, on focus and every 30 s.
- **Checked:** headless Chromium at 390 px (light and dark) and 1200 px: bar stays put when scrolled, view toggles, date tap, next week, midnight rollover, no page errors. **Not tested:** iPhone or Safari, landscape phone, the live Worker. No Worker file changed.

### Round 30: desktop week in 4 x 2 (24 Dec 2026)

- **Asked by the owner:** desktop only, as described under 0.4. Replaces the seven columns from round 28.
- The tasks card scrolls past about 440 px; image export shows it in full.
- **Checked:** headless Chromium at 1440 px (light) and 950 px (dark): card order, ticking in the tasks card, no sideways scroll; phone week markup identical to round 29. **Not tested:** Safari, the image export of this view.

### Round 31: faster opening (24 Dec 2026)

- **Asked by the owner:** the page takes a moment before it opens.
- **Fixed:** every redraw and save serialised the whole planner, photos included, just to check how full storage is. It now uses the size of the last save. Saving, sync start and reminder checks now run after the first frame.
- **Measured** (Chromium, 390 px, CPU slowed 4x, 2,300 feed events and about 3 MB of photos): 1.16 s to 0.86 s. Not measured on an iPhone or over a network.
- **Not done:** keep a copy of the page on the phone (`cal-sw.js`, which was not supplied) so it does not wait for the download; move vision photos out of localStorage into IndexedDB. (`cal-sw.js` page copy built 25 Dec 2026.)

### Round 32: popups, categories, money privacy (24 Dec 2026)

- **Asked by the owner:** delete button grows from its icon; one dropdown on phones; month page as light as the cards in light mode; grocery shows who added, no assigning; fixed popup headers; bill categories separate from spending categories, with icons; Travel; small "last synced"; currency-only pills; hide figures; double-tap folding; number pads.
- **Bills** now carry `billCat`. The Add bill form asks for a category instead of an entry type. The budget keeps one figure for all bills and lists what was paid under each category.
- Built on round 31.
- **Checked:** headless Chromium, 390 px and 1200 px, light and dark, J and W profiles. **Not tested:** iPhone or Safari (so the real keyboard, number pad and native picker), live sync between two devices, the screenshot export with folded or hidden cards. No Worker file changed.

### Round 34: alerts panel redesign (24 Dec 2026)

- `alertPrefs.a1` / `a2` are the master timings. Kinds keep `{v}` and calendars a number: 0 is on, -1 is off. Old per-kind timings are no longer used.
- Entry form: Alert starts on "Default"; Off or a time overrides it. No Worker change.
- Superseding the above: up to three alerts per entry; `alertPrefs.a3` and `t3` hold the third layer. The panel saves on the tick, and × discards.
- Bills and Income have separate switches. An income item never alerts through the Reminders switch.
- Calendars are a third collapsible section, one switch each, on by default. A calendar that is on follows the Events switches.
- An item with no time gets one default alert: at the all-day time on the day (alert 3 timing only if alerts 1 & 2 are off for it). Alerts chosen on the item itself are kept.

### Round 35: Home Screen widgets (24 Dec 2026)

- **Asked by the owner:** widgets read cal only, never the phone's calendars. `cal` widget: medium is the week, large is four weeks. To-do, reminders, grocery and spending in small, medium and large.
- **How:** `cal.html` (`publishWidget`) sends a readable summary to `worker/src/cal-widget.js`; the Scriptable script `cal-widgets.js` reads it with a read-only link (Sync & Encryption > Widgets), one per person. Table `drift_widget`. Routes `/drift/widget/*`.
- **Readable on the server:** event titles, times and colours, to-dos, reminders, grocery. Spending category totals only if agreed when making the link. No notes or single amounts. Turn off, or deleting the cloud copy, removes it.
- Updates only while the planner is open. View only.
- Tapping a widget opens the Home Screen web app (`webapp://jtradeats.github.io/cal.html`, an unofficial iOS link).
- To-do, reminders and grocery: three small widgets in one stack (iOS swipes a stack up and down only).
- Calendar widget: events only. Anything with a tick circle (tasks, reminders, bills, income, goal actions) is left out. Taps go through a Shortcut named `Open cal`, because Scriptable did not open `webapp://` itself.
- Widget dates: today's circle is an SF Symbol; other dates use the full column width, so numbers are not squeezed.
- Spending widget: the page sends category totals for every currency used this month (`spend.by`). Parameters `spend aud`, `spend myr`, `spend usd`, stacked to swipe; `spend` alone follows the wallet.
- `outflow aud|myr|usd` adds paid bills (from `moneyMonth`, as the Wallet does) and shows bills still due.
- Tabbed widgets (Scriptable 1.8+): Parameter `lists` or `money`. Tabs use `stack.setAction`; the choice is kept in the Keychain. `args.widgetAction.id` carries the tap.

### Round 36: sanity check (25 Dec 2026)

Fixed:
- The screenshot button crashed for anyone with the money tab on (no renderer listed for it).
- An old undo message could reverse a newer change. Net worth, yearly list, clear ticked, drop goal and delete goal item had no message.
- The eye left goal page figures showing.
- Quick log: an amount before "due" or before a category word was lost; "300 sgd" was not read; `business` still filed to the removed category; pressing Make link again left the dead link on screen.
- Deleting the cloud copy left the quick log link working.
- `cal-standalone.js` did not include the widget routes (and could not: three names clashed).
- App icon path in `cal.webmanifest`.
- Desktop under 1150px: month chips show the title above the amount. Task titles no longer break mid-word.
- Word buttons changed to icons; hint sentences removed; empty boxes removed. Disconnect this device now asks first.

**Checked:** headless Chromium at 360, 390, 1000 and 1280px, light and dark; undo after each delete path; Worker tests and the one-file Worker against a stand-in database. **Not tested:** iPhone or Safari, live sync between devices, real push alerts. The Scriptable widget script was run in a stand-in against the page's data (every widget type and size, no errors); not run on a phone.

## Load speed: calendars refresh in parallel (25 Dec 2026)

- `refreshSubscriptions` fetches every subscribed calendar at once instead of one after another, so one slow link no longer holds back the rest.
- `cal-sw.js` now keeps a copy of `cal.html` on the device and opens it at once, then checks for a newer one, on opening and on return to the screen. A newer page replaces the old by reloading itself, on the same tab, once nothing is being typed and no popup is open.
- Quick log: the planner looks for new items as it opens (was 5 s later), when it returns to the screen, and every 10 s while showing (was 30 s).

**25 Dec 2026: grocery capitals.** In new grocery items (typed in the page or quick-logged), each all-lowercase word gets a capital first letter; words with any capital stay as typed (`titleCase` in `cal.html`). Items already on the list are unchanged.

### Header colours and alert fixes (27 Dec 2026)

- **Asked by the owner:** change the colour of every tab's header card; alert 3 never worked, alerts 1 and 2 only sometimes.
- **Header colours:** palette icon on each header card (planner, calendar day, to-do, habits, wallet, money). Per profile, synced, in `heads`; refresh icon returns to the default. On the planner tab it sets the open goal's colour. Vision and the week and month calendar views have no header card. Very light custom colours are darkened so the text stays readable.
- **Alert 3:** items with no time never got it while alerts 1 and 2 were on. This replaces the round 34 rule "one alert only": such items now get the on-the-day alert, plus alert 3 when it is a day or more ahead.
- **Fixed:** a sent alert moved to a later time now fires again; a profile with no subscribed device no longer blocks the other's alerts or exceeds the free plan's D1 query limit (10 alerts per run); the list uploads after 0.8 s and on leaving the app; items arriving by sync refresh it; a dropped push subscription is renewed on opening; pushes are kept 6 hours for an offline phone.
- **Deploy:** upload `cal.html` and redeploy the `cal` Worker (both are needed).
- **Checked:** reproduced the three alert faults before the fix; 437 Worker tests; headless Chromium at 390 px for colour change, reload, reset and upload on leaving. **Not tested:** iPhone or Safari, real push delivery, the live Worker, subscription renewal.


## Round: habit emoji and bulk quick log (27 Dec 2026; not run on a phone)

- Habits: optional `emoji` fills the ring (else first letter); `hideName` hides the name on the day view; an emoji alone is enough. Old names starting with an emoji are split on load.
- Quick log: comma, semicolon or new line adds several items; 2,000 characters a log, 200 waiting in the inbox.
- `all grocery|to do|reminders|bills|habits done` ticks the lot; with `today`, only that day's; without, overdue plus 14 days.


## Round: net worth exclusions, currency colours, goal tiles (27 Dec 2026; not run on a phone)

- Money sections have `ex` (left out of the total, assets, debts, donut and history); still shown and recorded.
- Header colour is per currency (`heads['cur-XXX']`; defaults USD jade, AUD gold, MYR blue), with a dot on each currency pill.
- Add goal shows the same ring tiles as the empty goals page.
- The `cal` Worker auto-deploys from GitHub (check run `Workers Builds: cal`).
- Each money section card has an on/off switch for counting it in net worth.


### Round 41: month pictures and the day sky (27 Dec 2026)

- **Asked by the owner:** an artwork or animation of its own for every month in month view; the day card shows morning turning to night.
- **Months** (`MONTH_SCENES`): Jan northern lights and snow, Feb lanterns and fireworks, Mar sakura and Fuji, Apr rain, rainbow and ducks, May meadow and butterflies, Jun dragon boat, Jul beach, Aug meteors and campfire, Sep mid-autumn moon, Oct pumpkins, Nov maple woods, Dec Christmas. The same month looks the same every year, so lunar festivals sit in their usual month, not on their exact date. The picture is part of the page, so it turns with it and is included in a saved picture of the month.
- **Day card:** `daySky()`. Dawn to night runs left to right. Today the sun or moon sits at the current time (redrawn each minute) and the card colour follows the time of day; small dots mark timed items. A past day shows night, a coming day first light. Sunrise 6:30 and sunset 19:15 are fixed, not looked up. A header colour picked with the palette replaces the time-of-day card colour; the sky stays.
- **Also:** the turning page now keeps gradient ids, so art keeps its paint mid-turn.
- **Checked:** headless Chromium at 360, 390 and 1280 px, light and dark; all 12 months; six times of day, a past and a coming day; picking a day, turning the month, week strip, add and colour popups, saving a picture, reduce motion, profile W; no errors or sideways overflow. **Not tested:** iPhone or Safari, real finger swipe, battery or smoothness on a real phone.

### Rounds 45 and 46: motion, layout and Liquid Glass (28 Dec 2026; not run on a phone)

- **Asked by the owner:** improve design, fluidity, layout, visualisation and animation without a full redesign, using Apple, Meta and Figma design references; then Liquid Glass and better animation of all charts.
- **References:** Apple HIG (materials) and WWDC25 talks on Liquid Glass; `emilkowalski/skills` (community notes on Apple-style motion); `facebook/astryx`; `figma/sds`.
- **Round 45:** press feedback; hover only with a real pointer; tab and period changes slide; popups are bottom sheets on phones and can be pulled down; rings sweep and figures count; goal, habit and budget rows tidied; month and week targets drawn as columns.
- **Round 46:** glass material and floating phone tab bar; sliding lens on tabs and segments; chart value bubble (month, week, habit, year grid, net worth line); donut slices can be picked out; bars spring in and grow when values change; cards and rows slide to new places; folding and theme change animate; rounder, glossy bars.
- **Fixed on the way:** round 45 had unpinned phone popup titles and left a gap under the edit sheet's bottom bar. Neither had been handed over.
- **Not done:** true light-bending glass, which only Chrome-based browsers can draw from CSS.
- **Checked:** headless Chromium at 390 and 1280 px, light and dark, all seven tabs; 43 taps, drags and popup checks with seeded data.
- **Not tested:** a real iPhone or Safari (blur speed, keyboard with the bottom sheet, finger feel), the W profile on its own, and live rates and sync.

### Motion polish (28 Dec 2026)
Character motion in the month scenes (bob, sway, flap, row, boat), a tick ripple, and depth on phone swipe cards. CSS only, plus one line so saved pictures keep every slide solid.
- Figures (28 Dec 2026, asked by the owner): refine the existing drawings, do not redraw them. Penguins in January only; no birds in March or October; May butterflies small and mini; bunnies hop about every 9s; bats beat slowly on a long glide.
- One art style (29 Dec 2026, asked by the owner): the 12 months, day view and goal card are one project. Every hex fill goes through volume() (gradient and rim light); figures carry faces and detail to the same level. No CSS filter on picture layers: Safari blurs them.
- Figures (29 Dec 2026, asked by the owner): one outline per body so nothing shows a seam, no outline strokes, sizes true to their surroundings, no two animals in step, nothing floating without support.

### Widget: tick items on the extra large calendar (29 Dec 2026; not run on a phone)

- **Asked by the owner:** to-dos, reminders, bills and the like on the expanded (tall extra large, 5-row) calendar widget. Medium and large stay events only.
- **How:** `widgetData` also sends `marks` (open tick items for this profile, every date of a repeat). `cal-widgets.js` draws them with a ○ under that day's events; they count in `+N`. The Worker passes the field through unchanged.
- **Bars (29 Dec 2026, asked by the owner):** colour bars sat a few points right of the column edge on some days (Shift entries most), because iOS centred whatever the guessed text width left over. Each title now sits in a column held to the full width by an empty strut.
- **Month at a glance (29 Dec 2026, asked by the owner):** spending amounts carry no minus sign.
- 29 Dec 2026, asked by the owner: ticked to-dos stay listed; bats and butterflies fly smoothly without darting; April and June swallows cross the frame; clouds sit whole inside it.

### Alert upload guard (29 Dec 2026)

- Reported: the 9am alerts arrived only after the planner was opened. Cause not confirmed (no access to the live alert tables).
- Found and fixed in `cal.html`: each upload replaces the unsent alerts of both profiles, and could run before this device had pulled the newest cloud copy. It now checks the cloud revision first, and pulls before uploading if behind.
- Quick log items now alert without the planner being opened (next section). The GitHub Actions timer runs hours apart, so it is not a usable backup.

### Quick log: alerts before filing, and House (29 Dec 2026; not run on a phone; **redeploy the Worker**)

- **Alerts:** each alert upload also sends `quick` (the profile's timings for a reminder, to-do and bill). The Worker stores it and sets the alert as soon as the line arrives, keyed as the page will key it. An upload keeps these until the item is filed. Open the planner once after updating, so the timings reach the Worker.
- **Limit:** an item ticked by a later quick log before the planner is opened still alerts.
- **House:** a line ending in `house` files a spend under 🏡 House; so do vacuum, mop, broom, detergent, cleaner or cleaning (not dry or dental), IKEA, Bunnings and Mr DIY.
