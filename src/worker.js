// The server part: runs on Cloudflare Workers and keeps the data in a D1 database.
import {handle, MailError} from './core.js';
import {STAFF, FAQ} from '../public/catalog.js';
import {PAGES, href} from '../public/pages.js';
let ready;
const setup = db => ready ||= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id))'),
  db.prepare('CREATE INDEX IF NOT EXISTS docs_at ON docs (kind, at DESC)'),
  db.prepare('CREATE TABLE IF NOT EXISTS hits (id TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)')
]).catch(e => { ready = null; throw e; });
const placed = new Map();
const store = db => ({
  async get(k, id) { const r = await db.prepare('SELECT data FROM docs WHERE kind=? AND id=?').bind(k, id).first(); return r ? JSON.parse(r.data) : null; },
  async put(k, id, v, at) { await db.prepare('INSERT INTO docs VALUES (?,?,?,?) ON CONFLICT (kind,id) DO UPDATE SET data=excluded.data, at=excluded.at').bind(k, id, JSON.stringify(v), at).run(); },
  async add(k, id, v, at) { const r = await db.prepare('INSERT INTO docs VALUES (?,?,?,?) ON CONFLICT DO NOTHING').bind(k, id, JSON.stringify(v), at).run(); return r.meta.changes > 0; },
  async del(k, id) { await db.prepare('DELETE FROM docs WHERE kind=? AND id=?').bind(k, id).run(); },
  async list(k, n) { return (await db.prepare('SELECT data FROM docs WHERE kind=? ORDER BY at DESC LIMIT ?').bind(k, n).all()).results.map(r => JSON.parse(r.data)); },
  async listIds(k, n) { return (await db.prepare('SELECT id, data FROM docs WHERE kind=? ORDER BY at DESC LIMIT ?').bind(k, n).all()).results.map(r => ({...JSON.parse(r.data), id:r.id})); },
  async batch(l) { await db.batch(l.map(([op, k, id, v, at]) => db.prepare(`INSERT INTO docs VALUES (?,?,?,?) ON CONFLICT ${op === 'add' ? 'DO NOTHING' : '(kind,id) DO UPDATE SET data=excluded.data, at=excluded.at'}`).bind(k, id, JSON.stringify(v), at))); },
  async month(k) { // what every player did in one month
    const F = ['play','mobs','kills'], s = F.map(f => `json_extract(data,'$.${f}')-COALESCE(json_extract(data,'$.m.b.${f}'),0)`), r = F.map(f => `json_extract(data,'$.rw.${f}')`);
    return (await db.prepare(`SELECT json_extract(data,'$.n') n, CASE WHEN json_extract(data,'$.m.k')=?1 THEN 1 ELSE 0 END cur, ${F.map((f, i) => `CASE WHEN json_extract(data,'$.m.k')=?1 THEN ${s[i]} ELSE ${r[i]} END ${f}`).join(', ')}, CASE WHEN json_extract(data,'$.m.k')=?1 THEN COALESCE(json_extract(data,'$.q.total'),0)-COALESCE(json_extract(data,'$.m.b.missions'),0) ELSE json_extract(data,'$.rw.missions') END missions FROM docs WHERE kind='player' AND (json_extract(data,'$.m.k')=?1 OR json_extract(data,'$.rw.k')=?1)`).bind(k).all()).results;
  },
  async have(k, ids) { return ids.length ? (await db.prepare(`SELECT id FROM docs WHERE kind=? AND id IN (${ids.map(() => '?').join()})`).bind(k, ...ids).all()).results.map(r => r.id) : []; },
  async many(k, ids) { return ids.length ? (await db.prepare(`SELECT data FROM docs WHERE kind=? AND id IN (${ids.map(() => '?').join()})`).bind(k, ...ids).all()).results.map(r => JSON.parse(r.data)) : []; },
  async find(k, q, n) { // names that start with q; Bedrock names have a dot in front
    const end = q.slice(0, -1) + String.fromCharCode(q.charCodeAt(q.length - 1) + 1); return (await db.prepare('SELECT data FROM docs WHERE kind=?1 AND ((id>=?2 AND id<?3) OR (id>=?4 AND id<?5)) LIMIT ?6').bind(k, q, end, '.' + q, '.' + end, n).all()).results.map(r => JSON.parse(r.data));
  },
  async top(f, n) { return (await db.prepare("SELECT data FROM docs WHERE kind='player' ORDER BY COALESCE(json_extract(data, ?), 0) DESC LIMIT ?").bind('$.' + f, n).all()).results.map(r => JSON.parse(r.data)); },
  async places(p) { // place of one player among all players, kept for 10 minutes because it reads them all
    const key = JSON.stringify([p.money, p.play, p.kills, p.mobs]), had = placed.get(key); if (had && Date.now() - had.at < 6e5) return had.o;
    const r = await db.prepare("SELECT COUNT(*) n, SUM(COALESCE(json_extract(data,'$.money'),0)>?) money, SUM(json_extract(data,'$.play')>?) play, SUM(json_extract(data,'$.kills')>?) kills, SUM(json_extract(data,'$.mobs')>?) mobs FROM docs WHERE kind='player'").bind(p.money || 0, p.play, p.kills, p.mobs).first(), o = {of:r.n};
    for (const k of ['money','play','kills','mobs']) if (p[k] > 0) o[k] = r[k] + 1; if (placed.size > 500) placed.clear(); placed.set(key, {o, at:Date.now()}); return o;
  },
  async tally(k) { return Object.fromEntries((await db.prepare("SELECT json_extract(data,'$.entry') e, COUNT(*) n FROM docs WHERE kind=? GROUP BY e").bind(k).all()).results.map(r => [r.e, r.n])); },
  async hit(id, exp) { if (Math.random() < .02) await db.batch([db.prepare('DELETE FROM hits WHERE exp<?').bind(Date.now()), db.prepare("DELETE FROM docs WHERE kind IN ('session','code','newpass') AND at<?").bind(Date.now() - 864e5), db.prepare("DELETE FROM docs WHERE (kind='pcode' AND at<?) OR (kind='psession' AND at<?)").bind(Date.now() - 36e5, Date.now() - 31 * 864e5)]); return (await db.prepare('INSERT INTO hits VALUES (?,1,?) ON CONFLICT (id) DO UPDATE SET n=n+1 RETURNING n').bind(id, exp).first()).n; }
});
async function status(ip) { // live player count, from the public mcstatus.io service
  try {
    const r = await fetch('https://api.mcstatus.io/v2/status/java/' + encodeURIComponent(ip), {cf:{cacheTtl:60, cacheEverything:true}, signal:AbortSignal.timeout(6000)});
    if (!r.ok) return {known:false}; const j = await r.json();
    return {known:true, online:!!j.online, players:j.players?.online ?? 0, max:j.players?.max ?? 0};
  } catch { return {known:false}; }
}
async function discord(id) { // public widget of the Discord server
  try {
    const r = await fetch(`https://discord.com/api/guilds/${id}/widget.json`, {cf:{cacheTtl:120, cacheEverything:true}, signal:AbortSignal.timeout(5000)});
    if (!r.ok) return {known:false}; const j = await r.json(); return {known:true, name:String(j.name || ''), online:Number(j.presence_count) || 0, voice:Array.isArray(j.members) ? j.members.filter(m => m.channel_id).length : 0};
  } catch { return {known:false}; }
}
async function notify(url, content) { // a failed message must never stop an order
  try { await fetch(url, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({content:content.slice(0, 1900), allowed_mentions:{parse:[]}}), signal:AbortSignal.timeout(4000)}); } catch {}
}
const mailer = url => async ({key, from, to, subject, text}) => { // sends one email through Brevo
  let r; try { r = await fetch(url, {method:'POST', headers:{'api-key':key, 'content-type':'application/json', accept:'application/json'}, body:JSON.stringify({sender:{name:'Blue Elorian SMP', email:from}, to:[{email:to}], subject, textContent:text}), signal:AbortSignal.timeout(8000)}); } catch { throw new MailError('The email service did not answer. Please try again.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new MailError(`Brevo did not send the email: ${String(j.message || r.status).slice(0, 200)}`); }
};
async function photo(db, id) {
  const r = await db.prepare("SELECT data FROM docs WHERE kind='photodata' AND id=?").bind(id).first(); if (!r) return new Response('Not found', {status:404});
  const s = atob(r.data.slice(1, -1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Response(b, {headers:{'content-type':'image/jpeg', 'x-content-type-options':'nosniff', 'cache-control':'public, max-age=31536000, immutable'}});
}
async function skin(db, name) { // Minecraft head, only for people on the staff page
  const none = new Response('Not found', {status:404, headers:{'cache-control':'public, max-age=600'}});
  const r = await db.prepare("SELECT data FROM docs WHERE kind='page' AND id='team'").first(), list = r ? JSON.parse(r.data) : STAFF.map(s => ({name:s[1]}));
  if (!list.some(m => m.name === name)) return none;
  try {
    const f = await fetch(`https://mc-heads.net/avatar/${name}/96.png`, {cf:{cacheTtl:86400, cacheEverything:true}, signal:AbortSignal.timeout(5000)}); if (!f.ok || !(f.headers.get('content-type') || '').startsWith('image/png')) return none;
    const b = await f.arrayBuffer(); return b.byteLength > 100000 ? none : new Response(b, {headers:{'content-type':'image/png', 'x-content-type-options':'nosniff', 'cache-control':'public, max-age=86400'}});
  } catch { return none; }
}
async function skinFile(db, name) { // the skin file of a player, drawn on the player card
  const none = new Response('Not found', {status:404, headers:{'cache-control':'public, max-age=600'}}), r = await db.prepare("SELECT data FROM docs WHERE kind='player' AND id=?").bind(name.toLowerCase()).first(); if (!r) return none; // only names that played on the server
  const get = (u, sec) => fetch(u, {cf:{cacheTtl:sec, cacheEverything:true}, signal:AbortSignal.timeout(5000)}), png = async u => { try { const f = await get(u, 86400); if (!f.ok) return null; const b = await f.arrayBuffer(), s = new Uint8Array(b); return b.byteLength > 100000 || s[0] !== 137 || s[1] !== 80 ? null : b; } catch { return null; } };
  const p = JSON.parse(r.data), tex = h => /^[0-9a-f]{40,64}$/.test(h || '') ? png('https://textures.minecraft.net/texture/' + h) : null; let b = await tex(p.skin);
  if (!b && p.n[0] !== '.') b = await png('https://mc-heads.net/skin/' + p.n); // the server sent no skin, for example because the player was offline: look it up by name
  if (!b && p.n[0] === '.') try { // Bedrock players: their Xbox name, then the skin that Geyser keeps
    const x = await get('https://api.geysermc.org/v2/xbox/xuid/' + encodeURIComponent(p.n.slice(1).replace(/_/g, ' ')), 86400), id = x.ok && String((await x.json()).xuid || ''); if (/^\d{10,20}$/.test(id)) { const s = await get('https://api.geysermc.org/v2/skin/' + id, 86400); if (s.ok) b = await tex((await s.json()).texture_id); }
  } catch { /* the page draws a plain figure */ }
  return b ? new Response(b, {headers:{'content-type':'image/png', 'x-content-type-options':'nosniff', 'cache-control':'public, max-age=3600'}}) : none;
}
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
async function page(env, url, p) { // same page file, with the right title and description for each address
  const r = await env.ASSETS.fetch(new Request(url.origin + '/')), who = p === 'player' || p === 'rewind' ? (url.searchParams.get('p') || '').match(/^\.?[A-Za-z0-9_]{2,20}$/)?.[0] : '', [title, desc] = who ? [`${who}${p === 'rewind' ? ', Elorian Rewind' : ''} | Blue Elorian SMP`, p === 'rewind' ? `The month of ${who} on Blue Elorian SMP.` : `Player card of ${who}: rank, playtime, kills and more on Blue Elorian SMP.`] : PAGES[p], link = url.origin + href(p) + (who ? '?p=' + who : '');
  const faq = p === 'faq' ? await setup(env.DB).then(() => store(env.DB).get('page', 'faq')).catch(() => null) || FAQ : null, ld = p === 'home' ? {'@context':'https://schema.org', '@graph':[{'@type':'WebSite', name:'Blue Elorian SMP', url:link}, {'@type':'Organization', name:'Blue Elorian SMP', url:link, logo:url.origin + '/icon-512.png'}]} : faq ? {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:faq.map(f => ({'@type':'Question', name:f[0], acceptedAnswer:{'@type':'Answer', text:f[1]}}))} : null; // search engines read this
  const set = v => ({element(e) { e.setAttribute('content', v); }});
  const out = new HTMLRewriter().on('title', {element(e) { e.setInnerContent(title); }}).on('meta[name=description]', set(desc)).on('meta[property="og:title"]', set(title)).on('meta[property="og:description"]', set(desc)).on('meta[property="og:url"]', set(link)).on('meta[property="og:image"]', set(url.origin + '/bg/night.jpg')).on('link[rel=canonical]', {element(e) { e.setAttribute('href', link); }})
    .on('head', {element(e) { if (ld) e.append(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`, {html:true}); if (who) e.append('<meta name="robots" content="noindex">', {html:true}); }}).transform(r);
  const h = new Headers(out.headers); h.set('content-security-policy', CSP); h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'strict-origin-when-cross-origin'); h.set('strict-transport-security', 'max-age=31536000'); h.set('permissions-policy', 'camera=(), microphone=(), geolocation=()'); h.set('cache-control', 'no-cache'); h.delete('etag');
  return new Response(out.body, {status:r.status, headers:h});
}
const reply = (code, body, extra = {}) => new Response(JSON.stringify(body), {status:code, headers:{'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff', ...extra}});
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/robots.txt') return new Response(`User-agent: *\nDisallow: /api/\nSitemap: ${url.origin}/sitemap.xml\n`, {headers:{'content-type':'text/plain'}});
    if (url.pathname === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(PAGES).map(p => `<url><loc>${url.origin}${href(p)}</loc></url>`).join('')}</urlset>`, {headers:{'content-type':'application/xml'}});
    if (url.pathname === '/panel') { // the staff panel is its own page, with no link from the public site
      const r = await env.ASSETS.fetch(new Request(url.origin + '/panel')), h = new Headers(r.headers); h.set('content-security-policy', CSP); h.set('x-robots-tag', 'noindex, nofollow'); h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'no-referrer'); h.set('strict-transport-security', 'max-age=31536000'); h.set('permissions-policy', 'camera=(), microphone=(), geolocation=()'); h.set('cache-control', 'no-store'); return new Response(r.body, {status:r.status, headers:h});
    }
    if (url.pathname === '/staff.js') return new Response('Not found', {status:404});
    const p = url.pathname === '/' ? 'home' : url.pathname.slice(1);
    if (Object.hasOwn(PAGES, p) && (request.method === 'GET' || request.method === 'HEAD')) return page(env, url, p);
    if (!url.pathname.startsWith('/api/')) {
      const r = await env.ASSETS.fetch(request); if (r.status !== 404 || !(request.headers.get('accept') || '').includes('text/html')) return r;
      const f = await env.ASSETS.fetch(new Request(url.origin + '/404')), h = new Headers(f.headers); h.set('content-security-policy', CSP); h.set('x-content-type-options', 'nosniff'); h.set('x-robots-tag', 'noindex'); h.set('cache-control', 'no-store'); return new Response(f.body, {status:404, headers:h});
    }
    try {
      let body = {};
      if (request.method === 'POST') {
        if (!(request.headers.get('content-type') || '').startsWith('application/json')) return reply(415, {error:'Send JSON.'});
        const origin = request.headers.get('origin'); if (origin && origin !== url.origin) return reply(403, {error:'Wrong site.'});
        const t = await request.text(); if (t.length > (url.pathname === '/api/server/push' ? 120000 : ['/api/staff/photo', '/api/contest/entry'].includes(url.pathname) ? 720000 : 20000)) return reply(413, {error:'Too long.'});
        try { body = JSON.parse(t); } catch { return reply(400, {error:'Bad JSON.'}); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, {error:'Bad JSON.'});
      } else if (request.method !== 'GET') return reply(405, {error:'Not allowed.'});
      await setup(env.DB);
      const shot = url.pathname.match(/^\/api\/photo\/([0-9a-f]{10,30})$/); if (shot) return photo(env.DB, shot[1]);
      const head = url.pathname.match(/^\/api\/skin\/([A-Za-z0-9_]{3,16})$/); if (head) return skin(env.DB, head[1]);
      const file = url.pathname.match(/^\/api\/body\/(\.?[A-Za-z0-9_]{2,20})$/); if (file) return skinFile(env.DB, file[1]);
      const token = (request.headers.get('cookie') || '').match(/(?:^|; )be_staff=([0-9a-f]{64})/)?.[1];
      if (url.pathname === '/api/staff.js') { // the staff tools, only for people who are signed in
        const ok = request.method === 'GET' && (await handle({method:'GET', path:'staff/me', token}, {store:store(env.DB)})).status === 200; if (!ok) return new Response('Not found', {status:404, headers:{'cache-control':'no-store'}});
        const f = await env.ASSETS.fetch(new Request(url.origin + '/staff.js')); return new Response(f.body, {status:f.status, headers:{'content-type':'text/javascript; charset=utf-8', 'x-content-type-options':'nosniff', 'cache-control':'no-store'}});
      }
      const r = await handle({method:request.method, path:url.pathname.slice(5), body, token, player:(request.headers.get('cookie') || '').match(/(?:^|; )be_player=([0-9a-f]{64})/)?.[1], dev:(request.headers.get('cookie') || '').match(/(?:^|; )be_dev=([0-9a-f]{32})/)?.[1], auth:request.headers.get('authorization') || '', ip:request.headers.get('cf-connecting-ip') || ''}, {store:store(env.DB), setupKey:env.SETUP_KEY, status, discord, notify, mail:mailer(env.MAIL_URL || 'https://api.brevo.com/v3/smtp/email'), later:p => ctx.waitUntil(p), ai:env.AI ? (m, x) => env.AI.run(m, x) : null});
      if (r.dev) return reply(r.status, r.body, {'set-cookie':`be_dev=${r.dev}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000`});
      if (r.player !== undefined) return reply(r.status, r.body, {'set-cookie':`be_player=${r.player}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${r.player ? 2592000 : 0}`});
      return reply(r.status, r.body, r.token === undefined ? {} : {'set-cookie':`be_staff=${r.token}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${r.token ? 43200 : 0}`});
    } catch (e) { console.error(e); if (/daily row (read|write) limit/i.test(String(e?.message))) return reply(503, {error:'The website has reached its free limit for today. It works again after midnight UTC.'}); return reply(500, {error:'Something went wrong on the server. Please try again.', why:/^D1_/.test(String(e?.message)) ? String(e.message).slice(0, 140) : 'code'}); }
  }
};
