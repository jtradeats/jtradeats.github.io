// J. planner widgets for Scriptable. View only.
// Widget "Parameter": lists (tabs: to-do, reminders, grocery) | money (tabs: AUD, MYR, USD, bills) | cal | todo | reminders | grocery | spend aud | spend myr | spend usd (outflow aud etc. adds paid bills)
// Tap the month title on a calendar widget to fetch the latest and redraw it (Scriptable 1.8 or later).
// cal: medium = this week, large and extra large = the month ahead (4 weeks on large, 5 on extra large). The tall extra large also shows open to-dos, reminders, bills, income and goal actions, marked ○. cal month (or month): large sizes show this calendar month. Reads only the planner's widget link.
const LINK = '';  // cal > Sync and calendar > Widgets > Make link. Paste it here and run the script once.
// The link is remembered on the phone, so a widget running another copy, or a newer file, still finds it
if (LINK) Keychain.set('cal-feed', LINK.trim());
const FEED = Keychain.contains('cal-feed') ? Keychain.get('cal-feed') : '';
// Scriptable can't open webapp:// itself, so taps run a Shortcut named "Open cal" that does.
const PAGE = 'shortcuts://run-shortcut?name=Open%20cal';
let saved = false;  // true when the server couldn't be reached and the phone's copy is shown

// How far the last few calendar widget runs got, read with Run > diagnose. iOS stops a heavy widget without any error.
// Earlier runs are kept, so a resize (which runs the widget again) doesn't wipe the one that failed
let trail = '', before = null, tracing = false;
function mark(step) {
  if (!tracing || !config.runsInWidget) return;
  if (before === null) before = Keychain.contains('cal-trail') ? Keychain.get('cal-trail').split('\n\n').slice(0, 5).join('\n\n') : '';
  trail += (trail ? '\n' : '') + step;
  Keychain.set('cal-trail', before ? `${trail}\n\n${before}` : trail);
}

const dyn = (l, d) => Color.dynamic(new Color(l), new Color(d));
const C = {bg: dyn('#FFFCF6', '#18332F'), text: dyn('#263D35', '#F1E9DC'), dim: dyn('#788078', '#A8B9AD'),
  line: dyn('#EAE5D9', '#25423A'), jade: dyn('#0D897B', '#69D4C4'), red: dyn('#B95C50', '#F08E83'),
  blue: dyn('#648BA7', '#91BEDB'), on: dyn('#FFFFFF', '#112A27')};
// Weekend dates and today's pill in the calendar: one bright red, the same in light and dark mode
const TODAYRED = new Color('#FF3B30');

const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date(), today = key(now);
const day = n => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
const money = n => n.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
// Amounts with their usual symbol; a code with none listed is written before the number
const SYMBOL = {AUD: '$', USD: '$', SGD: '$', NZD: '$', HKD: '$', CAD: '$', TWD: '$', MYR: 'RM', JPY: '¥', CNY: '¥', KRW: '₩',
  EUR: '€', GBP: '£', INR: '₹', THB: '฿', VND: '₫', PHP: '₱', IDR: 'Rp', TRY: '₺'};
const cash = (code, n) => (SYMBOL[code] || (code ? code + ' ' : '')) + money(n);
const nice = k => k === today ? 'Today' : k === day(1) ? 'Tomorrow' : `${+k.slice(8)}/${+k.slice(5, 7)}`;

function sample() {
  return {
    events: [['Sample trip', 0, 1, ''], ['Sample meeting', 0, 0, '10:00'], ['Sample dinner', 3, 3, '18:30']]
      .map(([title, a, b, time]) => ({title, from: day(a), to: day(b), time, allDay: !time, hex: '#648BA7'})),
    todos: [['Sample bill', -2], ['Sample task', 0], ['Sample call', 1], ['Sample form', 4], ['Sample review', 12],
      ['Sample payment', 0, true], ['Sample follow-up', 1, true], ['Sample renewal', 3, true]]
      .map(([text, n, reminder]) => ({text, date: day(n), reminder: !!reminder})),
    grocery: ['Milk', 'Eggs', 'Spinach', 'Coffee'],
    spend: {month: today.slice(0, 7), currency: 'AUD', by: {
      AUD: [['🛍️ Shopping', 194.5], ['🍽️ Dining', 144.6], ['🛒 Groceries', 33]],
      MYR: [['🛒 Groceries', 412.5], ['🍽️ Dining', 268], ['🚕 Transportation', 96.4], ['🛍️ Shopping', 59.9], ['💡 Utilities', 42]],
      USD: []}, bills: {AUD: {paid: 850, due: 120}, MYR: {paid: 0, due: 0}}}
  };
}

async function load() {
  if (!FEED) return sample();
  const fm = FileManager.local(), path = fm.joinPath(fm.documentsDirectory(), 'jplanner-widget.json');
  // Just switched tabs: use the copy on the phone, which is quicker than asking the server
  if (Date.now() - Number(recall('switched', '0')) < 20000 && fm.fileExists(path)) return JSON.parse(fm.readString(path));
  try {
    const request = new Request(FEED);
    request.timeoutInterval = 10;  // a slow server must not use up the widget's time
    const data = await request.loadJSON();
    if (!data.events) throw new Error('not a widget feed');
    fm.writeString(path, JSON.stringify(data));
    return data;
  } catch (e) {
    saved = true;
    return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null;
  }
}

function text(to, str, size, color = C.text, bold = false) {
  const t = to.addText(String(str));
  t.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  return t;
}

function centred(to, str, w, h, size, color) {
  const s = to.addStack();
  s.size = new Size(w, h);
  s.centerAlignContent();
  s.addSpacer();
  text(s, str, size, color);
  s.addSpacer();
}

const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
const at = i => new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);

function box(to, w, h) {
  const s = to.addStack();
  s.size = new Size(w, h);
  s.centerAlignContent();
  return s;
}

function line(to, P = C) {
  const s = box(to, CW * 7, 1);
  s.backgroundColor = P.line;
  s.addSpacer();
}

// until: the last day shown, when the view can run into another month
function header(to, until, P = C) {
  const h = box(to, CW * 7, 14);
  if (typeof h.setAction === 'function') h.setAction('refresh cal', {id: 'refresh:cal'});
  h.addSpacer();
  const from = until ? sunday : now, last = until || now;
  const name = d => d.toLocaleDateString('en-GB', {month: until ? 'short' : 'long'}).toUpperCase();
  text(h, name(from), 12, P.text, true);
  if (from.getMonth() !== last.getMonth()) {
    if (from.getFullYear() !== last.getFullYear()) text(h, ` ${from.getFullYear()}`, 12, P.dim);
    text(h, ` – ${name(last)}`, 12, P.text, true);
  }
  text(h, ` ${last.getFullYear()}`, 12, P.dim);
  // Sample events always say so, and name the script the widget is running
  const note = !FEED ? ` sample data, no link in “${Script.name()}”` : saved ? ' saved copy' : '';
  if (note) text(h, `  ${note}`, 7, P.dim);
  h.addSpacer();
  to.addSpacer(4);  // a little air between the month title and the weekday letters
  const d = to.addStack();
  for (const l of 'SMTWTFS') centred(d, l, CW, 11, 8, P.dim);
  line(to, P);
}

