// All the shop and staff logic. The live site runs this on the server (src/worker.js).
// The preview runs the same code in the browser with an in-memory store.
import {ITEMS, METHODS, quote} from './catalog.js';
const LEVEL = {officer:1, admin:2, owner:3};
export const SETTINGS = ['javaIp','bedrockIp','bedrockPort','discord','facebook','instagram','youtube','email','bkash','nagad','rocket','salePct','saleEnds','vote1','vote2','vote3'];
const LINKS = ['discord','facebook','instagram','youtube','vote1','vote2','vote3'];
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const code = p => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; while (s.length < 10) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += A[b % 31]; } return p + '-' + s; };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
class Err extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const need = (ok, msg, status = 400) => { if (!ok) throw new Err(status, msg); };
export function gameName(name, edition) { // also keeps anything odd out of console commands
  const n = text(name, 20);
  if (edition === 'java') { need(/^[A-Za-z0-9_]{3,16}$/.test(n), 'Java names use 3 to 16 letters, numbers or underscores.'); return n; }
  need(edition === 'bedrock', 'Choose Java or Bedrock.');
  need(/^[A-Za-z0-9_ ]{3,16}$/.test(n), 'Enter your Bedrock gamertag without the # number.');
  return '.' + n.replace(/ /g, '_'); // Floodgate default: a dot in front, spaces become underscores
}

export async function handle(req, ctx) {
  try { return {status:200, ...(await route(req, ctx))}; }
  catch (e) { if (e instanceof Err) return {status:e.status, body:{error:e.message}}; throw e; }
}

