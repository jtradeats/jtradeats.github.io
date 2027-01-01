// Quick log: an iPhone Shortcut posts one line of text; the page files it into the planner.
import { quickAlerts, armClock } from './cal-alert.js';
const HEAD = {'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Cal-Proof','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'no-store'};
const reply = (o, s = 200) => new Response(JSON.stringify(o), {status:s, headers:HEAD});
const DAYS = ['sun','mon','tue','wed','thu','fri','sat'], MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const CATS = [['groceries',/grocer|jaya|lotus|aeon|coles|woolworths|woolies|aldi/],['eating',/lunch|dinner|diner|breakfast|brunch|supper|coffee|cafe|café|restaurant|bistro|kitchen|bakery|pho\b|ramen|pizza|burger|kfc|mcd|boba|kopi|makan|mamak|food|tea\b/],['transport',/grab(?!food)|uber(?!\s*eats)|myki|petrol|parking|toll|lrt|mrt|taxi/],['health',/clinic|pharmacy|chemist|doctor/],['house',/vacuum|detergent|\bmop\b|broom|ikea|bunnings|mr\.? ?diy|(?<!(dry|teeth|tooth|dental) )clean(er|ing)/],['shopping',/shopee|lazada|uniqlo|nike|adidas|jacket|jersey|shirt|shoes/],['fitness',/gym|hyrox|class/],['travel',/flight|hotel/]];
// Ending a line with one of these words sets the category.
const SAID = {dining:'eating', groceries:'groceries', transport:'transport', shopping:'shopping', health:'health', fitness:'fitness', travel:'travel', gifts:'gifts', fun:'fun', selfcare:'selfcare', house:'house', transportation:'transport', 'personal care':'selfcare', 'self care':'selfcare'};
const WORD = '(personal[ -]?care|self[ -]?care|[a-z]+)';
const saidKey = w => w.toLowerCase().replace(/^(personal|self)[ -]?care$/, 'selfcare');
const iso = d => d.toISOString().slice(0, 10);
// Currency marks as phones write them. A bare "$" is the money of wherever the phone is.
const SIGNS = {rm:'MYR', 'a$':'AUD', 'au$':'AUD', 's$':'SGD', 'sg$':'SGD', 'us$':'USD', 'nz$':'NZD', 'hk$':'HKD', 'nt$':'TWD', '€':'EUR', '£':'GBP', '¥':'JPY', 'jp¥':'JPY', 'cn¥':'CNY', '฿':'THB', rp:'IDR', '₩':'KRW', '₹':'INR', '₫':'VND'};
const homeCur = zone => /^Australia\//.test(zone) ? 'AUD' : zone === 'Asia/Singapore' ? 'SGD' : /^America\//.test(zone) ? 'USD' : 'MYR';
const tidy = s => s.replace(/\s+/g, ' ').replace(/\b(on|at|by|due)\s*$/i, '').replace(/^[\s:,-]+|[\s:,-]+$/g, '');

function parseOne(input, stamp) {
  const [today, zone = ''] = String(stamp).split(' ');
  // Currency follows the phone's time zone unless the line names one.
  const home = homeCur(zone);
  let t = String(input).replace(/(\d),(?=\d{3}\b)/g, '$1').trim().slice(0, 2000).replace(/[.!?\s]+$/, ''), kind = '', m, date = today, time = '', amount = 0, cur = home, paid = false;
  const take = re => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };
  const code = c => /^rm$/i.test(c) ? 'MYR' : c.toUpperCase();
  const money = () => {
    let x = take(/(?:\b(rm|myr|sgd|usd|aud)|((?:(?<![\w'’])(?:au|a|sg|s|us|nz|hk|nt))?\$|(?:(?<![\w'’])(?:jp|cn))?¥|[€£]))\s*(\d+(?:\.\d{1,2})?)\b/i);
    if (x) { if (x[1]) cur = code(x[1]); else cur = SIGNS[x[2].toLowerCase()] || home; return +x[3]; }
    if ((x = take(/\b(\d+(?:\.\d{1,2})?)\s*(rm|myr|sgd|usd|aud)\b/i))) { cur = code(x[2]); return +x[1]; }
    if ((x = take(/\b(\d+(?:\.\d{1,2})?)\s*(ringgit|dollars?|bucks)\b/i))) { if (/ringgit/i.test(x[2])) cur = 'MYR'; return +x[1]; }
    if ((x = take(/(?:^|\s)(\d+\.\d{2})(?=\s|$)/) || take(/(?:^|\s)([1-9]\d{0,4}(?:\.\d)?)\s*$/))) return +x[1];
    return paid && (x = take(/\b(\d+(?:\.\d{1,2})?)\b/)) ? +x[1] : 0;
  };
  // "habit poop", "habits poop done", "poop done". A bare "… done" that fits nothing is kept as a to-do by the page.
  const habit = /^\s*habits?\b[:,]?\s*/i.exec(t), ending = /\s+(done|completed|finished)(\s+(today|yesterday))?\s*$/i.exec(t);
  if (habit || (ending && !/^\s*(grocery|groceries|buy|remind me|bought|done|did|completed|finished|ticked|tick off|checked off|check off|paid|spent)\b/i.test(t))) {
    let rest = habit ? t.slice(habit[0].length) : t, what = habit ? 'habit' : '';
    rest = rest.replace(/\s+(done|completed|finished)(?=\s+(today|yesterday)\s*$|\s*$)/i, '');
    const day = /(^|\s+)(today|yesterday)\s*$/i.exec(rest);
    if (day) { rest = rest.slice(0, day.index); if (/yesterday/i.test(day[2])) date = iso(new Date(Date.parse(today) - 864e5)); }
    const k = !habit && /^(reminders?|to[- ]?dos?|task|bill)\b[:,]?\s+/i.exec(rest);
    if (k) { what = /^rem/i.test(k[1]) ? 'reminder' : /^bill/i.test(k[1]) ? 'bill' : 'todo'; rest = rest.slice(k[0].length); }
    return {kind:'done', verb:'done', what, text:tidy(rest), date, tz:zone, ...(habit || k ? {} : {soft:true, raw:tidy(t)})};
  }
  // Ticking off: "bought …", "done …", "paid <name>". The page does the matching (it holds the unlocked planner).
  const tick = /^\s*(bought|done|did|completed|finished|ticked off|ticked|tick off|checked off|check off|paid)\b[:,]?\s*/i.exec(t);
  if (tick) {
    const verb = tick[1].toLowerCase();
    let rest = t.slice(tick[0].length), priced = 0;
    if (verb === 'bought') {   // with a price it is money spent, as before
      const keep = [t, cur];
      t = rest.replace(new RegExp('\\s+#?' + WORD + '$', 'i'), (s, w) => Object.hasOwn(SAID, saidKey(w)) ? '' : s);
      priced = money(); [t, cur] = keep;
    }
    if (verb === 'paid' ? !/\d/.test(rest) : !priced) {
      const day = /\s*\b(today|yesterday)$/i.exec(rest);
      if (day) { rest = rest.slice(0, day.index); if (/yesterday/i.test(day[1])) date = iso(new Date(Date.parse(today) - 864e5)); }
      let what = '';
      const k = verb !== 'bought' && verb !== 'paid' && /^(?:(?:my|the)\s+)?(habits?|to[- ]?dos?|task|reminders?|bill|grocery)\b[:,]?\s+/i.exec(rest);
      if (k) { const w = k[1].toLowerCase(); what = /^(to|task)/.test(w) ? 'todo' : w.replace(/s$/, ''); rest = rest.slice(k[0].length); }
      return {kind:'done', verb, what, text:tidy(rest), date, tz:zone};
    }
  }
  if (take(/^\s*(grocery|groceries|buy)\b[:,]?/i)) {
    // "groceries RM50" or "groceries 50" is money spent, not an item to buy.
    if (/(\b(rm|myr|sgd|usd|aud)|\$)\s*\d/i.test(t) || /^\s*\d+(\.\d{1,2})?\s*$/.test(t)) { const v = money(); return {kind:'spend', text:tidy(t) || 'groceries', date, time:'', amount:v, cur, cat:'groceries', tz:zone}; }
    return {kind:'grocery', items:t.split(/[,\n]/).map(tidy).filter(Boolean)};
  }
  if (take(/^\s*(remind me( to)?|reminder)\b[:,]?/i)) kind = 'reminder';
  else if (take(/^\s*(to[- ]?do|task)\b[:,]?/i)) kind = 'todo';
  else if (take(/^\s*bill\b[:,]?/i)) kind = 'bill';
  else if (take(/^\s*(spent|paid)\b[:,]?/i)) { kind = 'spend'; paid = true; }
  const base = new Date(today + 'T00:00:00Z'), plus = n => iso(new Date(+base + n * 864e5));
  const M = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const TH = '(?:st|nd|rd|th)?', OF = '\\s+(?:of\\s+)?', monthNo = w => MONTHS.indexOf(w.slice(0, 3).toLowerCase()), full = y => y.length === 2 ? 2000 + +y : +y;
  const on = src => take(new RegExp('(?:\\bon\\s+)?\\b' + src + '\\b', 'i'));   // "on" goes with the date it introduces
  let weekday = false, dated = false, d = 0, mo = -1, yr = 0;
  // A date with its year is read first, so it wins over words like "today" or "Friday".
  if ((m = on('([0-3]?\\d)\\s*([/.-])\\s*(0?[1-9]|1[0-2])\\s*\\2\\s*(20\\d\\d)'))) { d = +m[1]; mo = +m[3] - 1; yr = +m[4]; }
  else if ((m = on('(20\\d\\d)([/.-])(0?[1-9]|1[0-2])\\2([0-3]?\\d)'))) { yr = +m[1]; mo = +m[3] - 1; d = +m[4]; }
  else if ((m = on('([0-3]?\\d)/(0?[1-9]|1[0-2])(?:/(\\d\\d)|\\s+(20[2-4]\\d))'))) { d = +m[1]; mo = +m[2] - 1; yr = full(m[3] || m[4]); }
  // 2000 or 2500 after a month name stays an amount
  else if ((m = on('(\\d{1,2})' + TH + OF + M + ',?\\s+(20[2-4]\\d)'))) { d = +m[1]; mo = monthNo(m[2]); yr = +m[3]; }
  else if ((m = on(M + '\\s+(\\d{1,2})' + TH + ',?\\s+(20[2-4]\\d)'))) { mo = monthNo(m[1]); d = +m[2]; yr = +m[3]; }
  // "remind me x 2 Feb 28": a two-figure year, only at the end of a reminder or to-do
  else if ((kind === 'reminder' || kind === 'todo') && (m = take(new RegExp('(?:\\bon\\s+)?\\b(\\d{1,2})' + TH + OF + M + '\\s+([2-4]\\d)\\s*$', 'i')))) { d = +m[1]; mo = monthNo(m[2]); yr = full(m[3]); }
  else if (take(/\btoday\b/i)) date = today;
  else if (take(/\byesterday\b/i)) date = plus(-1);
  else if (take(/\b(tomorrow|tmr|tmrw)\b/i)) date = plus(1);
  else if ((m = take(/\b(?:next |last |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tue|tues|wed|thu|thurs|fri)\b/i))) { weekday = true; date = plus((DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) - base.getUTCDay() + 7) % 7 || 7); }
  else if ((m = on('(\\d{1,2})' + TH + OF + M))) { d = +m[1]; mo = monthNo(m[2]); }
  else if ((m = on(M + '\\s+(\\d{1,2})' + TH))) { d = +m[2]; mo = monthNo(m[1]); }
  else if ((m = on('([0-3]?\\d)/(0?[1-9]|1[0-2])'))) { d = +m[1]; mo = +m[2] - 1; }
  if (mo >= 0) { dated = true; date = iso(new Date(Date.UTC(yr || base.getUTCFullYear(), mo, d))); }
  // "remind me on 2/2 to call": the "to" left at the front goes too.
  if (dated && kind === 'reminder') t = t.replace(/^\s*to\s+/i, '');
  if ((m = take(/\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i))) time = String(+m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0)).padStart(2, '0') + ':' + (m[2] || '00');
  else if ((m = take(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i))) time = m[1].padStart(2, '0') + ':' + m[2];
  else if ((m = take(/\bat\s+(1[0-2]|[1-9])\s*$/i))) time = String(+m[1] < 8 ? +m[1] + 12 : +m[1]).padStart(2, '0') + ':00';
  const due = /\b(bill|due)\b/i.test(t);   // noted before tidy drops a trailing "due"
  // "lunch 12 dining": the category word at the end is set aside so the number before it is still the amount.
  let tail = '';
  if (kind === '' || kind === 'spend') {
    t = tidy(t);
    const x = new RegExp('^(.*\\d(?:\\s*(?:rm|myr|sgd|usd|aud|ringgit|dollars?|bucks))?)\\s+#?' + WORD + '$', 'i').exec(t);
    if (x && Object.hasOwn(SAID, saidKey(x[2]))) { t = x[1]; tail = x[2]; }
  }
  if (kind === '' || kind === 'bill' || kind === 'spend') { t = tidy(t); amount = money(); }   // tidy drops a left-over "due" or "on"
  if (tail) t += ' ' + tail;
  if (!kind) kind = !amount ? 'todo' : due ? 'bill' : 'spend';
  if (kind === 'todo' && time) kind = 'reminder';
  // Money already spent is never in the future; other dates are never in the past.
  if (kind === 'spend' && date > today && !yr) date = weekday ? iso(new Date(Date.parse(date) - 7 * 864e5)) : dated ? iso(new Date(Date.UTC(base.getUTCFullYear() - 1, mo, d))) : date;
  else if (kind !== 'spend' && dated && !yr && date < today) date = iso(new Date(Date.UTC(base.getUTCFullYear() + 1, mo, d)));
  let text = tidy(t);
  if (kind === 'spend') text = tidy(text.replace(/^(on|for)\b/i, ''));
  const word = kind === 'spend' && new RegExp('^(.+?)\\s+#?' + WORD + '$', 'i').exec(text), said = !!word && Object.hasOwn(SAID, saidKey(word[2]));
  if (said) text = tidy(word[1]);
  const cat = said ? SAID[saidKey(word[2])] : (CATS.find(c => c[1].test(text.toLowerCase())) || ['other'])[0];
  return {kind, text, date, time, amount, cur, cat, said, tz:zone};
}