// Width of a title, estimated from its characters. Each character is looked up once: testing them again for every
// title and every cut used memory and time the widget doesn't have
const widths = new Map();
const charWidth = c => {
  let w = widths.get(c);
  if (w === undefined) widths.set(c, w = /[fijlrtI.,:;'|! ]/.test(c) ? 0.34 : /[mwMW@]/.test(c) ? 0.85 : /\p{Extended_Pictographic}/u.test(c) ? 1.2 : /[A-Z0-9]/.test(c) ? 0.63 : 0.54);
  return w;
};
const measure = str => { let w = 0; for (const c of str) w += charWidth(c); return 7.5 * 1.06 * w; };

// Cut to the width so titles clip like Apple Calendar instead of ending in "…"
function clip(str, width) {
  let out = '', w = 0;
  for (const c of str) {
    w += charWidth(c);
    if (7.5 * 1.06 * w > width) break;
    out += c;
  }
  return out.trim();
}

// One line, or two broken between words; a word is never split over the two
function titleLines(title, width, max) {
  const words = title.trim().split(/\s+/);
  if (max < 2 || words.length < 2 || measure(title) <= width) return [clip(title, width)];
  let i = 1, first = words[0];
  while (i < words.length - 1 && measure(`${first} ${words[i]}`) <= width) first += ` ${words[i++]}`;
  return [clip(first, width), clip(words.slice(i).join(' '), width)];
}

const roomFor = span => CW * span - 5;
// A tick item (to-do, reminder, bill, income, goal action) gives up this much of its title to the ○
const MARK = 8;
const roomOf = (e, span) => roomFor(span) - (e.tick ? MARK : 0);

// As few boxes as possible: iOS leaves a widget blank when it needs too much memory
const paint = {};  // one Color per shade, made once
const colour = (hex, fill) => paint[hex + fill] || (paint[hex + fill] = fill ? Color.dynamic(new Color(hex, 0.16), new Color(hex, 0.35)) : new Color(hex));

// The title's lines in a column of a set width. The empty strut holds that width, so iOS has
// nothing left over to centre: every bar or ○ starts at the same place, however long the title
// is. (A guessed text width left a gap that pushed some bars a few points to the right.)
function titles(to, lines, width, lead = '') {
  const col = to.addStack();
  col.layoutVertically();
  for (const line of lines) text(col, lead + line, 7.5).minimumScaleFactor = 0.9;
  col.addStack().addSpacer(width);
}

// h is the height of the lane, so every chip in a row has the same height and no gap opens under a one-line chip
function chip(row, e, span, max, h) {
  const filled = e.allDay || e.from !== e.to, lines = titleLines(e.title, roomOf(e, span), max);
  const full = CW * span;
  // Tick items have a ○ and no bar or fill
  if (e.tick) {
    const s = box(row, full, h);
    s.topAlignContent();
    text(box(s, MARK, LH), '○', 7.5, colour(e.hex, false), true);
    titles(s, lines, full - MARK);
    return;
  }
  // Every chip takes whole columns, less a 1pt gap after it, and starts at the top of its
  // line, so every bar has the same top edge. A filled chip and a bare timed one (Shift)
  // are drawn the same way.
  const w = full - 1;
  const s = box(row, w, h);
  row.addSpacer(1);
  s.topAlignContent();
  if (filled) { s.backgroundColor = colour(e.hex, true); s.cornerRadius = 2; }
  // The bar is as tall as the title's lines, measured from the first line, so a
  // two-line title no longer makes a bar that starts or ends off the others
  const bar = box(s, 2, Math.min(h, LH * lines.length));
  bar.backgroundColor = colour(e.hex, false);
  bar.addSpacer();
  // A thin space stands in for a spacer after the bar
  titles(s, lines, w - 2, '\u2009');
}

// The same all-day entry on back-to-back days is drawn as one bar
function joined(events) {
  const out = [];
  for (const e of [...events].sort((a, b) => a.from.localeCompare(b.from))) {
    const before = e.allDay && out.find(p => {
      const d = dateOfKey(p.to);
      return p.allDay && p.title === e.title && p.hex === e.hex && e.from === key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    });
    if (before) before.to = e.to;
    else out.push({...e});
  }
  return out;
}

// Which line each of a week's events sits on
function lanesFor(events, keys, month) {
  const shownKeys = keys.filter(k => k.startsWith(month));
  const items = joined(events.filter(e => shownKeys.some(k => e.from <= k && e.to >= k))).filter(e => e.from <= keys[6] && e.to >= keys[0]).map(e => ({e,
    a: keys.findIndex(k => k.startsWith(month) && k >= e.from),
    b: keys.reduce((last, k, i) => k.startsWith(month) && k <= e.to ? i : last, 0)}))
    .sort((x, y) => !!x.e.tick - !!y.e.tick || x.a - y.a || (y.b - y.a) - (x.b - x.a) || y.e.allDay - x.e.allDay || x.e.time.localeCompare(y.e.time));
  const lanes = [];
  for (const it of items) {
    let l = 0;
    while (lanes[l] && lanes[l].slice(it.a, it.b + 1).some(Boolean)) l++;
    lanes[l] = lanes[l] || Array(7).fill(null);
    lanes[l].fill(it, it.a, it.b + 1);
  }
  return lanes;
}
const twoLines = (lane, max) => lane.some(it => it && titleLines(it.e.title, roomOf(it.e, it.b - it.a + 1), max).length > 1);

// pitch: height of one event line with its gap
function week(to, events, first, height, max, pitch = 13, month = '') {
  const keys = [0, 1, 2, 3, 4, 5, 6].map(i => key(at(first + i)));
  const dates = to.addStack();
  keys.forEach((k, i) => {
    if (!k.startsWith(month)) return dates.addSpacer(CW);  // another month
    // Flexible spacers need room: a number in an 18pt stack gets squeezed to ":"
    const moonDay = lunar(at(first + i));
    const cell = box(dates, CW, 13);
    cell.addSpacer();
    const beside = to => {
      if (!moonDay) return;
      text(to, '\u2009\u2009' + moonDay, 7.5, moonDay.endsWith('月') ? C.jade : C.dim).minimumScaleFactor = 0.7;
    };
    if (k !== today) {
      text(cell, +k.slice(8), 9, i === 0 || i === 6 ? TODAYRED : C.text);
      beside(cell);
      return cell.addSpacer();
    }
    // A rounded pill of our own: the number symbols use narrower digits than the other dates
    // The pill and the lunar date share one stack, so the fixed-width pill cannot squeeze it out.
    // It is 11 of the 13pt date line tall, so 1pt of air stays above it and GAP below it.
    const grp = cell.addStack();
    grp.centerAlignContent();
    const dot = box(grp, 20, 11);
    dot.backgroundColor = TODAYRED;
    dot.cornerRadius = 4;
    text(dot, +k.slice(8), 9, new Color('#FFFFFF'), true);
    beside(grp);
    cell.addSpacer();
  });
  to.addSpacer(GAP);
  const lanes = lanesFor(events, keys, month);
  // Two-line titles only if every event still fits with them
  let heights = lanes.map(lane => twoLines(lane, max) ? 22 : pitch);
  if (heights.reduce((a, b) => a + b, 0) > height) { max = 1; heights = lanes.map(() => pitch); }
  const shown = lanes.length * pitch > height ? Math.floor(height / pitch) - 1 : lanes.length;
  let used = 0;
  for (let l = 0; l < shown; l++) {
    const row = to.addStack();
    row.topAlignContent();
    row.setPadding(0, 0, 1, 0);
    for (let i = 0; i < 7;) {
      const it = lanes[l][i];
      if (it) { chip(row, it.e, it.b - it.a + 1, max, heights[l] - 1); i = it.b + 1; }
      else {
        // One box for a run of empty days keeps the widget lighter
        let n = 1;
        while (i + n < 7 && !lanes[l][i + n]) n++;
        row.addSpacer(CW * n);
        i += n;
      }
    }
    used += heights[l];
  }
  if (shown < lanes.length) {
    const row = to.addStack();
    for (let i = 0; i < 7; i++) {
      const n = lanes.slice(shown).filter(r => r[i]).length;
      if (n) centred(row, `+${n}`, CW, pitch - 1, 7.5, C.dim);
      else row.addSpacer(CW);
    }
    used += pitch;
  }
  // Every week keeps the same height
  if (height > used) to.addSpacer(height - used);
}

// ---------- look ----------
const TONE = {overdue: ['#B95C50', '#F08E83'], today: ['#0D897B', '#69D4C4'], tomorrow: ['#A97A24', '#E8C77D'],
  week: ['#4F7896', '#91BEDB'], todo: ['#7B5EA7', '#C3A6E8'], reminders: ['#B4527A', '#F0A3C0'], next: ['#7A6BA8', '#BBA9DA'], later: ['#6E766E', '#A8B9AD']};
const HUES = ['#3DBFAE', '#6FA8D6', '#E0B457', '#D987A6', '#9F8BD0', '#8FA398'];
const ink = t => dyn(t[0], t[1]);
const soft = (light, dark = light) => Color.dynamic(new Color(light, 0.11), new Color(dark, 0.15));

// Widget width and large height in points for the usual iPhone screens
const SCREEN = Math.min(Device.screenSize().width, Device.screenSize().height);
// The biggest phones draw small and medium widgets a little taller, which fits an extra row
const [SMALL, WIDE, TALL] = SCREEN >= 430 ? [180, 383, 382] : SCREEN >= 400 ? [170, 364, 382] : SCREEN >= 390 ? [158, 338, 354] : [148, 321, 324];
// PAD for lists and money. Calendars follow the sample: 8 top and bottom, 4 each side
const PAD = 10, CPAD = 8, CPX = 4;
// Week view: lines an event title may take when there's room (1 turns this off)
const WEEK_LINES = 2;
// Space between the date numbers (and today's circle) and the first event
const GAP = 3;
// Large calendar: weeks in the month-ahead view (4 on large, 5 on extra large), and the height of one event line
const WEEKS = 4, LINE = 10;
// Height of one line of an event title, used to size the colour bar beside it
const LH = 9;
// Height of the tall extra-large widget (iOS 27). Measured on the biggest iPhones, estimated for the rest
const HUGE = SCREEN >= 430 ? 584 : Math.round(TALL * 1.5);
// Chinese lunar date beside each day number. false turns it off
const LUNAR = true;
// The planner's own lunar table, 2025 to 2050 (much lighter than loading iOS's Chinese calendar)
const LUNAR_INFO = [0xa6e6,0xa4e0,0xd260,0xea65,0xd530,0x5aa0,0x76a3,0x96d0,0x4afb,0x4ad0,0xa4d0,0x1d0b6,0xd250,0xd520,0xdd45,0xb5a0,0x56d0,0x55b2,0x49b0,0xa577,0xa4b0,0xaa50,0x1b255,0x6d20,0xada0,0x14b63];
const MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];
// The day of the lunar month, or the month's name on its first day
function lunar(date) {
  let off = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2025, 0, 29)) / 86400000);
  if (!LUNAR || off < 0) return '';
  for (const info of LUNAR_INFO) {
    const leap = info & 0xf;
    for (let m = 1; m <= 12; m++) {
      const lengths = [info & (0x10000 >> m) ? 30 : 29];
      if (m === leap) lengths.push(info & 0x10000 ? 30 : 29);
      for (let k = 0; k < lengths.length; k++) {
        if (off < lengths[k]) {
          const d = off + 1, n = '一二三四五六七八九十';
          if (d === 1) return (k ? '闰' : '') + MONTHS[m - 1];
          return d <= 10 ? '初' + n[d - 1] : d < 20 ? '十' + n[d - 11] : d === 20 ? '二十' : d < 30 ? '廿' + n[d - 21] : '三十';
        }
        off -= lengths[k];
      }
    }
  }
  return '';
}
// Calendar column width. 383 above was measured with large Home Screen icons; with app names showing, use 364.
const CW = Math.floor((WIDE - 2 * CPX) / 7);

