// J. planner widgets for Scriptable. View only.
// Widget "Parameter": lists (tabs: to-do, reminders, grocery) | money (tabs: AUD, MYR, USD, bills) | cal | todo | reminders | grocery | spend aud | spend myr | spend usd (outflow aud etc. adds paid bills)
// cal: medium = this week, large = 4 weeks. Reads only the planner's widget link.
const FEED = '';  // cal > Sync and calendar > Widgets > Make link. Empty = sample data.
// Scriptable can't open webapp:// itself, so taps run a Shortcut named "Open cal" that does.
const PAGE = 'shortcuts://run-shortcut?name=Open%20cal';

const dyn = (l, d) => Color.dynamic(new Color(l), new Color(d));
const C = {bg: dyn('#FFFCF6', '#18332F'), text: dyn('#263D35', '#F1E9DC'), dim: dyn('#788078', '#A8B9AD'),
  line: dyn('#EAE5D9', '#25423A'), jade: dyn('#0D897B', '#69D4C4'), red: dyn('#B95C50', '#F08E83'),
  blue: dyn('#648BA7', '#91BEDB'), on: dyn('#FFFFFF', '#112A27')};

const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date(), today = key(now);
const day = n => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
const money = n => n.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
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
  try {
    const data = await new Request(FEED).loadJSON();
    if (!data.events) throw new Error('not a widget feed');
    fm.writeString(path, JSON.stringify(data));
    return data;
  } catch (e) {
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

const CW = Math.min(50, Math.floor((Math.min(Device.screenSize().width, Device.screenSize().height) - 60) / 7));

function box(to, w, h) {
  const s = to.addStack();
  s.size = new Size(w, h);
  s.centerAlignContent();
  return s;
}

function line(to) {
  const s = box(to, CW * 7, 1);
  s.backgroundColor = C.line;
  s.addSpacer();
}

function header(to) {
  const h = box(to, CW * 7, 16);
  h.addSpacer();
  text(h, now.toLocaleDateString('en-GB', {month: 'long'}).toUpperCase(), 13, C.text, true);
  text(h, ` ${now.getFullYear()}`, 13, C.dim);
  h.addSpacer();
  const d = to.addStack();
  for (const l of 'SMTWTFS') centred(d, l, CW, 12, 9, C.dim);
  line(to);
}

function chip(row, e, span) {
  const w = CW * span - 1;
  const s = box(row, w, 12);
  if (e.allDay || e.from !== e.to) s.backgroundColor = Color.dynamic(new Color(e.hex, 0.16), new Color(e.hex, 0.35));
  s.cornerRadius = 2;
  const bar = box(s, 2, 10);
  bar.backgroundColor = new Color(e.hex);
  bar.addSpacer();
  s.addSpacer(2);
  // Cut by length so titles clip like Apple Calendar instead of ending in "…"
  text(s, e.title.slice(0, Math.floor((w - 5) / 4.3)), 8.5).minimumScaleFactor = 0.85;
  s.addSpacer();
  row.addSpacer(1);
}

function week(to, events, first, max) {
  const keys = [0, 1, 2, 3, 4, 5, 6].map(i => key(at(first + i)));
  const dates = to.addStack();
  keys.forEach((k, i) => {
    // Flexible spacers need room: a number in an 18pt stack gets squeezed to ":"
    if (k !== today) return centred(dates, +k.slice(8), CW, 18, 11, i % 6 ? C.text : C.red);
    const cell = box(dates, CW, 18);
    cell.addSpacer();
    const dot = cell.addImage(SFSymbol.named(`${+k.slice(8)}.circle.fill`).image);
    dot.imageSize = new Size(18, 18);
    dot.tintColor = C.text;
    cell.addSpacer();
  });
  const items = events.filter(e => e.from <= keys[6] && e.to >= keys[0]).map(e => ({e,
    a: Math.max(0, keys.findIndex(k => k >= e.from)),
    b: e.to >= keys[6] ? 6 : keys.indexOf(e.to)}))
    .sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a) || y.e.allDay - x.e.allDay || x.e.time.localeCompare(y.e.time));
  const lanes = [];
  for (const it of items) {
    let l = 0;
    while (lanes[l] && lanes[l].slice(it.a, it.b + 1).some(Boolean)) l++;
    lanes[l] = lanes[l] || Array(7).fill(null);
    lanes[l].fill(it, it.a, it.b + 1);
  }
  const shown = lanes.length > max ? max - 1 : max;
  for (let l = 0; l < shown; l++) {
    const row = to.addStack();
    for (let i = 0; i < 7;) {
      const it = lanes[l] && lanes[l][i];
      if (it) { chip(row, it.e, it.b - it.a + 1); i = it.b + 1; }
      else { box(row, CW, 12).addSpacer(); i++; }
    }
    to.addSpacer(1);
  }
  if (shown < max) {
    const row = to.addStack();
    for (let i = 0; i < 7; i++) {
      const n = lanes.slice(shown).filter(r => r[i]).length;
      centred(row, n ? `+${n}` : ' ', CW, 12, 8, C.dim);
    }
  }
}

