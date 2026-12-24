// Widget feed: the page publishes a small readable summary; a Scriptable widget reads it with a read-only link.
const HEAD = {'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS','Cache-Control':'no-store'};
const reply = (o, s = 200) => new Response(JSON.stringify(o), {status:s, headers:HEAD});
const table = d => d.prepare('CREATE TABLE IF NOT EXISTS drift_widget (id TEXT, who TEXT, token TEXT, money INTEGER, data TEXT, PRIMARY KEY (id, who))').run();

// Deleting the cloud copy also deletes what the widgets can read.
export async function dropWidget(req, env, idOf, keyOf) {
  const key = keyOf(req);
  if (!key) return;
  await table(env.DB);
  await env.DB.prepare('DELETE FROM drift_widget WHERE id = ?1').bind(await idOf(key)).run();
}

export async function widgetRoute(req, env, url, idOf, keyOf) {
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers:HEAD});
  const d = env.DB, path = url.pathname;
  await table(d);
  const read = /^\/drift\/widget\/([a-f0-9]{32})$/.exec(path);
  if (read) {
    const row = await d.prepare('SELECT data FROM drift_widget WHERE token = ?1').bind(read[1]).first();
    if (!row) return reply({msg:'Widget link not found.'}, 404);
    return row.data ? new Response(row.data, {headers:HEAD}) : reply({msg:'Open the planner once to fill the widgets.'}, 404);
  }
  const key = keyOf(req);
  if (!key) return reply({error:'Add a valid Drift sync key to continue.'}, 401);
  const id = await idOf(key), who = url.searchParams.get('who') === 'w' ? 'w' : 'j';
  const row = await d.prepare('SELECT money FROM drift_widget WHERE id = ?1 AND who = ?2').bind(id, who).first();
  if (path === '/drift/widget/status') return reply({on:!!row, money:!!(row && row.money)});
  if (path === '/drift/widget/token' && req.method === 'POST') {
    const token = crypto.randomUUID().replace(/-/g, '');
    await d.prepare('INSERT OR REPLACE INTO drift_widget (id, who, token, money, data) VALUES (?1, ?2, ?3, ?4, NULL)').bind(id, who, token, url.searchParams.get('money') === '1' ? 1 : 0).run();
    return reply({token});
  }
  if (path === '/drift/widget/off' && req.method === 'POST') {
    await d.prepare('DELETE FROM drift_widget WHERE id = ?1 AND who = ?2').bind(id, who).run();
    return reply({ok:true});
  }
  if (path === '/drift/widget/data' && req.method === 'PUT') {
    if (!row) return reply({on:false});
    const b = await req.json().catch(() => null);
    if (!b || !Array.isArray(b.events)) return reply({error:'bad data'}, 400);
    if (!row.money) delete b.spend;
    const data = JSON.stringify(b);
    if (data.length > 300000) return reply({error:'too large'}, 413);
    await d.prepare('UPDATE drift_widget SET data = ?3 WHERE id = ?1 AND who = ?2').bind(id, who, data).run();
    return reply({on:true});
  }
  return reply({error:'not found'}, 404);
}