function column(to, width) {
  const s = to.addStack();
  s.layoutVertically();
  s.size = new Size(width, 0);
  return s;
}

function icon(to, name, size, color) {
  const i = to.addImage(SFSymbol.named(name).image);
  i.imageSize = new Size(size, size);
  i.tintColor = color;
}

function head(to, symbol, label, color, right) {
  const h = to.addStack();
  h.centerAlignContent();
  icon(h, symbol, 14, color);
  h.addSpacer(5);
  text(h, label, 13, color, true);
  h.addSpacer();
  if (right !== undefined) text(h, right, 13, C.dim, true);
}

// A tinted row with a coloured edge, or an emoji
function pill(to, label, side, light, dark, emoji, tight) {
  const color = Color.dynamic(new Color(light), new Color(dark));
  const s = to.addStack();
  s.centerAlignContent();
  s.setPadding(...(tight ? [2, 7, 2, 7] : [4, 8, 4, 8]));
  s.backgroundColor = soft(light, dark);
  s.cornerRadius = 7;
  if (emoji) badge(s, emoji, light, tight ? 14 : 15);
  else {
    const edge = s.addStack();
    edge.size = new Size(3, tight ? 11 : 13);
    edge.backgroundColor = color;
    edge.cornerRadius = 1.5;
  }
  s.addSpacer(tight ? 6 : 7);
  text(s, label, 12);
  s.addSpacer();
  if (side) text(s, side, 9.5, color, true);
  to.addSpacer(2);
}