// ---------- look ----------
const TONE = {overdue: ['#B95C50', '#F08E83'], today: ['#0D897B', '#69D4C4'], tomorrow: ['#A97A24', '#E8C77D'],
  week: ['#4F7896', '#91BEDB'], todo: ['#7B5EA7', '#C3A6E8'], reminders: ['#B4527A', '#F0A3C0'], next: ['#7A6BA8', '#BBA9DA'], later: ['#6E766E', '#A8B9AD']};
const HUES = ['#3DBFAE', '#6FA8D6', '#E0B457', '#D987A6', '#9F8BD0', '#8FA398'];
const ink = t => dyn(t[0], t[1]);
const soft = (light, dark = light) => Color.dynamic(new Color(light, 0.11), new Color(dark, 0.15));

// Widget width and large height in points for the usual iPhone screens
const SCREEN = Math.min(Device.screenSize().width, Device.screenSize().height);
const [SMALL, WIDE, TALL] = SCREEN >= 400 ? [170, 364, 382] : SCREEN >= 390 ? [158, 338, 354] : [148, 321, 324];
const PAD = 12;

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
function pill(to, label, side, light, dark, emoji) {
  const color = Color.dynamic(new Color(light), new Color(dark));
  const s = to.addStack();
  s.centerAlignContent();
  s.setPadding(4, 8, 4, 8);
  s.backgroundColor = soft(light, dark);
  s.cornerRadius = 7;
  if (emoji) badge(s, emoji, light, 15);
  else {
    const edge = s.addStack();
    edge.size = new Size(3, 13);
    edge.backgroundColor = color;
    edge.cornerRadius = 1.5;
  }
  s.addSpacer(7);
  text(s, label, 13);
  s.addSpacer();
  if (side) text(s, side, 10, color, true);
  to.addSpacer(3);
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
  let left = height, shown = 0;
  const room = () => left - (items.length - shown > 1 ? 13 : 0);
  for (const g of groups(items)) {
    if (room() < 40) break;
    text(to, g.label.toUpperCase(), 9, ink(TONE[g.tone]), true);
    to.addSpacer(3);
    left -= 14;
    for (const it of g.items) {
      if (room() < 26) break;
      const date = g.tone === 'overdue' ? past(it.date) : ['week', 'next', 'later'].includes(g.tone) && it.date ? short(it.date) : '';
      // Small widgets have no space for both a date and a time beside the title
      const side = !compact ? [date, it.time].filter(Boolean).join(' · ')
        : ['week', 'next'].includes(g.tone) ? date.split(' ')[0] : date;
      pill(to, it.label, side, ...(it.hex ? [it.hex, it.hex] : TONE[g.tone]));
      left -= 26;
      shown++;
    }
  }
  if (items.length > shown) text(to, `+${items.length - shown} more`, 10, C.dim, true);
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
    if (items.length) sections(list, items, false, SMALL - PAD * 2);
    else text(list, empty, 12, C.dim);
    return;
  }
  head(w, symbol, label, color, items.length);
  w.addSpacer(7);
  if (!items.length) return text(w, empty, 12, C.dim);
  sections(w, items, family === 'small', (family === 'small' ? SMALL : TALL) - PAD * 2 - 25);
}

// Pictures for shopping words. Whole words only; plurals work. Add your own words to any line,
// or start an item with an emoji ("🥝 Kiwi") to choose its picture yourself.
const EMOJI = [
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
].map(([emoji, words]) => [emoji, new RegExp(`\\b(?:${words.split('|').sort((a, b) => b.length - a.length).join('|')})(?:e?s)?\\b`, 'gi')]);

// The word nearest the end wins ("apple juice" is juice); for a tie, the longer one ("peanut butter")
function picture(name) {
  const own = /^\s*((?:\p{Extended_Pictographic}|\u200D|\uFE0F)+)\s*/u.exec(name);
  if (own) return [own[1], name.slice(own[0].length)];
  let best = '🛒', end = 0, length = 0;
  for (const [emoji, words] of EMOJI) for (const m of name.matchAll(words)) {
    const at = m.index + m[0].length;
    if (at > end || (at === end && m[0].length > length)) { best = emoji; end = at; length = m[0].length; }
  }
  return [best, name];
}

function groceries(w, list, family) {
  const small = family === 'small';
  head(w, 'cart.fill', 'Groceries', ink(TONE.week), list.length);
  w.addSpacer(8);
  groceryList(w, list, small ? 1 : 2, family === 'large' ? 11 : 4);
}

