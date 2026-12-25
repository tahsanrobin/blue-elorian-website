// The server part: runs on Cloudflare Workers and keeps the data in a D1 database.
import {handle} from '../public/core.js';
let ready;
const setup = db => ready ||= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id))'),
  db.prepare('CREATE INDEX IF NOT EXISTS docs_at ON docs (kind, at DESC)'),
  db.prepare('CREATE TABLE IF NOT EXISTS hits (id TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)')
]).catch(e => { ready = null; throw e; });
const store = db => ({
  async get(k, id) { const r = await db.prepare('SELECT data FROM docs WHERE kind=? AND id=?').bind(k, id).first(); return r ? JSON.parse(r.data) : null; },
  async put(k, id, v, at) { await db.prepare('INSERT INTO docs VALUES (?,?,?,?) ON CONFLICT (kind,id) DO UPDATE SET data=excluded.data').bind(k, id, JSON.stringify(v), at).run(); },
  async add(k, id, v, at) { const r = await db.prepare('INSERT INTO docs VALUES (?,?,?,?) ON CONFLICT DO NOTHING').bind(k, id, JSON.stringify(v), at).run(); return r.meta.changes > 0; },
  async del(k, id) { await db.prepare('DELETE FROM docs WHERE kind=? AND id=?').bind(k, id).run(); },
  async list(k, n) { return (await db.prepare('SELECT data FROM docs WHERE kind=? ORDER BY at DESC LIMIT ?').bind(k, n).all()).results.map(r => JSON.parse(r.data)); },
  async hit(id, exp) { if (Math.random() < .02) await db.prepare('DELETE FROM hits WHERE exp<?').bind(Date.now()).run(); return (await db.prepare('INSERT INTO hits VALUES (?,1,?) ON CONFLICT (id) DO UPDATE SET n=n+1 RETURNING n').bind(id, exp).first()).n; }
});
async function status(ip) { // live player count, from the public mcstatus.io service
  try {
    const r = await fetch('https://api.mcstatus.io/v2/status/java/' + encodeURIComponent(ip), {cf:{cacheTtl:60, cacheEverything:true}, signal:AbortSignal.timeout(6000)});
    if (!r.ok) return {known:false}; const j = await r.json();
    return {known:true, online:!!j.online, players:j.players?.online ?? 0, max:j.players?.max ?? 0};
  } catch { return {known:false}; }
}
const reply = (code, body, extra = {}) => new Response(JSON.stringify(body), {status:code, headers:{'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff', ...extra}});
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      let body = {};
      if (request.method === 'POST') {
        if (!(request.headers.get('content-type') || '').startsWith('application/json')) return reply(415, {error:'Send JSON.'});
        const origin = request.headers.get('origin'); if (origin && origin !== url.origin) return reply(403, {error:'Wrong site.'});
        const t = await request.text(); if (t.length > 20000) return reply(413, {error:'Too long.'});
        try { body = JSON.parse(t); } catch { return reply(400, {error:'Bad JSON.'}); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, {error:'Bad JSON.'});
      } else if (request.method !== 'GET') return reply(405, {error:'Not allowed.'});
      await setup(env.DB);
      const token = (request.headers.get('cookie') || '').match(/(?:^|; )be_staff=([0-9a-f]{64})/)?.[1];
      const r = await handle({method:request.method, path:url.pathname.slice(5), body, token, ip:request.headers.get('cf-connecting-ip') || ''}, {store:store(env.DB), setupKey:env.SETUP_KEY, status});
      return reply(r.status, r.body, r.token === undefined ? {} : {'set-cookie':`be_staff=${r.token}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${r.token ? 43200 : 0}`});
    } catch (e) { console.error(e); return reply(500, {error:'Something went wrong on the server. Please try again.'}); }
  }
};