// Heights in points of a row, a tight row, a group heading and the "+2 more" line
const ROW = 24, TIGHT = 20.3, HEAD = 13, FOOT = 11;
// Lists sit close to the bottom edge; FIVE is five rows and the count, ROOM what a small widget has under its title
const BOTTOM = PAD, FIVE = 5 * ROW + FOOT, ROOM = SMALL - PAD - BOTTOM - 21;
let pinned = false;

// Small count in the bottom right corner
function more(to, n) {
  pinned = true;
  to.addSpacer();
  const f = to.addStack();
  f.addSpacer();
  text(f, `+${n} more`, 9, C.dim);
  f.addSpacer(8);  // keeps clear of the rounded corner
}

// ---------- to-do, reminders, coming up ----------
const dateOfKey = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8));
const short = k => dateOfKey(k).toLocaleDateString('en-GB', {weekday: 'short'}) + ' ' + +k.slice(8);
const past = k => +k.slice(8) + ' ' + dateOfKey(k).toLocaleDateString('en-GB', {month: 'short'});

// Weeks run Sunday to Saturday, as in the planner
function groups(items) {
  const end = 6 - now.getDay();
  const out = [
    ['Overdue', 'overdue', k => k && k < today],
    [`Today · ${short(today)}`, 'today', k => k === today],
    [`Tomorrow · ${short(day(1))}`, 'tomorrow', k => k === day(1)],
    ['This week', 'week', k => k && k <= day(end)],
    ['Next week', 'next', k => k && k <= day(end + 7)],
    ['Later', 'later', () => true]
  ].map(([label, tone, test]) => ({label, tone, test, items: []}));
  for (const it of [...items].sort((a, b) => ((a.date || '9') + (a.time || '')).localeCompare((b.date || '9') + (b.time || ''))))
    out.find(g => g.test(it.date)).items.push(it);
  return out.filter(g => g.items.length);
}

// Fills the height available, then says how many are left
function sections(to, items, compact, height) {
  const all = groups(items), tight = height < FIVE, row = tight ? TIGHT : ROW;
  const first = all.flatMap(g => g.items.map(() => g.tone)).slice(0, 5);
  // Group headings only when they don't push any of the first five rows off; otherwise each row says its day
  const headed = first.length * row + new Set(first).size * HEAD + (items.length > first.length ? FOOT : 0) <= height;
  const fits = items.length * row + (headed ? all.length * HEAD : 0) <= height;
  let left = fits ? height : height - FOOT, shown = 0;
  for (const g of all) {
    if (left < row + (headed ? HEAD : 0)) break;
    if (headed) {
      text(to, g.label.toUpperCase(), 9, ink(TONE[g.tone]), true);
      to.addSpacer(2);
      left -= HEAD;
    }
    for (const it of g.items) {
      if (left < row) break;
      let date = g.tone === 'overdue' ? past(it.date) : ['week', 'next', 'later'].includes(g.tone) && it.date ? short(it.date) : '';
      if (!headed) date = g.tone === 'today' ? 'Today' : g.tone === 'tomorrow' ? 'Tmr'
        : g.tone === 'week' ? short(it.date).split(' ')[0] : it.date ? past(it.date) : '';
      // Small widgets have no space for both a date and a time beside the title
      const side = !compact ? [date, it.time].filter(Boolean).join(' · ')
        : headed && ['week', 'next'].includes(g.tone) ? date.split(' ')[0] : date;
      pill(to, it.label, side, ...(it.hex ? [it.hex, it.hex] : TONE[g.tone]), undefined, tight);
      left -= row;
      shown++;
    }
  }
  if (items.length > shown) more(to, items.length - shown);
}

function agenda(w, items, family, symbol, label, tone, empty) {
  const color = ink(TONE[tone]);
  if (family === 'medium') {
    const cols = w.addStack();
    cols.topAlignContent();
    const hero = column(cols, 76);
    icon(hero, symbol, 24, color);
    hero.addSpacer(8);
    text(hero, items.length, 36, C.text).font = Font.boldRoundedSystemFont(36);
    text(hero, label, 12, color, true).minimumScaleFactor = 0.8;
    const late = items.filter(i => i.date && i.date < today).length;
    if (late) text(hero, `${late} overdue`, 10, ink(TONE.overdue), true);
    cols.addSpacer(8);
    const list = cols.addStack();
    list.layoutVertically();
    if (items.length) sections(list, items, false, SMALL - PAD - BOTTOM);
    else text(list, empty, 12, C.dim);
    return;
  }
  head(w, symbol, label, color, items.length);
  w.addSpacer(6);
  if (!items.length) return text(w, empty, 12, C.dim);
  sections(w, items, family === 'small', (family === 'small' ? SMALL : TALL) - PAD - BOTTOM - 21);
}