function groceryList(w, list, count, per) {
  if (!list.length) return text(w, 'List is empty', 12, C.dim);
  const fit = per * count;
  const shown = list.slice(0, list.length > fit ? fit - 1 : fit);
  const rowsPer = Math.ceil(shown.length / count);
  const cols = w.addStack();
  cols.topAlignContent();
  for (let c = 0; c < count; c++) {
    if (c) cols.addSpacer(6);
    const col = cols.addStack();
    col.layoutVertically();
    shown.slice(c * rowsPer, (c + 1) * rowsPer).forEach(g => {
      const [emoji, label] = picture(g);
      pill(col, label, '', ...TONE.week, emoji);
    });
    if (c === count - 1 && list.length > shown.length) text(col, `+${list.length - shown.length} more`, 10, C.dim, true);
  }
}

// ---------- spending ----------
const ACCENT = {AUD: TONE.today, MYR: TONE.tomorrow, USD: TONE.week};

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
  for (const [str, font, color] of [[code, Font.semiboldSystemFont(10), C.dim], [money(total), Font.boldRoundedSystemFont(size * 0.15), C.text]]) {
    const row = s.addStack();
    row.size = new Size(size, 0);
    row.setPadding(0, thick, 0, thick);
    row.addSpacer();
    const t = text(row, str, 10, color);
    t.font = font;
    t.minimumScaleFactor = 0.6;
    row.addSpacer();
  }
  s.addSpacer();
}

function legend(to, parts, total) {
  for (const c of parts) {
    const r = to.addStack();
    r.centerAlignContent();
    badge(r, c.emoji, c.hex, 23);
    r.addSpacer(7);
    const names = r.addStack();
    names.layoutVertically();
    text(names, c.name, 11, C.text, true).minimumScaleFactor = 0.8;
    text(names, `${Math.round(c.amount / total * 100)}%`, 9, C.dim);
    r.addSpacer();
    text(r, money(c.amount), 12, C.text, true).minimumScaleFactor = 0.8;
    to.addSpacer(4);
  }
}

function spend(w, data, family, wanted, outflow, tabs) {
  const s = data.spend, small = family === 'small';
  const code = wanted || (s && s.currency) || '';
  const month = now.toLocaleDateString('en-GB', {month: 'long'});
  const bills = (outflow && s && s.month === today.slice(0, 7) && s.bills && s.bills[code]) || {paid: 0, due: 0};
  const note = !outflow ? 'Spending' : bills.due ? `${money(bills.due)} bills due` : 'No bills due';
  if (tabs) tabs(outflow ? (bills.due ? `${money(bills.due)} due` : 'No bills due') : month);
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
  const max = family === 'large' ? 6 : small ? 3 : 4;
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
    if (total) legend(right, parts, total);
    else text(right, 'Nothing logged yet', 12, C.dim);
    return;
  }

  const size = small ? 88 : 148;
  const middle = w.addStack();
  middle.addSpacer();
  donut(middle, parts, total, code, size);
  middle.addSpacer();
  w.addSpacer(8);
  if (!total) return text(w, 'Nothing logged yet', 11, C.dim);
  if (!small) return legend(w, parts, total);
  const marks = w.addStack();
  marks.centerAlignContent();
  marks.addSpacer();
  for (const c of parts) {
    badge(marks, c.emoji, c.hex, 17);
    marks.addSpacer(2);
    text(marks, `${Math.round(c.amount / total * 100)}%`, 9, C.dim, true);
    marks.addSpacer();
  }
}

// ---------- tabbed widgets (Scriptable 1.8 or later) ----------
// The chosen tab is remembered on the phone
const recall = (key, fallback) => Keychain.contains(`cal-tab-${key}`) ? Keychain.get(`cal-tab-${key}`) : fallback;

function tab(to, id, tone, on, symbol, label) {
  const t = to.addStack();
  t.centerAlignContent();
  t.setPadding(4, 7, 4, 7);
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
    if (current === 'grocery') return groceryList(to, list, family === 'small' ? 1 : 2, family === 'large' ? 11 : family === 'medium' ? 5 : 4);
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
    return body(right, SMALL - PAD * 2);
  }
  const row = w.addStack();
  for (const [id, tone, symbol, label] of LISTS) {
    const on = id === current, n = items[id].length;
    tab(row, `list:${id}`, TONE[tone], on, symbol, family === 'large' ? `${label} ${n}` : on ? String(n) : '');
    row.addSpacer(5);
  }
  row.addSpacer();
  w.addSpacer(8);
  body(w, (family === 'small' ? SMALL : TALL) - PAD * 2 - 32);
}