// "all grocery bought", "all to do today done", "done all reminders": every open item of one list.
const ALL = /^(?:(done|bought|completed|finished|paid|ticked|tick off|check off)\s+)?(?:all|everything)(?:\s+(?:of|my|the))*\s+(grocery|groceries|to[- ]?dos?|tasks?|reminders?|bills?|habits?)(?:\s+(?:list|items))?(?:\s+(today|yesterday))?(?:\s+(done|bought|completed|finished|paid|ticked))?(?:\s+(today|yesterday))?[.!\s]*$/i;
function parseAll(line, stamp) {
  const m = ALL.exec(line.trim());
  if (!m || !(m[1] || m[4])) return null;
  const [today, zone = ''] = String(stamp).split(' '), w = m[2].toLowerCase(), day = (m[3] || m[5] || '').toLowerCase();
  const what = /^gro/.test(w) ? 'grocery' : /^(to|task)/.test(w) ? 'todo' : w.replace(/s$/, '');
  return {kind:'done', verb:'done', all:true, onDay:!!day, what, text:'all ' + w, date:day === 'yesterday' ? iso(new Date(Date.parse(today) - 864e5)) : today, tz:zone};
}
// One log can hold many items, split by commas, semicolons or new lines. A keyword ("remind me", "buy", "done" …) carries on until the next one.
const KEY = /^(remind me(?: to)?|reminder|to[- ]?do|task|bill|spent|paid|grocery|groceries|buy|bought|done|did|completed|finished|ticked off|ticked|tick off|checked off|check off|habits?)\b[:,]?\s*/i;
const DAY = /^(today|tomorrow|tmr|tmrw|yesterday|(?:next |this )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))\b/i;
export function parseQuick(input, stamp) {
  const line = String(input).replace(/(\d),(?=\d{3}\b)/g, '$1').trim().slice(0, 2000)
    // "Feb 2, 2027" is one date, not two items.
    .replace(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*),\s*(?=20[2-4]\d\b)/gi, '$1 ');
  const parts = line.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  const groups = [];
  parts.forEach(p => {
    if (ALL.test(p)) return groups.push({all:p});
    const k = KEY.exec(p), last = groups[groups.length - 1];
    if (k || !last || last.all) groups.push({key:k ? k[1] : '', items:[k ? p.slice(k[0].length) : p]});
    else last.items.push(p);
  });
  // "eat potato, call mom done" stays one tick line.
  if (groups.length === 1 && !groups[0].all && !groups[0].key && /\s(done|completed|finished)(\s+(today|yesterday))?[.!\s]*$/i.test(line)) return [parseOne(line, stamp)];
  return groups.flatMap(g => {
    if (g.all) return parseAll(g.all, stamp) || [parseOne(g.all, stamp)];
    const pre = g.key ? g.key + ' ' : '';
    if (/^(grocery|groceries|buy|bought|done|did|completed|finished|tick|check|habit)/i.test(g.key) || (/^paid$/i.test(g.key) && !/\d/.test(g.items.join()))) return [parseOne(pre + g.items.join(', '), stamp)];
    // A day said first ("remind me tomorrow to …") covers every item without its own.
    const lead = DAY.exec(g.items[0].trim()), dayless = x => !new RegExp(DAY.source.slice(1), 'i').test(x) && !/\b(\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*20\d\d|20\d\d[\/.-]\d{1,2}[\/.-]\d{1,2})\b/.test(x) && !/\b\d{1,2}(\/\d{1,2}|(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.test(x);
    const out = g.items.map((x, n) => parseOne(pre + x + (n && lead && dayless(x) ? ' ' + lead[1] : ''), stamp));
    // Money mixed with plain words ("lunch with Ann, Ben 40") is one line, as before.
    const paid = out.filter(o => o.kind === 'spend').length;
    return (!g.key || /^(spent|paid)$/i.test(g.key)) && paid && paid < out.length ? [parseOne(pre + g.items.join(', '), stamp)] : out;
  });
}

// A Wallet tap sends merchant and amount as separate fields, so a name is never read as a date or a list.
// Returns null for a refund, a zero or an amount that cannot be read: nothing is better than a wrong figure.
export function parseTap(merchant, amount, stamp) {
  const [date, zone = ''] = String(stamp).split(' ');
  const raw = String(amount).replace(/\s+/g, '');
  const num = /\d(?:[\d.,']*\d)?/.exec(raw);
  if (!num || /[-−(]/.test(raw)) return null;
  const mark = raw.replace(num[0], '').toLowerCase();
  const cur = !mark || mark === '$' ? homeCur(zone) : SIGNS[mark] || (/^[a-z]{3}$/.test(mark) ? mark.toUpperCase() : '');
  const [, whole, cents = '0'] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(num[0]);
  const value = Number(whole.replace(/[.,']/g, '') + '.' + cents);
  if (!cur || !(value > 0)) return null;
  const text = String(merchant || '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Card payment';
  const cat = (CATS.find(c => c[1].test(text.toLowerCase())) || ['other'])[0];
  return {kind:'spend', text, date, time:'', amount:value, cur, cat, said:false, tz:zone};
}

const say = p => p.kind === 'grocery' ? 'Grocery: ' + p.items.join(', ')
  : p.all ? 'Sent to tick ' + p.text + '. The planner shows the result.'
  : p.kind === 'done' ? 'Sent to tick: ' + p.text + '. The planner shows the result.'
  : p.kind + ': ' + p.text + (p.amount ? ' · ' + p.cur + ' ' + p.amount.toFixed(2) : '') + ' · ' + p.date + (p.time ? ' ' + p.time : '');

export async function quickRoute(req, env, url, idOf, keyOf) {
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers:HEAD});
  const d = env.DB, path = url.pathname;
  await d.prepare('CREATE TABLE IF NOT EXISTS drift_quick (token TEXT PRIMARY KEY, id TEXT, who TEXT)').run();
  await d.prepare('CREATE TABLE IF NOT EXISTS drift_quick_items (id TEXT, item TEXT, at TEXT, data TEXT, PRIMARY KEY (id, item))').run();
  const hook = /^\/drift\/quick\/([a-f0-9]{32})$/.exec(path);
  if (hook) {
    if (req.method !== 'POST') return reply({msg:'POST only'}, 405);
    const row = await d.prepare('SELECT id, who FROM drift_quick WHERE token = ?1').bind(hook[1]).first();
    if (!row) return reply({msg:'Quick log link not found.'}, 404);
    const b = await req.json().catch(() => ({}));
    const tap = b.amount !== undefined;   // from the Wallet automation
    if (!String((tap ? b.amount : b.text) || '').trim() || !/^\d{4}-\d\d-\d\d( \S+)?$/.test(b.date)) return reply({msg:'Nothing logged: text or date missing.'}, 400);
    const n = await d.prepare('SELECT COUNT(*) AS n FROM drift_quick_items WHERE id = ?1').bind(row.id).first();
    if (n.n >= 200) return reply({msg:'Inbox full. Open the planner first.'}, 429);
    const parsed = tap ? [parseTap(b.merchant, b.amount, b.date)].filter(Boolean) : parseQuick(b.text, b.date);
    const list = parsed.filter(p => p.kind === 'grocery' ? p.items.length : p.text).slice(0, 200 - n.n).map(p => Object.assign(p, {who:row.who}));
    if (!list.length) return reply({msg:tap ? 'Nothing logged: “' + String(b.amount).slice(0, 40) + '” is not a spend amount.' : 'Nothing logged: add a description.'}, 400);
    const at = new Date().toISOString();
    const added = list.map(p => [crypto.randomUUID(), p]);
    for (const [item, p] of added) await d.prepare('INSERT INTO drift_quick_items (id, item, at, data) VALUES (?1, ?2, ?3, ?4)').bind(row.id, item, at, JSON.stringify(p)).run();
    // A failed alert never fails the log: the page sets it again when it files the item.
    try { if (await quickAlerts(env, row.id, row.who, added)) await armClock(env); } catch (e) {}
    return reply({ok:true, msg:list.map(say).join('\n')});
  }
  const key = keyOf(req);
  if (!key) return reply({error:'Add a valid Drift sync key to continue.'}, 401);
  const id = await idOf(key);
  if (path === '/drift/quick/token' && req.method === 'POST') {   // a new link replaces the old one
    const token = crypto.randomUUID().replace(/-/g, '');
    const who = url.searchParams.get('who') === 'w' ? 'w' : 'j';
    await d.prepare('DELETE FROM drift_quick WHERE id = ?1 AND who = ?2').bind(id, who).run();
    await d.prepare('INSERT INTO drift_quick (token, id, who) VALUES (?1, ?2, ?3)').bind(token, id, who).run();
    return reply({token});
  }
  if (path === '/drift/quick/inbox') {
    const r = await d.prepare('SELECT item, data FROM drift_quick_items WHERE id = ?1 ORDER BY at ASC').bind(id).all();
    return reply({items:(r.results || []).map(x => Object.assign(JSON.parse(x.data), {id:x.item}))});
  }
  if (path === '/drift/quick/done' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    for (const item of (b.ids || []).slice(0, 200)) await d.prepare('DELETE FROM drift_quick_items WHERE id = ?1 AND item = ?2').bind(id, String(item)).run();
    return reply({ok:true});
  }
  return reply({error:'not found'}, 404);
}