async function route({method, path, body = {}, token, ip = ''}, {store, now = Date.now(), setupKey, status}) {
  const at = `${method} ${path}`, S = (await store.get('settings', 'main')) || {};
  const limit = async (name, max, mins) => need(await store.hit(`${name}:${await sha(ip)}:${Math.floor(now / 60000 / mins)}`, now + mins * 60000) <= max, 'Too many tries. Please wait a while and try again.', 429);
  const getCoupon = async c => { const k = text(c, 20).toUpperCase(); const x = k && await store.get('coupon', k); return x && x.active ? x : null; };
  const me = async lvl => {
    const s = token && await store.get('session', await sha(token));
    need(s && s.exp > now, 'Please sign in again.', 401);
    const u = await store.get('staff', s.user); need(u, 'Please sign in again.', 401);
    need(LEVEL[u.role] >= lvl, 'Your role cannot do this.', 403); return u;
  };
  const log = (u, what) => store.put('log', `${now}-${rand(4)}`, {who:u.name, what, at:now}, now);
  const session = async id => { const t = rand(32); await store.put('session', await sha(t), {user:id, exp:now + 12 * 3600e3}, now); return t; };
  const makeStaff = async (name, pass, role) => {
    const n = text(name, 20); need(/^[A-Za-z0-9_]{3,20}$/.test(n), 'Staff names use 3 to 20 letters, numbers or underscores.');
    need(/^[0-9a-f]{64}$/.test(pass || ''), 'Choose a password with at least 12 characters.'); // the browser sends a slow hash, never the password
    const salt = rand(16), u = {name:n, role, salt, hash:await sha(salt + pass), made:now};
    need(await store.add('staff', n.toLowerCase(), u, now), 'That staff name is already used.'); return u;
  };

  // ---------- public ----------
  if (at === 'GET config') {
    const pub = {}; for (const k of SETTINGS) pub[k] = S[k] || '';
    const recent = (await store.list('order', 60)).filter(o => o.show && (o.status === 'approved' || o.status === 'delivered')).slice(0, 5).map(o => ({name:o.gift || o.ign, item:o.lines[0].n}));
    return {body:{settings:pub, recent, news:await store.list('news', 20), now}};
  }
  if (at === 'GET status') return {body:S.javaIp && status ? await status(S.javaIp) : {known:false}};
  if (at === 'POST quote') {
    await limit('quote', 200, 10); const c = await getCoupon(body.coupon);
    need(!body.coupon || c, 'That code is not valid.'); const q = quote(body.cart, S, c, now); need(q, 'Your cart is empty.'); return {body:q};
  }
  if (at === 'POST orders') {
    await limit('order', 8, 60);
    const ign = gameName(body.ign, body.edition), gift = body.gift ? gameName(body.gift, body.giftEdition || body.edition) : '';
    const c = await getCoupon(body.coupon); need(!body.coupon || c, 'That code is not valid.');
    const q = quote(body.cart, S, c, now); need(q, 'Your cart is empty.');
    need(METHODS.some(m => m[0] === body.method), 'Choose a payment method.');
    const contact = text(body.contact, 80); need(contact.length >= 3, 'Add an email or Discord name so staff can reach you.');
    let trx = '', last4 = ''; const id = code('BE');
    if (body.method !== 'discord') {
      need(S[body.method], 'This payment method is not open yet.');
      trx = text(body.trx, 24).toUpperCase(); need(/^[A-Z0-9]{6,20}$/.test(trx), 'Check the transaction ID (TrxID). It has only letters and numbers.');
      last4 = text(body.last4, 4); need(/^\d{4}$/.test(last4), 'Enter the last 4 digits of the number you paid from.');
      need(await store.add('trx', `${body.method}:${trx}`, {order:id}, now), 'This transaction ID was already used.');
    }
    const o = {id, ign, gift, contact, lines:q.lines, sub:q.sub, off:q.off, total:q.total, coupon:c ? c.id : '', method:body.method, trx, last4, show:!!body.show, status:'waiting', at:now};
    await store.put('order', id, o, now); return {body:pubOrder(o)};
  }
  let m;
  if ((m = at.match(/^GET orders\/(BE-[A-Z0-9]{10})$/))) { await limit('track', 60, 10); const o = await store.get('order', m[1]); need(o, 'No order with that number.', 404); return {body:pubOrder(o)}; }
  if (at === 'POST tickets') {
    await limit('ticket', 5, 60);
    const t = {id:code('T'), name:text(body.name, 20), contact:text(body.contact, 80), topic:text(body.topic, 40), msg:text(body.msg, 1500), status:'open', reply:'', at:now};
    need(t.name.length >= 3 && t.contact.length >= 3 && t.msg.length >= 10, 'Fill in your name, a contact and at least one full sentence.');
    await store.put('ticket', t.id, t, now); return {body:{id:t.id, status:t.status}};
  }
  if ((m = at.match(/^GET tickets\/(T-[A-Z0-9]{10})$/))) { await limit('track', 60, 10); const t = await store.get('ticket', m[1]); need(t, 'No ticket with that number.', 404); return {body:{id:t.id, topic:t.topic, status:t.status, reply:t.reply}}; }

  // ---------- staff sign-in ----------
  if (at === 'GET staff/state') return {body:{setup:(await store.list('staff', 1)).length === 0}};
  if (at === 'POST staff/setup') {
    await limit('login', 10, 15); need((await store.list('staff', 1)).length === 0, 'The owner account already exists.', 403);
    need(setupKey && await sha(String(body.key || '')) === await sha(setupKey), 'The setup key is wrong.', 403);
    const u = await makeStaff(body.name, body.pass, 'owner'); await log(u, 'Created the owner account'); return {token:await session(u.name.toLowerCase()), body:{name:u.name, role:u.role}};
  }
  if (at === 'POST staff/login') {
    await limit('login', 10, 15); const id = text(body.name, 20).toLowerCase(), u = await store.get('staff', id);
    const h = await sha((u ? u.salt : 'x') + String(body.pass || '')); need(u && h === u.hash, 'Wrong name or password.', 401);
    return {token:await session(id), body:{name:u.name, role:u.role}};
  }
  if (at === 'POST staff/logout') { if (token) await store.del('session', await sha(token)); return {token:'', body:{ok:true}}; }
  if (at === 'GET staff/me') { const u = await me(1); return {body:{name:u.name, role:u.role}}; }

  // ---------- staff work ----------
  if (at === 'GET staff/tickets') { await me(1); return {body:await store.list('ticket', 100)}; }
  if (at === 'POST staff/ticket') {
    const u = await me(1), t = await store.get('ticket', text(body.id, 20)); need(t, 'Ticket not found.', 404);
    t.reply = text(body.reply, 1500); t.status = body.close ? 'closed' : 'answered'; t.by = u.name; await store.put('ticket', t.id, t, t.at); await log(u, `Answered ticket ${t.id}`); return {body:t};
  }
  if (at === 'GET staff/orders') { await me(2); return {body:(await store.list('order', 200)).map(o => ({...o, commands:commands(o)}))}; }
  if (at === 'POST staff/order') {
    const u = await me(2), o = await store.get('order', text(body.id, 20)); need(o, 'Order not found.', 404);
    const next = {waiting:['approved','rejected'], approved:['delivered'], delivered:[], rejected:['waiting']}[o.status];
    need(next.includes(body.status), 'This order was already changed. Reload the list.', 409);
    o.status = body.status; o.by = u.name; if (body.status === 'rejected') o.note = text(body.note, 200);
    await store.put('order', o.id, o, o.at); await log(u, `Order ${o.id}: ${o.status}`); return {body:{...o, commands:commands(o)}};
  }
  if (at === 'POST staff/news') { const u = await me(2), n = {id:`${now}`, title:text(body.title, 80), text:text(body.text, 600), at:now}; need(n.title && n.text, 'Add a title and a text.'); await store.put('news', n.id, n, now); await log(u, `Posted news: ${n.title}`); return {body:n}; }
  if (at === 'POST staff/news/delete') { const u = await me(2); await store.del('news', text(body.id, 20)); await log(u, 'Deleted a news post'); return {body:{ok:true}}; }
  if (at === 'GET staff/coupons') { await me(3); return {body:await store.list('coupon', 100)}; }
  if (at === 'POST staff/coupon') {
    const u = await me(3), id = text(body.id, 20).toUpperCase(), pct = Number(body.pct); need(/^[A-Z0-9]{3,20}$/.test(id) && Number.isInteger(pct) && pct >= 1 && pct <= 90, 'Use a code of 3 to 20 letters or numbers, and a discount from 1 to 90.');
    const c = {id, pct, creator:text(body.creator, 30), active:body.active !== false, at:now}; await store.put('coupon', id, c, now); await log(u, `Saved code ${id}`); return {body:c};
  }
  if (at === 'GET staff/team') { await me(3); return {body:(await store.list('staff', 50)).map(u => ({name:u.name, role:u.role}))}; }
  if (at === 'POST staff/team') { const u = await me(3); need(body.role === 'admin' || body.role === 'officer', 'Choose Admin or Officer.'); const n = await makeStaff(body.name, body.pass, body.role); await log(u, `Added ${n.role} ${n.name}`); return {body:{name:n.name, role:n.role}}; }
  if (at === 'POST staff/team/delete') { const u = await me(3), id = text(body.name, 20).toLowerCase(), x = await store.get('staff', id); need(x && x.role !== 'owner', 'The owner cannot be removed.'); await store.del('staff', id); await log(u, `Removed ${x.name}`); return {body:{ok:true}}; }
  if (at === 'POST staff/settings') {
    const u = await me(3), n = {...S};
    for (const k of SETTINGS) if (k in body) {
      const v = text(body[k], 200);
      if (LINKS.includes(k) && v) { let url; try { url = new URL(v); } catch {} need(url && url.protocol === 'https:', `The ${k} link must start with https://`); }
      if ((k === 'javaIp' || k === 'bedrockIp') && v) need(/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(v), 'The server address can only have letters, numbers, dots and a port.');
      if (['bkash','nagad','rocket'].includes(k) && v) need(/^01\d{9,10}$/.test(v), 'Payment numbers start with 01 and have 11 digits (Rocket can have 12).');
      if (k === 'salePct' && v) need(/^\d{1,2}$/.test(v) && Number(v) <= 90, 'The sale discount must be from 0 to 90.');
      n[k] = v;
    }
    await store.put('settings', 'main', n, now); await log(u, 'Changed settings'); return {body:n};
  }
  if (at === 'GET staff/log') { await me(3); return {body:await store.list('log', 100)}; }
  throw new Err(404, 'Not found.');
}
const pubOrder = o => ({id:o.id, ign:o.ign, gift:o.gift, lines:o.lines, total:o.total, off:o.off, method:o.method, status:o.status, note:o.note || '', at:o.at});
const commands = o => o.lines.flatMap(l => { const i = ITEMS.find(x => x.id === l.id); return i && i.cmd ? [i.cmd.replaceAll('{player}', o.gift || o.ign)] : []; });

export function memoryStore() {
  const m = new Map(), hits = new Map(), k = (a, b) => a + '/' + b, copy = x => x === undefined ? null : JSON.parse(JSON.stringify(x));
  return {
    async get(a, b) { return copy(m.get(k(a, b))?.v); },
    async put(a, b, v, at) { m.set(k(a, b), {a, v:copy(v), at}); },
    async add(a, b, v, at) { if (m.has(k(a, b))) return false; m.set(k(a, b), {a, v:copy(v), at}); return true; },
    async del(a, b) { m.delete(k(a, b)); },
    async list(a, n) { return [...m.values()].filter(x => x.a === a).sort((x, y) => y.at - x.at).slice(0, n).map(x => copy(x.v)); },
    async hit(key) { const n = (hits.get(key) || 0) + 1; hits.set(key, n); return n; }
  };
}