function wallet(w, data, family) {
  const code = recall('currency', 'AUD'), withBills = recall('bills', 'off') === 'on', small = family === 'small';
  spend(w, data, family, code, withBills, note => {
    const row = w.addStack();
    row.centerAlignContent();
    for (const c of ['AUD', 'MYR', 'USD']) {
      tab(row, `currency:${c}`, ACCENT[c], c === code, null, c);
      row.addSpacer(small ? 3 : 5);
    }
    row.addSpacer();
    if (!small) {
      text(row, note, 11, C.dim, true);
      row.addSpacer(8);
    }
    tab(row, `bills:${withBills ? 'off' : 'on'}`, TONE.next, withBills, null, small ? '🧾' : '🧾 Bills');
  });
}

function build(data, view, family, currency, outflow) {
  const w = new ListWidget(), cal = view === 'cal', big = family === 'large', small = family === 'small';
  w.backgroundColor = C.bg;
  const shade = new LinearGradient();
  // Each widget gets a soft wash of its own colour
  const wash = {todo: ['#EDE4FA', '#332A4A'], reminders: ['#FCE2EC', '#452B39'], grocery: ['#E5EFFA', '#243E50'], MYR: ['#FCF0D4', '#3D3825'], USD: ['#E5EFFA', '#243E50']}
    [view === 'spend' ? currency : view === 'money' ? recall('currency', 'AUD') : view === 'lists' ? recall('list', 'todo') : view] || ['#E3F4EE', '#21453D'];
  shade.colors = [dyn(...wash), dyn('#FBF8F0', '#132A27')];
  shade.locations = [0, 1];
  w.backgroundGradient = shade;
  w.url = PAGE;
  const p = cal && !small ? 4 : PAD;
  w.setPadding(p, p, p, p);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  if (!data) {
    text(w, 'No data. Check the link and open cal once.', 11, C.dim);
    return w;
  }
  if (cal && !small) {
    header(w);
    if (big) for (let i = 0; i < 4; i++) { week(w, data.events, i * 7, 4); w.addSpacer(); if (i < 3) line(w); }
    else { week(w, data.events, 0, 6); w.addSpacer(); }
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
  w.addSpacer();
  if (!FEED) text(w, 'sample data', 8, C.dim);
  return w;
}

const views = ['lists', 'money', 'cal', 'todo', 'reminders', 'grocery', 'spend'], sizes = ['small', 'medium', 'large'];
// "To do", "reminder", "Groceries" and so on all work
const ALIAS = {'': 'cal', calendar: 'cal', week: 'cal', month: 'cal', todos: 'todo', task: 'todo', tasks: 'todo',
  reminder: 'reminders', groceries: 'grocery', grocerylist: 'grocery', spending: 'spend'};
let view = String(args.widgetParameter || '').toLowerCase().replace(/[^a-z]/g, '');
// "spend aud" (or just "aud") picks a currency; "spend" alone follows the planner's wallet
// "outflow" instead of "spend" adds the month's paid bills
const picked = /^(spend|spending|spent|outflow)?(aud|myr|usd)?$/.exec(view);
let currency = picked && picked[2] ? picked[2].toUpperCase() : '';
let outflow = !!picked && picked[1] === 'outflow';
if (picked && (picked[1] || picked[2])) view = 'spend';
view = ALIAS[view] || view;
// A tab was tapped: remember it, then draw the widget again
const action = (args.widgetAction && args.widgetAction.id) || '';
if (action) {
  const [key, value] = action.split(':');
  Keychain.set(`cal-tab-${key}`, value);
}
const inWidget = config.runsInWidget || !!action;
let family = config.widgetFamily || 'medium';
if (!inWidget) {
  const ask = async (title, list) => {
    const a = new Alert();
    a.title = title;
    list.forEach(x => a.addAction(x));
    return list[await a.presentSheet()];
  };
  view = await ask('View', [...views, 'outflow']);
  outflow = view === 'outflow';
  if (outflow) view = 'spend';
  currency = view === 'spend' ? await ask('Currency', ['AUD', 'MYR', 'USD']) : '';
  family = await ask('Size', sizes);
}
let widget;
if ((view === 'lists' || view === 'money') && typeof new ListWidget().addButton !== 'function') {
  widget = new ListWidget();
  text(widget, 'Update Scriptable to 1.8 or later to use tabs', 12);
} else if (views.includes(view)) widget = build(await load(), view, family, currency, outflow);
else {
  // Say so instead of quietly showing the calendar
  widget = new ListWidget();
  widget.backgroundColor = C.bg;
  text(widget, 'Check Parameter', 13, C.red, true);
  text(widget, 'lists, money, cal, todo, reminders, grocery,', 12);
  text(widget, 'spend aud, outflow aud (or myr, usd)', 12);
}
if (inWidget) Script.setWidget(widget);
else if (family === 'small') await widget.presentSmall();
else if (family === 'large') await widget.presentLarge();
else await widget.presentMedium();
Script.complete();