// Pictures for shopping words. Whole words only; plurals work. Add your own words to any line,
// or start an item with an emoji ("🥝 Kiwi") to choose its picture yourself.
const EMOJI_WORDS = [
  // fruit
  ['🍉', 'watermelon'], ['🍈', 'melon|rockmelon|honeydew'], ['🍍', 'pineapple|nanas'], ['🍎', 'apple'], ['🍐', 'pear'], ['🍊', 'orange|mandarin'],
  ['🍋', 'lemon|lime'], ['🍌', 'banana|pisang'], ['🍇', 'grape|raisin'], ['🍓', 'strawberry|strawberrie|raspberry|raspberrie'],
  ['🫐', 'blueberry|blueberrie|berry|berrie'], ['🍒', 'cherry|cherrie'], ['🍑', 'peach|peache|nectarine|apricot'], ['🥭', 'mango|mangoe|mangga|papaya'],
  ['🥝', 'kiwi'], ['🥥', 'coconut|coconut milk|santan|kelapa'], ['🥑', 'avocado|avo'],
  // vegetables
  ['🥬', 'spinach|lettuce|kale|cabbage|bok choy|pak choi|kangkung|sawi|salad|veg|veggie|vegetable|sayur'], ['🥦', 'broccoli|cauliflower'],
  ['🥒', 'cucumber|zucchini|timun'], ['🫑', 'capsicum|bell pepper'], ['🌶️', 'chilli|chillie|chili|cili|sambal'], ['🥕', 'carrot'],
  ['🌽', 'corn|jagung'], ['🍅', 'tomato|tomatoe'], ['🧅', 'onion|shallot|bawang'], ['🧄', 'garlic'], ['🫚', 'ginger|halia'],
  ['🥔', 'potato|potatoe'], ['🍠', 'sweet potato|sweet potatoe|yam'], ['🍆', 'eggplant|aubergine|brinjal|terung'], ['🍄', 'mushroom'],
  ['🫛', 'pea|edamame|green bean'], ['🫘', 'bean|lentil|chickpea'], ['🌿', 'herb|basil|mint|coriander|parsley|rosemary|thyme'], ['🫒', 'olive|olive oil'],
  // meat, fish, dairy
  ['🍗', 'chicken|ayam|turkey|wing|drumstick'], ['🥩', 'meat|beef|lamb|steak|mince|daging'], ['🥓', 'bacon|ham'], ['🌭', 'sausage|hot dog'],
  ['🐟', 'fish|salmon|tuna|sardine|ikan'], ['🦐', 'prawn|shrimp|udang'], ['🦑', 'squid|calamari|sotong'], ['🦀', 'crab'],
  ['🥚', 'egg|telur'], ['🥛', 'milk|susu|yoghurt|yogurt|yogourt|cream'], ['🧀', 'cheese|paneer'], ['🧈', 'butter|margarine|ghee'],
  // pantry
  ['🍞', 'bread|bun|loaf|roti|toast|vegemite'], ['🥐', 'croissant|pastry|pastrie'], ['🥯', 'bagel'], ['🫓', 'wrap|tortilla|naan|pita'],
  ['🍚', 'rice|beras|nasi'], ['🍜', 'noodle|ramen|maggi|mee'], ['🍝', 'pasta|spaghetti|macaroni|penne'], ['🥣', 'cereal|oat|muesli|granola|cornflake|corn flake'],
  ['🌾', 'flour|tepung'], ['🧂', 'salt|pepper|spice|seasoning|curry powder|stock cube'], ['🍬', 'sugar|gula|candy|candie|lolly|lollie|sweet|licorice'],
  ['🍯', 'honey|jam|syrup'], ['🥜', 'nut|peanut|almond|cashew|peanut butter'], ['🫙', 'sauce|kicap|ketchup|mayo|mayonnaise|vinegar|paste|pickle|spread'],
  ['🛢️', 'oil|minyak'], ['🥫', 'can|canned|tin|tinned|soup|stock|broth|baked bean'],
  // snacks, frozen, drinks
  ['🍫', 'chocolate|milo|cocoa'], ['🍪', 'biscuit|cookie|cracker|tim tam'], ['🍟', 'fries|frie'], ['🥔', 'chip|crisp'], ['🍿', 'popcorn'],
  ['🍨', 'ice cream|gelato'], ['🍰', 'cake'], ['🍩', 'donut|doughnut'], ['🥟', 'dumpling|gyoza'], ['🍕', 'pizza'], ['🧊', 'ice|ice cube'],
  ['💧', 'water|mineral water'], ['🧃', 'juice|cordial'], ['🥤', 'soft drink|drink|soda|coke|cola|pepsi'], ['☕', 'coffee|kopi|nescafe'],
  ['🍵', 'tea|teh|matcha'], ['🍷', 'wine'], ['🍺', 'beer|cider'],
  // bathroom, health, home, pets
  ['🧴', 'shampoo|conditioner|lotion|moisturiser|moisturizer|body wash|face wash|face cream|sunscreen|serum|cleanser|sanitiser|sanitizer'],
  ['🧼', 'soap|hand wash'], ['🪥', 'toothbrush|toothpaste|tooth paste|tooth brush|floss'], ['🫧', 'mouthwash'], ['🪒', 'razor|shaver'],
  ['🌸', 'pad|tampon|liner|perfume|deodorant'], ['💄', 'lipstick|makeup|mascara|foundation'], ['🧻', 'tissue|toilet paper|toilet roll|paper towel|wipe|napkin'],
  ['💊', 'magnesium|vitamin|medicine|tablet|capsule|supplement|panadol|paracetamol|ubat'], ['🩹', 'plaster|bandage|band aid'],
  ['🧽', 'sponge|dishwashing liquid|dish washing liquid|dishwashing|dish soap|dishwasher tablet'], ['🧺', 'detergent|laundry|softener|washing powder|washing liquid'],
  ['🧹', 'broom|mop|cleaner|bleach|disinfectant'], ['🗑️', 'bin bag|bin liner|garbage bag|trash bag|rubbish bag'], ['🔋', 'battery|batterie'],
  ['💡', 'bulb|globe'], ['🕯️', 'candle'], ['📦', 'foil|cling wrap|glad wrap|container'], ['🐱', 'cat food|cat litter|litter'],
  ['🐶', 'dog food|dog treat'], ['🍼', 'nappy|nappie|diaper|formula|baby food'], ['💐', 'flower']
];
let emojiRules;  // built only when a grocery list is drawn, so the calendar doesn't pay for them
const EMOJI = () => emojiRules || (emojiRules = EMOJI_WORDS.map(([emoji, words]) => [emoji, new RegExp(`\\b(?:${words.split('|').sort((a, b) => b.length - a.length).join('|')})(?:e?s)?\\b`, 'gi')]));

// The word nearest the end wins ("apple juice" is juice); for a tie, the longer one ("peanut butter")
function picture(name) {
  const own = /^\s*((?:\p{Extended_Pictographic}|\u200D|\uFE0F)+)\s*/u.exec(name);
  if (own) return [own[1], name.slice(own[0].length)];
  let best = '🛒', end = 0, length = 0;
  for (const [emoji, words] of EMOJI()) for (const m of name.matchAll(words)) {
    const at = m.index + m[0].length;
    if (at > end || (at === end && m[0].length > length)) { best = emoji; end = at; length = m[0].length; }
  }
  return [best, name];
}

function groceries(w, list, family) {
  const small = family === 'small';
  head(w, 'cart.fill', 'Groceries', ink(TONE.week), list.length);
  w.addSpacer(6);
  groceryList(w, list, small ? 1 : 2, family === 'large' ? 13 : 5, family !== 'large' && ROOM < FIVE);
}

function groceryList(w, list, count, per, tight) {
  if (!list.length) return text(w, 'List is empty', 12, C.dim);
  const shown = list.slice(0, per * count);
  const rowsPer = Math.ceil(shown.length / count);
  const cols = w.addStack();
  cols.topAlignContent();
  for (let c = 0; c < count; c++) {
    if (c) cols.addSpacer(6);
    const col = cols.addStack();
    col.layoutVertically();
    shown.slice(c * rowsPer, (c + 1) * rowsPer).forEach(g => {
      const [emoji, label] = picture(g);
      pill(col, label, '', ...TONE.week, emoji, tight);
    });
  }
  if (list.length > shown.length) more(w, list.length - shown.length);
}

// ---------- spending ----------
const ACCENT = {AUD: ['#C0621C', '#F2AC6C'], MYR: TONE.week, USD: TONE.today};

// The largest bold size, up to max, at which an amount fits the width (estimated from its characters)
function fit(str, width, max) {
  const ems = [...str].reduce((w, c) => w + (/[.,]/.test(c) ? 0.3 : c === ' ' ? 0.28 : /[MW₩]/.test(c) ? 0.95 : 0.67), 0);
  return Math.min(max, Math.floor(width / ems * 2) / 2);
}

function ring(parts, total, size, thick) {
  const d = new DrawContext();
  d.size = new Size(size, size);
  d.opaque = false;
  d.respectScreenScale = true;
  const mid = size / 2, r = (size - thick) / 2;
  const arc = (from, to, color) => {
    const p = new Path(), steps = Math.max(2, Math.ceil((to - from) * 20));
    for (let i = 0; i <= steps; i++) {
      const a = from + (to - from) * i / steps - Math.PI / 2;
      const point = new Point(mid + r * Math.cos(a), mid + r * Math.sin(a));
      if (i) p.addLine(point); else p.move(point);
    }
    d.addPath(p);
    d.setStrokeColor(color);
    d.setLineWidth(thick);
    d.strokePath();
  };
  if (!total) arc(0, Math.PI * 2, new Color('#8FA398', 0.25));
  let at = 0;
  for (const c of parts) {
    const sweep = c.amount / total * Math.PI * 2, gap = parts.length > 1 ? Math.min(0.05, sweep / 4) : 0;
    arc(at + gap / 2, at + sweep - gap / 2, new Color(c.hex));
    at += sweep;
  }
  return d.getImage();
}

// Emoji on a tinted tile, drawn as a picture so it is never squeezed
function badge(to, emoji, hex, size) {
  const d = new DrawContext();
  d.size = new Size(size, size);
  d.opaque = false;
  d.respectScreenScale = true;
  const p = new Path();
  p.addRoundedRect(new Rect(0, 0, size, size), size * 0.32, size * 0.32);
  d.addPath(p);
  d.setFillColor(new Color(hex, 0.25));
  d.fillPath();
  d.setFont(Font.systemFont(size * 0.55));
  d.setTextAlignedCenter();
  d.drawTextInRect(emoji, new Rect(0, size * 0.16, size, size * 0.75));
  const i = to.addImage(d.getImage());
  i.imageSize = new Size(size, size);
}

function donut(to, parts, total, code, size) {
  const thick = size * 0.11;
  const s = to.addStack();
  s.size = new Size(size, size);
  s.layoutVertically();
  s.backgroundImage = ring(parts, total, size, thick);
  s.addSpacer();
  const sum = cash(code, total), room = size - thick * 2 - 6;
  for (const [str, font, color] of [[code, Font.semiboldSystemFont(10), C.dim], [sum, Font.boldRoundedSystemFont(fit(sum, room, size * 0.15)), C.text]]) {
    const row = s.addStack();
    row.size = new Size(size, 0);
    row.addSpacer();
    const t = text(row, str, 10, color);
    t.font = font;
    t.minimumScaleFactor = 0.6;
    row.addSpacer();
  }
  s.addSpacer();
}

function legend(to, parts, total, code) {
  for (const c of parts) {
    const r = to.addStack();
    r.centerAlignContent();
    badge(r, c.emoji, c.hex, 23);
    r.addSpacer(7);
    const names = r.addStack();
    names.layoutVertically();
    text(names, c.name, 11, C.text, true);
    text(names, `${Math.round(c.amount / total * 100)}%`, 9, C.dim);
    r.addSpacer();
    text(r, cash(code, c.amount), 11, C.text, true);
    to.addSpacer(4);
  }
}

function spend(w, data, family, wanted, outflow, tabs) {
  const s = data.spend, small = family === 'small';
  const code = wanted || (s && s.currency) || '';
  const month = now.toLocaleDateString('en-GB', {month: 'long'});
  const bills = (outflow && s && s.month === today.slice(0, 7) && s.bills && s.bills[code]) || {paid: 0, due: 0};
  const note = !outflow ? 'Spending' : bills.due ? `${cash(code, bills.due)} bills due` : 'No bills due';
  if (tabs) tabs(outflow ? (bills.due ? `${cash(code, bills.due)} due` : 'No bills due') : month);
  else head(w, 'chart.pie.fill', outflow ? (small ? 'Outflow' : `${month} outflow`) : month, ink(ACCENT[code] || TONE.today), small ? undefined : note);
  w.addSpacer(8);
  if (!s) return text(w, 'Spending not shared', 12, C.dim);
  if ((!s.by && code !== s.currency) || (outflow && !s.bills)) return text(w, 'Open the planner to update', 12, C.dim);
  const all = s.by ? s.by[code] || [] : s.cats;
  const cats = s.month === today.slice(0, 7) ? all.filter(c => c[1] > 0).sort((a, b) => b[1] - a[1]) : [];
  if (bills.paid) {
    // Join a spending category called Bills, if there is one
    const i = cats.findIndex(c => /\bbills?\b/i.test(c[0]));
    if (i < 0) cats.push(['🧾 Bills', bills.paid]); else cats[i] = [cats[i][0], cats[i][1] + bills.paid];
    cats.sort((a, b) => b[1] - a[1]);
  }
  const total = cats.reduce((a, c) => a + c[1], 0);
  const max = family === 'large' ? 6 : small ? Math.floor((SMALL - 102) / 15) : 4;
  const parts = (cats.length > max ? cats.slice(0, max - 1) : cats).map((c, i) => {
    const cut = c[0].indexOf(' ');
    return {emoji: c[0].slice(0, cut), name: c[0].slice(cut + 1), amount: c[1], hex: HUES[i]};
  });
  if (cats.length > max) parts.push({emoji: '✨', name: 'The rest', amount: cats.slice(max - 1).reduce((a, c) => a + c[1], 0), hex: HUES[5]});

  if (family === 'medium') {
    const cols = w.addStack();
    cols.centerAlignContent();
    donut(cols, parts, total, code, 112);
    cols.addSpacer(14);
    const right = cols.addStack();
    right.layoutVertically();
    if (total) legend(right, parts, total, code);
    else text(right, 'Nothing logged yet', 12, C.dim);
    return;
  }

  if (small) {
    // Circle on the left, total beside it
    const top = w.addStack();
    top.centerAlignContent();
    const wheel = top.addImage(ring(parts, total, 46, 8));
    wheel.imageSize = new Size(46, 46);
    top.addSpacer(8);
    const beside = top.addStack();
    beside.layoutVertically();
    text(beside, code, 10, C.dim, true);
    const amount = cash(code, total), size = fit(amount, SMALL - PAD * 2 - 54, 19);
    const t = text(beside, amount, size);
    t.font = Font.boldRoundedSystemFont(size);
    t.minimumScaleFactor = 0.6;
    top.addSpacer();
  } else {
    const middle = w.addStack();
    middle.addSpacer();
    donut(middle, parts, total, code, 148);
    middle.addSpacer();
  }
  w.addSpacer(8);
  if (!total) return text(w, 'Nothing logged yet', 11, C.dim);
  if (!small) return legend(w, parts, total, code);
  for (const c of parts) {
    const r = w.addStack();
    r.centerAlignContent();
    badge(r, c.emoji, c.hex, 14);
    r.addSpacer(5);
    text(r, c.name, 10);
    r.addSpacer();
    text(r, cash(code, c.amount), 10, C.text, true);
    w.addSpacer(1);
  }
}

// ---------- tabbed widgets (Scriptable 1.8 or later) ----------
// The chosen tab is remembered on the phone
const recall = (key, fallback) => Keychain.contains(`cal-tab-${key}`) ? Keychain.get(`cal-tab-${key}`) : fallback;

function tab(to, id, tone, on, symbol, label, side = 7) {
  const t = to.addStack();
  t.centerAlignContent();
  t.setPadding(4, side, 4, side);
  t.cornerRadius = 9;
  t.backgroundColor = on ? ink(tone) : soft(...tone);
  const color = on ? C.on : ink(tone);
  if (symbol) icon(t, symbol, 13, color);
  if (symbol && label) t.addSpacer(4);
  if (label) text(t, label, 11, color, true);
  t.setAction(id.replace(':', ' '), {id});
}

const LISTS = [['todo', 'todo', 'checkmark.circle.fill', 'To-do'], ['reminders', 'reminders', 'bell.fill', 'Reminders'], ['grocery', 'week', 'cart.fill', 'Groceries']];

function lists(w, data, family) {
  const current = recall('list', 'todo');
  const tasks = reminder => data.todos.filter(t => !!t.reminder === reminder).map(t => ({label: t.text, date: t.date, time: t.time}));
  const items = {todo: tasks(false), reminders: tasks(true), grocery: data.grocery};
  const body = (to, height) => {
    const list = items[current];
    if (current === 'grocery') return groceryList(to, list, family === 'small' ? 1 : 2, family === 'large' ? 13 : family === 'medium' && list.length <= 12 ? 6 : 5, height < FIVE);
    if (!list.length) return text(to, current === 'todo' ? 'All done' : 'No reminders', 12, C.dim);
    sections(to, list, family === 'small', height);
  };

  if (family === 'medium') {
    // Tabs down the side, so the list keeps the full height
    const cols = w.addStack();
    cols.topAlignContent();
    const rail = column(cols, 50);
    for (const [id, tone, symbol] of LISTS) {
      tab(rail, `list:${id}`, TONE[tone], id === current, symbol, String(items[id].length));
      rail.addSpacer(8);
    }
    cols.addSpacer(8);
    const right = cols.addStack();
    right.layoutVertically();
    return body(right, SMALL - PAD - BOTTOM);
  }
  const row = w.addStack();
  for (const [id, tone, symbol, label] of LISTS) {
    const on = id === current, n = items[id].length;
    tab(row, `list:${id}`, TONE[tone], on, symbol, family === 'large' ? `${label} ${n}` : on ? String(n) : '');
    row.addSpacer(5);
  }
  row.addSpacer();
  w.addSpacer(8);
  body(w, (family === 'small' ? SMALL : TALL) - PAD - BOTTOM - 29);
}

function wallet(w, data, family) {
  const code = recall('currency', 'AUD'), withBills = recall('bills', 'off') === 'on', small = family === 'small';
  spend(w, data, family, code, withBills, note => {
    const row = w.addStack();
    row.centerAlignContent();
    for (const c of ['AUD', 'MYR', 'USD']) {
      tab(row, `currency:${c}`, ACCENT[c], c === code, null, c, small ? 5 : 7);
      row.addSpacer(small ? 3 : 5);
    }
    row.addSpacer();
    if (!small) {
      text(row, note, 11, C.dim, true);
      row.addSpacer(8);
    }
    tab(row, `bills:${withBills ? 'off' : 'on'}`, TONE.next, withBills, null, small ? '🧾' : '🧾 Bills', small ? 5 : 7);
  });
}

function build(data, view, family, currency, outflow, whole) {
  const w = new ListWidget(), cal = view === 'cal', small = family === 'small';
  // Anything bigger than medium counts as large, so a size added by a newer iOS is not drawn as one week
  const big = !small && family !== 'medium' && !/^accessory/.test(family);
  const huge = big && family !== 'large' && !(Device.isPad && Device.isPad());
  w.backgroundColor = C.bg;
  const shade = new LinearGradient();
  // Each widget gets a soft wash of its own colour
  const wash = {todo: ['#EDE4FA', '#332A4A'], reminders: ['#FCE2EC', '#452B39'], grocery: ['#E5EFFA', '#243E50'], AUD: ['#FDEBDA', '#47321F'], MYR: ['#E5EFFA', '#243E50'], USD: ['#E3F4EE', '#21453D']}
    [view === 'spend' ? currency || (data && data.spend && data.spend.currency) : view === 'money' ? recall('currency', 'AUD') : view === 'lists' ? recall('list', 'todo') : view] || ['#E3F4EE', '#21453D'];
  // The calendar is plain white in light mode; dark mode keeps its wash
  shade.colors = cal ? [dyn('#FFFFFF', wash[1]), dyn('#FFFFFF', '#132A27')] : [dyn(...wash), dyn('#FBF8F0', '#132A27')];
  shade.locations = [0, 1];
  w.backgroundGradient = shade;
  w.url = PAGE;
  if (cal && !small) w.setPadding(CPAD, CPX, CPAD, CPX);
  else w.setPadding(PAD, PAD, PAD, PAD);
  pinned = false;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  if (!data) {
    text(w, 'No data. Check the link and open cal once.', 11, C.dim);
    return w;
  }
  if (cal && !small) {
    // No flexible spacers here: each takes about 8pt, which pushed the title off the top
    if (!big) {
      header(w, null);
      week(w, data.events, 0, Math.floor((SMALL - 2 * CPAD - 30 - 13 - GAP) / 12) * 12, WEEK_LINES, 12);
      return w;
    }
    let weeks = huge ? 5 : WEEKS, start = 0, month = '';
    if (whole) {
      const lead = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
      weeks = Math.ceil((lead + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7);
      start = 1 - lead - (now.getDate() - now.getDay());  // counted from this week's Sunday
      month = today.slice(0, 7);
    }
    header(w, whole ? null : at(weeks * 7 - 1));
    // Tall extra large only: tick items join the events, and take the lines under them
    const items = huge ? data.events.concat((data.marks || []).map(m => ({...m, tick: true}))) : data.events;
    // 30 = month title, gap, weekday letters and line
    const gh = (huge ? HUGE : TALL) - 2 * CPAD - 30;
    const tall = Math.floor((gh - (weeks - 1)) / weeks);
    for (let i = 0; i < weeks; i++) {
      if (i) line(w);
      week(w, items, start + i * 7, tall - 13 - GAP, WEEK_LINES, huge ? 12 : LINE, month);
    }
    return w;
  }
  const tasks = reminder => data.todos.filter(t => !!t.reminder === reminder).map(t => ({label: t.text, date: t.date, time: t.time}));
  if (view === 'lists') lists(w, data, family);
  else if (view === 'money') wallet(w, data, family);
  else if (view === 'todo') agenda(w, tasks(false), family, 'checkmark.circle.fill', 'To-do', 'todo', 'All done');
  else if (view === 'reminders') agenda(w, tasks(true), family, 'bell.fill', 'Reminders', 'reminders', 'No reminders');
  else if (view === 'grocery') groceries(w, data.grocery, family);
  else if (view === 'spend') spend(w, data, family, currency, outflow);
  else agenda(w, data.events.filter(e => e.to >= today).map(e => ({label: e.title, date: e.from < today ? today : e.from, time: e.time, hex: e.hex})),
    family, 'calendar', 'Coming up', 'today', 'Nothing coming up');
  if (!pinned) w.addSpacer();
  if (!FEED) text(w, 'sample data', 8, C.dim);
  return w;
}

const views = ['lists', 'money', 'cal', 'todo', 'reminders', 'grocery', 'spend'], sizes = ['small', 'medium', 'large'];
// "To do", "reminder", "Groceries" and so on all work
const ALIAS = {'': 'cal', calendar: 'cal', week: 'cal', month: 'cal', todos: 'todo', task: 'todo', tasks: 'todo',
  reminder: 'reminders', groceries: 'grocery', grocerylist: 'grocery', spending: 'spend'};
let view = String(args.widgetParameter || '').toLowerCase().replace(/[^a-z]/g, '');
view = view.replace(/dark$/, '').replace(/lite$/, '');
// "spend aud" (or just "aud" picks a currency; "spend" alone follows the planner's wallet
// "outflow" instead of "spend" adds the month's paid bills
const picked = /^(spend|spending|spent|outflow)?(aud|myr|usd)?$/.exec(view);
let currency = picked && picked[2] ? picked[2].toUpperCase() : '';
let outflow = !!picked && picked[1] === 'outflow';
if (picked && (picked[1] || picked[2])) view = 'spend';
let whole = view === 'month' || view === 'calmonth';
if (view === 'calmonth') view = 'cal';
view = ALIAS[view] || view;
// A tab was tapped: remember it, then draw the widget again
const action = (args.widgetAction && args.widgetAction.id) || '';
// The calendar's month title: ask the server again, not the phone's copy
if (action === 'refresh:cal') Keychain.set('cal-tab-switched', '0');
else if (action) {
  const [key, value] = action.split(':');
  // Tapping the tab that is already open fetches the latest instead
  const same = recall(key, {list: 'todo', currency: 'AUD', bills: 'off'}[key]) === value;
  if (!same) Keychain.set('cal-tab-switched', String(Date.now()));
  else if (Date.now() - Number(recall('switched', '0')) > 5000) Keychain.set('cal-tab-switched', '0');
  Keychain.set(`cal-tab-${key}`, value);
}
const inWidget = config.runsInWidget || !!action;
let family = config.widgetFamily || (config.runsInWidget ? 'extraLarge' : 'medium');
if (view === 'xl') { view = 'cal'; family = 'extraLarge'; }
if (!inWidget) {
  const ask = async (title, list) => {
    const a = new Alert();
    a.title = title;
    list.forEach(x => a.addAction(x));
    return list[await a.presentSheet()];
  };
  view = await ask('View', [...views, 'cal month', 'outflow', 'diagnose']);
  whole = view === 'cal month';
  if (whole) view = 'cal';
  outflow = view === 'outflow';
  if (outflow) view = 'spend';
  currency = view === 'spend' ? await ask('Currency', ['AUD', 'MYR', 'USD']) : '';
  if (view !== 'diagnose') family = await ask('Size', sizes);
}
async function diagnose() {
  let test = 'no link saved';
  if (FEED) try {
    const r = new Request(FEED);
    r.timeoutInterval = 15;
    const d = await r.loadJSON();
    test = d.events ? `OK, ${d.events.length} events, ${d.todos.length} to-dos, ${JSON.stringify(d).length} characters` : `server says: ${d.msg || d.error}`;
  } catch (e) { test = `failed: ${e.message}`; }
  const a = new Alert();
  a.title = 'Diagnose';
  a.message = `Script: ${Script.name()}\nLink ends: ${FEED.slice(-6) || 'none'}\nServer: ${test}\n\nLast calendar widget runs, newest first:\n${Keychain.contains('cal-trail') ? Keychain.get('cal-trail') : 'none recorded'}`;
  a.addAction('Copy');
  a.addCancelAction('Close');
  if (await a.present() === 0) Pasteboard.copy(a.message);
}

let widget;
if (view === 'diagnose' && !inWidget) await diagnose();
else if ((view === 'lists' || view === 'money') && typeof new ListWidget().addButton !== 'function') {
  widget = new ListWidget();
  text(widget, 'Update Scriptable to 1.8 or later to use tabs', 12);
} else if (views.includes(view)) {
  tracing = view === 'cal';
  mark(`${new Date().toLocaleString('en-GB')}\nscript ${Script.name()}, ${family}`);
  try {
    const data = await load();
    mark(data ? `data: ${data.events.length} events${saved ? ' (saved copy)' : ''}` : 'no data');
    widget = build(data, view, family, currency, outflow, whole);
    mark('finished');
  } catch (e) {
    // Show the fault on the widget instead of leaving an old picture there
    mark(`error: ${e.message} (line ${e.line})`);
    widget = new ListWidget();
    text(widget, 'Widget error', 13, C.red, true);
    text(widget, `${e.message} (line ${e.line})`, 11).lineLimit = 6;
  }
} else {
  // Say so instead of quietly showing the calendar
  widget = new ListWidget();
  widget.backgroundColor = C.bg;
  text(widget, 'Check Parameter', 13, C.red, true);
  text(widget, 'lists, money, cal, todo, reminders, grocery,', 12);
  text(widget, 'spend aud, outflow aud (or myr, usd)', 12);
}
if (!widget) { /* diagnose shows no widget */ }
else if (inWidget) Script.setWidget(widget);
else if (family === 'small') await widget.presentSmall();
else if (family === 'large') await widget.presentLarge();
else await widget.presentMedium();
Script.complete();
