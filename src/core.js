// All the shop and staff logic. The live site runs this on the server (src/worker.js).
// 
import {ITEMS, METHODS, BOARDS, CATS, IMGS, PERKS, GOALS, quote} from '../public/catalog.js';
import {ask, facts, pickBuild, DAILY_MAX} from './ai.js';
import {realm} from './realm.js';
import {market, takeMarket, suspicious} from './market.js';
import {GIFTS, NEED, BACKS, FRAMES, gift, war, look, rankLevel} from '../public/extras.js';
import {step, progress, payFor, weekNo, weekEnd, dayEnd, BADGES, track, gains, months, reached, dayNo, monthOf, RACE} from '../public/quests.js';
const LEVEL = {officer:1, admin:2, owner:3};
export const SETTINGS = ['javaIp','bedrockIp','bedrockPort','discord','facebook','instagram','youtube','email','bkash','nagad','rocket','salePct','saleEnds','vote1','vote2','vote3','map','discordId','about','season','apply','rankSale','dailyPay','weeklyPay','gifts','aiChat','off_winter','off_eid','off_halloween','off_bijoy','off_rain'];
const md = s => String(s).replace(/[\\*_~`|>#@\[\]()]/g, '\\$&'), num = v => Number(v || 0).toLocaleString('en');
/** One story line as a Discord message. Small things like the mission of the day are left out. */
const liveLine = ({t, n, v}) => { const N = `**${md(n)}**`, f = {boss:() => `\u2694\ufe0f ${N} beat **${md(v)}**`, champ:() => `\ud83d\udc51 ${N} is a champion of the month`, goal:() => `\ud83c\udf89 Everyone together reached a goal: **${md(v)}**`, war:() => `\ud83c\udfc6 Team ${N} won the team war of the week`, rank:() => `\ud83d\udc8e ${N} is now **${md(String(v).toUpperCase())}**`, team:() => `\ud83d\udee1\ufe0f New team: ${N}`, new:() => `\ud83d\udc4b ${N} joined the server for the first time`, hunt:() => '', project:() => `\ud83c\udfd7\ufe0f The project **${md(v)}** is finished`, weekly:() => `\u2705 ${N} finished the mission of the week`, money:() => `\ud83d\udcb0 ${N} now owns $${num(v)}`, mobs:() => `\ud83d\udde1\ufe0f ${N} defeated ${num(v)} mobs in total`, play:() => `\u23f3 ${N} played for ${num(v / 60)} hours in total`, kills:() => `\u2694\ufe0f ${N} won ${num(v)} fights in total`}[t]; return f ? f() : ''; };
export const SEASONS = ['auto','off','winter','eid','halloween','rain','bijoy'];
const PRIVATE = ['orderHook','newsHook','liveHook','mailFrom','mailKey']; // only the owner sees these
const LINKS = ['discord','facebook','instagram','youtube','vote1','vote2','vote3'];
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const code = p => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; while (s.length < 10) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += A[b % 31]; } return p + '-' + s; };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const text2 = v => String(v ?? '').slice(0, 2000).split(/\n/).map(x => x.trim()).filter(Boolean).slice(0, 30);
class Err extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export class MailError extends Err { constructor(msg) { super(502, msg); } }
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

async function route({method, path, body = {}, token, player, dev, auth = '', ip = ''}, {store, now = Date.now(), setupKey, status, discord, notify, mail, later, ai}) {
  const at = `${method} ${path}`, S = (await store.get('settings', 'main')) || {};
  const shop = async () => { const s = await store.get('shop', 'main'); if (s) for (const i of s.items) if (i.cmd) i.cmd = i.cmd.replace(/^lp user \{player\} parent add (vip|mvp)plus$/, 'lp user {player} parent add $1+'); return s || {items:ITEMS, perks:PERKS.map(([n, v]) => [n, Array.isArray(v) ? v : [1, 2, 3, 4].map(k => k >= v ? 'yes' : 'no')])}; };
  const ranksOf = l => l.filter(i => i.cat === 'ranks' && !i.off).map(i => i.id);
  const saveShop = async (s, old) => { // when ranks move, their column in the rank table moves too
    const a = ranksOf(old), b = ranksOf(s.items); if (a.join() !== b.join()) s = {...s, perks:s.perks.map(([n, v]) => [n, b.map(id => a.includes(id) ? v[a.indexOf(id)] ?? 'no' : 'no')])};
    await store.put('shop', 'main', s, now);
  };
  const limit = async (name, max, mins) => need(await store.hit(`${name}:${await sha((setupKey || '') + ip)}:${Math.floor(now / 60000 / mins)}`, now + mins * 60000) <= max, 'Too many tries. Please wait a while and try again.', 429);
  const getCoupon = async c => { const k = text(c, 20).toUpperCase(); const x = k && await store.get('coupon', k); return x && x.active ? x : null; };
  const me = async lvl => {
    const s = token && await store.get('session', await sha(token));
    need(s && s.exp > now, 'Please sign in again.', 401);
    const u = await store.get('staff', s.user); need(u && (u.ver || 0) === (s.ver || 0), 'Please sign in again.', 401);
    need(LEVEL[u.role] >= lvl, 'Your role cannot do this.', 403); return u;
  };
  const log = (u, what) => store.put('log', `${now}-${rand(4)}`, {who:u.name, what, at:now}, now);
  const session = async (id, ver = 0) => { const t = rand(32); await store.put('session', await sha(t), {user:id, ver, exp:now + 12 * 3600e3}, now); return t; };
  const gamer = async () => { const s = player && await store.get('psession', await sha(player)); if (!s || s.exp < now) return null; const a = await store.get('account', s.pid); return a && (a.ver || 0) === (s.ver || 0) ? a : null; };
  const own = async id => { const a = await gamer(); if (a) await store.put('own:' + a.n.toLowerCase(), id, {id}, now); return a; }; // orders and tickets that were sent while signed in belong to the account
  const setPass = async (u, pass) => { need(/^[0-9a-f]{64}$/.test(pass || ''), 'Choose a password with at least 12 characters.'); u.salt = rand(16); u.hash = await sha(u.salt + pass); u.ver = (u.ver || 0) + 1; await store.put('staff', u.name.toLowerCase(), u, u.made || now); };
  const gmail = v => { const e = text(v, 100).toLowerCase(); need(/^[a-z0-9._%+-]{1,64}@(gmail|googlemail)\.com$/.test(e), 'Write a full Gmail address, like name@gmail.com.'); return e; };
  const mailOn = !!(S.mailKey && S.mailFrom && mail);
  const byMail = async e => { const m = await store.get('mail', e), u = m && await store.get('staff', m.user); return u && u.email === e ? u : null; };
  const sendCode = async (u, e, link) => { // six digits, 10 minutes, five tries
    need(await store.hit(`code:${await sha(e)}:${Math.floor(now / 36e5)}`, now + 36e5) <= 5, 'Too many codes for this Gmail. Please wait an hour.', 429);
    let n; do n = crypto.getRandomValues(new Uint32Array(1))[0]; while (n >= 4294000000); const c = String(n % 1000000).padStart(6, '0');
    await store.put('code', await sha(e), {user:u.name.toLowerCase(), hash:await sha(e + ':' + c), exp:now + 600000, no:rand(8), link:!!link}, now);
    await mail({key:S.mailKey, from:S.mailFrom, to:e, subject:`${c} is your Blue Elorian staff code`, text:`Your code is ${c}\n\nIt works for 10 minutes. Write it only on the Blue Elorian staff page. Never send it to anyone, not even to staff.\n\nIf you did not ask for a code, you can ignore this email.`});
  };
  const useCode = async (e, code, link) => {
    const id = await sha(e), c = await store.get('code', id); need(c && c.exp > now && c.link === link, 'This code is wrong or too old. Ask for a new one.');
    need(await store.hit('try:' + c.no, now + 36e5) <= 5, 'Too many wrong codes. Ask for a new one.', 429);
    need(await sha(e + ':' + text(code, 12).replace(/\s/g, '')) === c.hash, 'This code is wrong or too old. Ask for a new one.'); await store.del('code', id); return c;
  };
  const setMail = async (u, e) => { const m = await store.get('mail', e), o = m && await store.get('staff', m.user); need(!o || o.email !== e || o.name === u.name, 'This Gmail is already used by another staff member.'); if (u.email && u.email !== e) await store.del('mail', u.email); u.email = e; await store.put('mail', e, {user:u.name.toLowerCase()}, now); };
  const makeStaff = async (name, pass, role) => {
    const n = text(name, 20); need(n.length <= 20 && /^[A-Za-z0-9_.](?: ?[A-Za-z0-9_.]){2,19}$/.test(n), 'Write the gamertag with 3 to 20 letters, numbers, spaces or underscores. No email.');
    need(pass === null || /^[0-9a-f]{64}$/.test(pass || ''), 'Choose a password with at least 12 characters.'); // null: the person makes a password later with a code. The browser sends a slow hash, never the password
    const salt = rand(16), u = {name:n, role, salt, hash:pass === null ? '' : await sha(salt + pass), made:now};
    need(await store.add('staff', n.toLowerCase(), u, now), 'That staff name is already used.'); return u;
  };

  const boards = async () => { const a = await store.get('boards', 'auto'), m = (await store.get('boards', 'main')) || {}; if (!a) return m; const o = {...m, at:a.at, auto:true, month:a.month}; for (const [k] of BOARDS) if (a[k]?.length) o[k] = a[k]; return o; };

  // ---------- public ----------
  const waits = i => S.rankSale !== 'open' && (i.cat === 'ranks' || /parent add/.test(i.cmd || '')); // ranks wait until the owner opens the sale
  const openSale = (q, all) => need(!q.lines.some(l => waits(all.find(i => i.id === l.id))), 'Ranks are coming soon. You can not buy them yet.');
  if (at === 'GET config') {
    const pub = {}; for (const k of SETTINGS) pub[k] = S[k] || ''; for (const k of ['daily', 'weekly']) pub[k + 'Pay'] = String(payFor(S, k));
    const recent = (await store.list('order', 60)).filter(o => o.show && (o.status === 'approved' || o.status === 'delivered')).slice(0, 5).map(o => ({name:o.gift || o.ign, item:o.lines[0].n}));
    const s = await shop();
    return {body:{settings:pub, items:s.items.filter(i => !i.off).map(({cmd, ...i}) => waits({cmd, ...i}) ? {...i, soon:true} : i), perks:s.perks, rules:await store.get('page', 'rules'), faq:await store.get('page', 'faq'), team:await store.get('page', 'team'), recent, news:await store.list('news', 20), events:await store.list('event', 40), photos:await store.list('photo', 60), boards:await boards(), now}};
  }
  if (at === 'GET status') return {body:S.javaIp && status ? await status(S.javaIp) : {known:false}};
  if (at === 'GET discord') return {body:S.discordId && discord ? await discord(S.discordId) : {known:false}};
  if (at === 'POST ai/ask') { // Elorian AI. Questions are not saved here
    need(S.aiChat !== 'off' && ai, 'Elorian AI is off right now. Please use the Support page.', 503); const q = text(body.q, 400); need(q.length >= 2, 'Write a question first.');
    const h = (Array.isArray(body.h) ? body.h : []).slice(-4).map(x => ({q:text(x?.q, 400), a:text(x?.a, 900)})).filter(x => x.q && x.a);
    await limit('ai', 12, 10); await limit('aiday', 50, 1440); need(await store.hit(`ai:all:${Math.floor(now / 864e5)}`, now + 2 * 864e5) <= DAILY_MAX, 'Elorian AI has answered enough for today. It is back tomorrow. Until then, use the Support page.', 429);
    const s = await shop(), [rules, faq, team, news, events, b, w, live] = await Promise.all([store.get('page', 'rules'), store.get('page', 'faq'), store.get('page', 'team'), store.list('news', 3), store.list('event', 10), boards(), store.get('world', 'live'), S.javaIp && status ? status(S.javaIp) : null]);
    const a = await ask(ai, facts({S, items:s.items.filter(i => !i.off).map(i => waits(i) ? {...i, soon:true} : i), perks:s.perks, rules, faq, team, news, events:events.filter(e => e.start > now), boards:b, live, now, v:w?.v || 0, notes:(await store.get('page', 'ai'))?.text || ''}), h, q); need(a, 'Elorian AI could not answer right now. Please try again in a minute.', 503); return {body:{a}};
  }
  if (at === 'POST ai/build') { // the build planner did not understand the text by itself. Uses the same daily allowance as the chat
    const none = 'I do not know this building yet. Choose a design that is near to it, or draw your own plan.'; need(S.aiChat !== 'off' && ai, none, 503); const q = text(body.q, 160); need(q.length >= 2, 'Write what you want to build first.');
    await limit('ai', 12, 10); await limit('aiday', 50, 1440); need(await store.hit(`ai:all:${Math.floor(now / 864e5)}`, now + 2 * 864e5) <= DAILY_MAX, none, 429); const r = await pickBuild(ai, q); need(r, none, 503); return {body:r};
  }
  if (at === 'POST quote') {
    await limit('quote', 200, 10); const c = await getCoupon(body.coupon);
    need(!body.coupon || c, 'That code is not valid.'); const all = (await shop()).items, q = quote(body.cart, S, c, now, all); need(q, 'An item in your cart is no longer sold. Reload the page.'); openSale(q, all); return {body:q};
  }
  if (at === 'POST orders') {
    await limit('order', 8, 60);
    const ign = gameName(body.ign, body.edition), gift = body.gift ? gameName(body.gift, body.giftEdition || body.edition) : '';
    const c = await getCoupon(body.coupon); need(!body.coupon || c, 'That code is not valid.');
    const all = (await shop()).items, q = quote(body.cart, S, c, now, all); need(q, 'An item in your cart is no longer sold. Reload the page.'); openSale(q, all);
    need(METHODS.some(m => m[0] === body.method), 'Choose a payment method.');
    const contact = text(body.contact, 80); need(contact.length >= 3, 'Add an email or Discord name so staff can reach you.');
    let trx = '', last4 = ''; const id = code('BE');
    if (body.method !== 'discord') {
      need(S[body.method], 'This payment method is not open yet.');
      trx = text(body.trx, 24).toUpperCase(); need(/^[A-Z0-9]{6,20}$/.test(trx), 'Check the transaction ID (TrxID). It has only letters and numbers.');
      last4 = text(body.last4, 4); need(/^\d{4}$/.test(last4), 'Enter the last 4 digits of the number you paid from.');
      need(await store.add('trx', `${body.method}:${trx}`, {order:id}, now), 'This transaction ID was already used.');
    }
    const o = {id, ign, gift, contact, lines:q.lines, tpl:q.lines.map(l => ({c:all.find(i => i.id === l.id).cmd || '', q:l.q})), cmds:q.lines.map(l => all.find(i => i.id === l.id).cmd).filter(Boolean).map(x => x.replaceAll('{player}', gift || ign)), sub:q.sub, off:q.off, total:q.total, coupon:c ? c.id : '', method:body.method, trx, last4, show:!!body.show, status:'waiting', at:now};
    const acc = await own(id); if (acc && acc.n.toLowerCase() === ign.toLowerCase()) o.sure = true;
    await store.put('order', id, o, now);
    if (S.orderHook && notify) await notify(S.orderHook, `New order ${id}: ${o.lines.map(l => `${l.q} x ${l.n}`).join(', ')} for ${gift || ign}, ${o.total} taka by ${o.method}. Open the staff area to check it.`);
    return {body:pubOrder(o)};
  }
  // ---------- live world, bosses, community goal ----------
  const told = []; // new lines for the Discord channel
  let queue = null; const tell = async (id, t, n, v = 0, when = now) => { const x = {t, n, v, at:when}; if (queue) return queue.push(['add', 'story', id, x, when]); if (await store.add('story', id, x, when)) told.push(x); }; // the same thing is told only once
  const goalPub = g => g && {id:g.id, title:g.title, type:g.type, target:g.target, n:Math.min(g.n, g.target), xp:g.xp, reward:g.reward, doneAt:g.doneAt || 0};
  const addGoal = async n => { const g = await store.get('world', 'goal'); if (!g || g.doneAt || !(n > 0)) return g; g.n += n; if (g.n >= g.target) { g.doneAt = now; if (S.newsHook && notify) await notify(S.newsHook, `**Community goal reached!** ${g.title}`); } await store.put('world', 'goal', g, now); if (g.doneAt === now) await tell('goal:' + g.id, 'goal', '', g.title); return g; };
  const teams = async () => (await store.get('world', 'teams'))?.list || [];
  const badgeOf = async p => { const st = {...p, missions:p.q?.total || 0, bosses:(await store.list('kill', 200)).filter(k => k.by === p.n).length}; return id => { const b = BADGES.find(x => x[0] === id); return !!b && (st[b[4]] || 0) >= b[5]; }; };
  const runWar = async () => { // points of all teams, together with the leaderboard every 20 minutes
    const old = await store.get('world', 'war'), w = weekNo(now), o = old?.list?.[0]; if (o && old.w < w && await store.add('warwin', String(old.w), {w:old.w, at:now, id:o.id, name:o.name, tag:o.tag, color:o.color, pts:o.pts, top:o.top}, now)) await tell(`war:${old.w}`, 'war', o.name, o.id);
    const T = await teams(), ids = [...new Set(T.flatMap(t => t.members.map(m => m.n.toLowerCase())))].slice(0, 360), l = []; for (let i = 0; i < ids.length; i += 90) l.push(...await store.many('player', ids.slice(i, i + 90)));
    await store.put('world', 'war', {w, at:now, list:war(T, l, now)}, now);
  };
  const bossList = async () => (await store.get('world', 'bosses')) || [];
  const extra = await realm({at, body, store, now, S, need, text, limit, me, gamer, log, tell, notify, md, teams}); if (extra) return extra;
  const goods = await market({at, store, me}); if (goods) return goods;
  if (at === 'POST server/push') {
    const l = await store.get('world', 'link'), key = /^Bearer (be_[0-9a-f]{48})$/.exec(auth)?.[1];
    if (!(l && key && await sha(key) === l.hash)) { await limit('push', 60, 10); throw new Err(401, 'Wrong key.'); }
    const int = (v, max) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, max) : 0; }, more = p => Object.fromEntries(['fish','bred','walk','trades','enchants'].filter(f => typeof p[f] === 'number').map(f => [f, int(p[f], 1e9)])), NAME = {test:v => typeof v === 'string' && /^\.?[A-Za-z0-9_]{2,20}$/.test(v)}, arr = v => Array.isArray(v) ? v : [];
    const id = text(body.id, 40), last = await store.get('world', 'live'), bosses = await bossList(), ver = int(body.v, 99); let g;
    need(id, 'No id.');
    if (last?.id !== id) { // the same message can arrive twice when an answer got lost
      queue = []; // everything is written in one go at the end: the free plan allows 50 database calls for one message
      const c = body.counts || {}; g = await store.get('world', 'goal'); if (g && g.type !== 'hand') g = await addGoal(int(c[g.type], 1e6));
      const list = arr(body.players).slice(0, 60).filter(p => NAME.test(p?.n)), known = Object.fromEntries((await store.many('player', [...new Set(list.map(p => p.n.toLowerCase()))])).map(p => [p.n.toLowerCase(), p])), save = (pid, v, at) => { known[pid] = v; queue.push(['put', 'player', pid, v, at]); };
      for (const p of list) {
        const pid = p.n.toLowerCase(), was = known[pid] || {}, cash = typeof p.money === 'number' ? {money:int(p.money, 1e15)} : 'money' in was ? {money:was.money} : {};
        if (p.off) { const seen = int(p.seen, now) || 1, next = was.at > seen ? {...was, ...cash} : {rank:'', level:0, skin:'', slim:false, ...was, n:p.n, play:int(p.play, 1e8), kills:int(p.kills, 1e8), deaths:int(p.deaths, 1e8), mobs:int(p.mobs, 1e9), first:int(p.first, now), ...cash, ...more(p), at:seen}; if (JSON.stringify(next) !== JSON.stringify(was)) save(pid, next, next.at); continue; } // unchanged = nothing written, the free plan counts every write
        const fresh = {n:p.n, rank:text(p.rank, 24).replace(/[^\p{L}\p{N} _+-]/gu, ''), play:int(p.play, 1e8), kills:int(p.kills, 1e8), deaths:int(p.deaths, 1e8), mobs:int(p.mobs, 1e9), level:int(p.level, 1e6), ...cash, first:int(p.first, now), ...(/^[0-9a-f]{40,64}$/.test(p.skin) ? {skin:p.skin, slim:!!p.slim} : {skin:was.skin || '', slim:!!was.slim}), ...more(p), at:now}, {q, done} = step(was, fresh, now, ver); save(pid, {...fresh, q, ...track(was, {...fresh, q}, now)}, now);
        if (!was.n) { if (fresh.first && now - fresh.first < 864e5) await tell(`new:${pid}`, 'new', p.n); } else {
          for (const [f, v] of reached(was, fresh)) await tell(`${f}:${pid}:${v}`, f, p.n, v);
          if (was.rank && fresh.rank && was.rank !== fresh.rank && fresh.rank.toLowerCase() !== 'default') await tell(`rank:${pid}:${fresh.rank.toLowerCase()}`, 'rank', p.n, fresh.rank);
          for (const m of done) if (m.kind === 'weekly') await tell(`${m.key}:${pid}`, 'weekly', p.n, m.title); if (done.some(m => m.kind === 'daily')) await tell(`day${q.d}:${pid}`, 'daily', p.n);
        }
        for (const m of done) { // finished missions: history, and money that the plugin pays out
          const money = payFor(S, m.kind); if (!(await store.add('quest:' + pid, m.key, {title:m.title, kind:m.kind, money, paid:false, at:now}, now))) continue;
          if (money) await store.put('pay', `${pid}:${m.key}`, {id:`${pid}:${m.key}`, n:p.n, title:m.title, money}, now);
        }
      }
      for (const k of arr(body.paid).slice(0, 8)) { const x = text(k, 80), y = await store.get('pay', x); if (y) { await store.del('pay', x); const c = x.indexOf(':'), h = await store.get('quest:' + x.slice(0, c), x.slice(c + 1)); if (h) await store.put('quest:' + x.slice(0, c), x.slice(c + 1), {...h, paid:true}, h.at); } }
      for (const x of arr(body.codes).slice(0, 20)) if (NAME.test(x?.n) && /^[A-Z0-9]{6}$/.test(x.code)) queue.push(['put', 'pcode', x.n.toLowerCase(), {n:x.n, hash:await sha(x.n.toLowerCase() + ':' + x.code), exp:now + 6e5}, now]);
      if (Array.isArray(body.allowed)) { const l = body.allowed.slice(0, 100).map(x => text(x, 200)), w = await store.get('world', 'allow'); if (JSON.stringify(w?.list) !== JSON.stringify(l)) queue.push(['put', 'world', 'allow', {list:l}, now]); }
      for (const x of arr(body.given).slice(0, 6)) { const gid = text(x?.id, 20), y = await store.get('give', gid), o = y && await store.get('order', gid); if (!o) continue; if (x.no) { if (y.no !== text(x.no, 120)) await store.put('give', gid, {...y, no:text(x.no, 120)}, now); continue; } await store.del('give', gid); if (o.status === 'approved') { o.status = 'delivered'; o.auto = 'done'; o.upd = now; await store.put('order', gid, o, o.at); await store.put('log', `${now}-${rand(4)}`, {who:'Server', what:`Delivered order ${gid} to ${y.n}`, at:now}, now); } }
      if (Array.isArray(body.teams)) {
        const plain = (v, n) => text(v, 60).replace(/[^\p{L}\p{N} _.!&+'-]/gu, '').trim().slice(0, n), old = await store.get('world', 'teams'), list = body.teams.slice(0, 60).filter(t => t && /^[0-9a-f]{12}$/.test(t.id) && plain(t.name, 24)).map(t => ({id:t.id, name:plain(t.name, 24), tag:plain(t.tag, 12), color:/^#[0-9a-f]{6}$/.test(t.color) ? t.color : '', score:int(t.score, 1e9), level:int(t.level, 1e4), money:int(t.money, 1e15), members:arr(t.members).filter(m => NAME.test(m?.n)).slice(0, 40).map(m => ({n:m.n, r:['OWNER','ADMIN'].includes(m.r) ? m.r : ''}))}));
        const ready = body.teamsReady !== false; if (JSON.stringify(old?.list) !== JSON.stringify(list) || (old?.ready ?? true) !== ready) await store.put('world', 'teams', {list, at:now, ready}, now); if (old && ready && old.ready !== false) for (const t of list) if (!old.list.some(o => o.id === t.id)) await tell(`team:${t.id}`, 'team', t.name, t.id);
      }
      for (const k of arr(body.kills).slice(0, 20)) if (NAME.test(k?.by) && bosses.some(b => b.name === k.boss)) { const t = int(k.at, now) || now; queue.push(['put', 'kill', `${t}${rand(3)}`, {boss:k.boss, by:k.by, at:t}, t]); await tell(`boss:${t}:${k.by.toLowerCase()}`, 'boss', k.by, k.boss, t); }
      const deal = takeMarket({body, now, text, int, arr, NAME}); if (deal.market) queue.push(['put', 'world', 'market', deal.market, now]);
      if (deal.log.length) { // every step of every trade is kept for the staff
        const had = await store.have('mlog', deal.log.map(t => t.id)), fresh = deal.log.filter(t => !had.includes(t.id)), pr = (await store.get('world', 'prices')) || {}, sales = fresh.filter(t => t.t === 'sale');
        for (const t of sales) { const m = t.x.match(/^(\d+) x ([A-Za-z0-9 ]+?)(?= "|,|$)/); if (!m) continue; const k = m[2].trim().toUpperCase().replace(/ /g, '_'), one = t.n / (+m[1] || 1), [avg, c] = pr[k] || [0, 0]; if (c >= 3) t.usual = Math.round(avg * m[1]); if (c < 3 || one < avg * 5 && one > avg / 5) pr[k] = [(avg * Math.min(c, 20) + one) / (Math.min(c, 20) + 1), c + 1]; } // wild prices do not move the usual price
        for (const t of fresh) queue.push(['add', 'mlog', t.id, t, t.at]); if (sales.length) queue.push(['put', 'world', 'prices', pr, now]);
        const odd = suspicious(fresh).filter(t => t.why.length); if (odd.length && S.orderHook && notify) await notify(S.orderHook, odd.slice(0, 6).map(t => `\u26a0\ufe0f **Check this trade**: ${md(t.a)}${t.b ? ' and ' + md(t.b) : ''}, ${md(t.x)}, $${num(t.n)}. ${t.why.join('. ')}`).join('\n'));
      }
      queue.push(['put', 'world', 'live', {id, v:ver, at:now, time:int(body.time, 1e6) % 24000, storm:!!body.storm, thunder:!!body.thunder, names:arr(body.names).filter(n => NAME.test(n)).slice(0, 100)}, now]); if (S.liveHook) { const l = queue.filter(x => x[0] === 'add' && x[1] === 'story').slice(0, 80), had = await store.have('story', l.map(x => x[2])); told.push(...l.filter(x => !had.includes(x[2])).map(x => x[3])); } await store.batch(queue); queue = null;
      if (now - ((await store.get('boards', 'auto'))?.at || 0) > 12e5) { /* every 20 minutes: this reads all players, and the free plan counts every read */ const top = async (f, by = 1) => (await store.top(f, 10)).map(p => ({n:p.n, v:Math.floor((p[f] || 0) / by)})).filter(x => x.v > 0); const old = await store.get('boards', 'auto'), k = monthOf(now), race = async m => { const l = await store.month(m); return Object.fromEntries(RACE.map(([f]) => [f, l.map(p => ({n:p.n, v:f === 'play' ? Math.floor(p.play / 60) : p[f] || 0})).filter(x => x.v > 0).sort((x, y) => y.v - x.v).slice(0, 10)])); }, b = {money:await top('money'), kills:await top('kills'), playtime:await top('play', 60), month:{k, ...await race(k)}, at:now, lead:1};
        if (old?.month && old.month.k < k) { const r = await race(old.month.k), c = {k:old.month.k, ...Object.fromEntries(RACE.map(([f]) => [f, (r[f] || []).slice(0, 3)]))}; if (RACE.some(([f]) => c[f].length) && await store.add('champ', c.k, c, now)) for (const [f] of RACE) if (c[f][0]) await tell(`champ:${c.k}:${f}`, 'champ', c[f][0].n, f); } await store.put('boards', 'auto', b, now); await runWar(); for (const f of ['money','kills','playtime']) if (b[f][0] && (!old?.lead || old[f]?.[0]?.n !== b[f][0].n)) await tell(`top:${f}:${b[f][0].n.toLowerCase()}:${dayNo(now)}`, 'top', b[f][0].n, f); }
      if (S.liveHook && notify) { const lines = told.map(liveLine).filter(Boolean).slice(0, 10); if (lines.length) await notify(S.liveHook, lines.join('\n')); }
    } else g = await store.get('world', 'goal');
    return {body:{give:ver >= 5 ? await store.list('give', 30) : [], pay:ver >= 3 ? await store.list('pay', 30) : [], bosses:bosses.map(b => b.name), reached:g?.doneAt && now - g.doneAt < 864e5 ? {id:g.id, title:g.title, xp:g.xp} : null}};
  }
  if (at === 'GET live') {
    const [w, bosses, kills, g] = await Promise.all([store.get('world', 'live'), bossList(), store.list('kill', 200), store.get('world', 'goal')]), on = w && now - w.at < 180000, top = {};
    for (const k of kills) top[k.by] = (top[k.by] || 0) + 1;
    return {body:{now, world:on ? {time:w.time, at:w.at, storm:w.storm, thunder:w.thunder} : null, v:w?.v || 0, bosses, kills:kills.slice(0, 20), slayers:Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5), goal:goalPub(g)}};
  }
  if (at === 'GET players') return {body:(await store.list('player', 24)).map(p => p.n)};
  const who = at.match(/^GET player\/(\.?[A-Za-z0-9_]{2,20})$/);
  if (who) { const p = await store.get('player', who[1].toLowerCase()); need(p, 'No card for this name yet. Join the server once, then look again after a few minutes.', 404); const {skin, at:_seen, q, days:_d, m:_m, rw:_r, ...o} = p; /* when somebody was last online stays private */ return {body:{...o, skin:true, bosses:(await store.list('kill', 200)).filter(k => k.by === p.n).length, missions:q?.total || 0, days:gains(p, now), team:(({id, name, tag, color}) => ({id, name, tag, color}))((await teams()).find(t => t.members.some(m => m.n === p.n)) || {}), story:(await store.list('story', 150)).filter(s => s.n === p.n).slice(0, 6), top:await store.places(p), style:look(await store.get('style', p.n.toLowerCase()), p.rank, await badgeOf(p))}}; }
  if (at === 'GET champions') return {body:await store.list('champ', 24)};
  if (at === 'GET story') return {body:await store.listIds('story', 40)};
  if (at === 'GET war') { const x = await store.get('world', 'war'), on = x?.w === weekNo(now); return {body:{ends:weekEnd(now), list:on ? x.list : [], at:on ? x.at : 0, past:await store.list('warwin', 8)}}; }
  if (at === 'GET teams') return {body:(await teams()).map(({members, ...t}) => ({...t, size:members.length}))};
  const club = at.match(/^GET team\/([0-9a-f]{12})$/);
  if (club) { const t = (await teams()).find(x => x.id === club[1]); need(t, 'This team does not exist any more.', 404); const l = Object.fromEntries((await store.many('player', t.members.map(m => m.n.toLowerCase()))).map(p => [p.n, p])); return {body:{...t, members:t.members.map(m => { const p = l[m.n] || {}; return {...m, rank:p.rank || '', play:p.play || 0, mobs:p.mobs || 0, kills:p.kills || 0}; })}}; }
  const month = at.match(/^GET rewind\/(\.?[A-Za-z0-9_]{2,20})$/);
  if (month) { const p = await store.get('player', month[1].toLowerCase()); need(p, 'No rewind for this name yet. Join the server once, then look again after a few minutes.', 404); const k = (await store.list('kill', 200)).filter(x => x.by === p.n); return {body:{n:p.n, rank:p.rank, skin:true, slim:p.slim, months:months(p).map(m => ({...m, bosses:k.filter(x => monthOf(x.at) === m.k).length}))}}; }

  const miss = at.match(/^GET quests\/(\.?[A-Za-z0-9_]{2,20})$/);
  if (miss) {
    const pid = miss[1].toLowerCase(), p = await store.get('player', pid); need(p, 'No missions for this name yet. Join the server once, then look again after a few minutes.', 404);
    const w = await store.get('world', 'live'), kills = await store.list('kill', 200); return {body:{n:p.n, ...progress(p, now, w?.v || 0), stats:{play:p.play, mobs:p.mobs, kills:p.kills, money:p.money || 0, bosses:kills.filter(k => k.by === p.n).length}, history:await store.list('quest:' + pid, 30)}};
  }
  const seek = at.match(/^GET find\/([a-z0-9_]{2,16})$/); if (seek) { await limit('find', 150, 10); return {body:(await store.find('player', seek[1], 6)).map(p => p.n)}; }

  // ---------- poll and build contest ----------
  const poll = async () => { const p = await store.get('community', 'poll'); return p && {...p, open:p.open && p.ends > now}; };
  const contest = () => store.get('community', 'contest');
  if (at === 'GET community') {
    const p = await poll(), c = await contest(), out = {poll:null, contest:null};
    if (p) { const v = await store.tally('vote:' + p.id); out.poll = {...p, votes:p.options.map((_, i) => v[i] || 0), mine:dev ? (await store.get('vote:' + p.id, dev))?.entry ?? null : null}; }
    if (c) { const v = await store.tally('vote:' + c.id); out.contest = {...c, entries:(await store.list('entry:' + c.id, 80)).filter(e => e.ok).map(({id, ign, title, photo}) => ({id, ign, title, photo, votes:v[id] || 0})), mine:dev ? (await store.get('vote:' + c.id, dev))?.entry ?? null : null}; }
    return {body:out};
  }
  if (at === 'POST community/vote') {
    let entry; const p = await poll(), c = await contest();
    if (p && body.id === p.id) { entry = Number(body.entry); need(p.open, 'This poll has ended.'); need(Number.isInteger(entry) && entry >= 0 && entry < p.options.length, 'Choose an answer.'); }
    else { need(c && body.id === c.id, 'This vote is no longer open.'); need(c.ends > now, 'Voting has ended.'); const e = await store.get('entry:' + c.id, text(body.entry, 40)); need(e && e.ok, 'This build is no longer in the contest.'); entry = e.id; }
    const d = dev || rand(16); need(!(await store.get('vote:' + body.id, d)), 'You already voted here.');
    await limit('vote:' + body.id, 5, 43200); need(await store.add('vote:' + body.id, d, {entry}, now), 'You already voted here.'); return {dev:d, body:{ok:true}};
  }
  if (at === 'POST contest/entry') {
    const c = await contest(); need(c && c.closes > now, 'The contest does not take new builds right now.');
    const ign = gameName(body.ign, body.edition), title = text(body.title, 60), b = String(body.data || ''); need(title.length >= 3, 'Give your build a name.');
    need(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b) && b.length <= 700000, 'This picture could not be used. Try another one.');
    await limit('entry', 3, 1440); need((await store.list('entry:' + c.id, 80)).length < 80, 'The contest is full.');
    need(await store.add('entrant:' + c.id, ign.toLowerCase(), {}, now), 'This player already sent a build.');
    const id = `${now}${rand(8)}`; await store.put('photodata', id, b, now); await store.put('entry:' + c.id, id, {id, ign, title, photo:id, ok:false, at:now}, now);
    if (S.orderHook && notify) await notify(S.orderHook, `New build for the contest from ${ign}. Open the staff area to check it.`); return {body:{ok:true}};
  }
  let m;
  if ((m = at.match(/^GET orders\/(BE-[A-Z0-9]{10})$/))) { await limit('track', 60, 10); const o = await store.get('order', m[1]); need(o, 'No order with that number.', 404); return {body:pubOrder(o)}; }
  if (at === 'POST tickets') {
    await limit('ticket', 5, 60); need(body.topic !== 'Staff application' || S.apply !== 'closed', 'We are not taking applications right now.');
    const t = {id:code('T'), name:text(body.name, 20), contact:text(body.contact, 80), topic:text(body.topic, 40), msg:text(body.msg, 1500), status:'open', reply:'', at:now}; t.chat = [{staff:false, text:t.msg, at:now}]; if (t.topic === 'Staff application') t.stage = 'received';
    need(t.name.length >= 3 && t.contact.length >= 3 && t.msg.length >= 10, 'Fill in your name, a contact and at least one full sentence.');
    const acc = await own(t.id); if (acc) { t.name = acc.n; t.sure = true; }
    await store.put('ticket', t.id, t, now);
    if (S.orderHook && notify) await notify(S.orderHook, `New ticket ${t.id}: ${t.topic}. Open the staff area to answer it.`);
    return {body:{id:t.id, status:t.status}};
  }
  if ((m = at.match(/^GET tickets\/(T-[A-Z0-9]{10})$/))) { await limit('track', 60, 10); const t = await store.get('ticket', m[1]); need(t, 'No ticket with that number.', 404); return {body:pubTicket(t)}; }
  if (at === 'POST tickets/reply') { // the ticket number is the key to the talk
    await limit('treply', 15, 60); const t = await store.get('ticket', text(body.id, 12).toUpperCase()), msg = text(body.msg, 1500); need(t, 'No ticket with that number.', 404); need(t.status !== 'closed', 'This ticket is closed. Please send a new one.'); need(msg.length >= 2, 'Write a message first.');
    const c = talk(t); need(c.length < 60, 'This ticket is full. Please send a new one.'); t.chat = [...c, {staff:false, text:msg, at:now}]; t.status = 'open'; await store.put('ticket', t.id, t, t.at);
    if (S.orderHook && notify) await notify(S.orderHook, `New answer in ticket ${t.id}: ${t.topic}. Open the staff area to read it.`); return {body:pubTicket(t)};
  }

  // ---------- player sign-in: a code from the game, no password ----------
  if (at === 'POST player/login') {
    await limit('plogin', 12, 15); const n = text(body.name, 20).replace(/ /g, '_'), c = text(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, ''); need(/^\.?[A-Za-z0-9_]{2,20}$/.test(n), 'Write your player name with letters, numbers or underscores.'); need(c.length === 6, 'The code has 6 letters and numbers.');
    const tries = async pid => await store.hit(`pcode:${pid}:${Math.floor(now / 6e5)}`, now + 6e5) <= 8;
    for (const pid of [n.toLowerCase(), '.' + n.toLowerCase().replace(/^\./, '')]) { // Bedrock names start with a dot
      const x = await store.get('pcode', pid); if (!x || x.exp < now) continue; need(await tries(pid), 'Too many tries. Get a new code in 10 minutes.', 429); if (await sha(pid + ':' + c) !== x.hash) continue;
      await store.del('pcode', pid); const a = await store.get('account', pid) || {n:x.n, since:now, ver:0}; a.n = x.n; await store.put('account', pid, a, now); const t = rand(32); await store.put('psession', await sha(t), {pid, ver:a.ver || 0, exp:now + 30 * 864e5}, now); return {player:t, body:{n:a.n}};
    }
    throw new Err(403, 'This code is wrong or too old. Write /weblogin in the game to get a new one.');
  }
  if (at === 'POST player/logout') { const a = await gamer(); if (player) await store.del('psession', await sha(player)); if (a && body.all) await store.put('account', a.n.toLowerCase(), {...a, ver:(a.ver || 0) + 1}, now); return {player:'', body:{ok:true}}; }
  if (at === 'GET player-extra') { // daily gift and profile look of the signed-in player
    const a = await gamer(); need(a, 'Please sign in first.', 401); const pid = a.n.toLowerCase(), p = await store.get('player', pid), s = await store.get('style', pid), has = p ? await badgeOf(p) : () => false;
    return {body:{gift:{...gift(await store.get('gift', pid), now), on:S.gifts !== 'off', list:GIFTS, need:NEED, played:p ? gains(p, now, 1)[0][1] : 0, next:dayEnd(now)}, style:look(s, p?.rank, has), level:rankLevel(p?.rank), badges:BADGES.filter(b => has(b[0])).map(b => b[0])}};
  }
  if (at === 'POST player/gift') {
    const a = await gamer(); need(a, 'Please sign in first.', 401); await limit('gift', 20, 10); need(S.gifts !== 'off', 'The daily gift is closed right now.');
    const pid = a.n.toLowerCase(), p = await store.get('player', pid), was = await store.get('gift', pid), g = gift(was, now), d = dayNo(now); need(!g.got, 'You already opened the gift of today.');
    need(p && gains(p, now, 1)[0][1] >= NEED, `Play ${NEED} minutes on the server today, then open your gift. The website needs up to 5 minutes to count them.`);
    need(await store.add('gifted', `${pid}:${d}`, {}, now), 'You already opened the gift of today.'); // only the first of two fast taps counts
    const money = GIFTS[g.day - 1], run = g.run + 1, title = `Daily gift, day ${g.day}`, key = `gift${d}`;
    await store.batch([['put', 'gift', pid, {d, run, best:Math.max(g.best, run), total:g.total + 1}, now], ['put', 'quest:' + pid, key, {title, kind:'gift', money, paid:false, at:now}, now], ['put', 'pay', `${pid}:${key}`, {id:`${pid}:${key}`, n:p.n, title, money}, now]]);
    return {body:{money, day:g.day, run}};
  }
  if (at === 'POST player/style') {
    const a = await gamer(); need(a, 'Please sign in first.', 401); await limit('style', 40, 10); const pid = a.n.toLowerCase(), p = await store.get('player', pid); need(p, 'Join the server once, then try again after a few minutes.');
    const bg = text(body.bg, 12), frame = text(body.frame, 12), badge = text(body.badge, 20), f = FRAMES.find(x => x[0] === frame); need(BACKS.some(x => x[0] === bg) && f, 'Choose from the list.'); need(f[2] <= rankLevel(p.rank), 'This frame comes with a higher rank.'); need(!badge || (await badgeOf(p))(badge), 'You do not have this badge yet.');
    await store.put('style', pid, {bg, frame, badge}, now); return {body:{bg, frame, badge}};
  }
  if (at === 'GET player-me') {
    const a = await gamer(); if (!a) return {body:{n:''}}; const pid = a.n.toLowerCase(), ids = (await store.list('own:' + pid, 40)).map(x => x.id), p = await store.get('player', pid);
    return {body:{n:a.n, since:a.since, skin:true, slim:!!p?.slim, rank:p?.rank || '', orders:(await store.many('order', ids.filter(i => i.startsWith('BE-')))).sort((x, y) => y.at - x.at).map(pubOrder), tickets:(await store.many('ticket', ids.filter(i => i.startsWith('T-')))).sort((x, y) => y.at - x.at).map(pubTicket)}};
  }

  // ---------- staff sign-in ----------
  if (at === 'GET staff/state') return {body:{setup:(await store.list('staff', 1)).length === 0, mail:mailOn}};
  if (at === 'POST staff/setup') {
    await limit('login', 10, 15); need((await store.list('staff', 1)).length === 0, 'The owner account already exists.', 403);
    need(setupKey && await sha(String(body.key || '')) === await sha(setupKey), 'The setup key is wrong.', 403);
    const u = await makeStaff(body.name, body.pass, 'owner'); await log(u, 'Created the owner account'); return {token:await session(u.name.toLowerCase()), body:{name:u.name, role:u.role}};
  }
  if (at === 'POST staff/login') {
    await limit('login', 10, 15); const typed = text(body.name, 100).toLowerCase(), u = typed.includes('@') ? await byMail(typed) : await store.get('staff', typed);
    const h = await sha((u ? u.salt : 'x') + String(body.pass || '')); need(u && u.hash && h === u.hash, 'Wrong Gmail or password.', 401);
    return {token:await session(u.name.toLowerCase(), u.ver), body:{name:u.name, role:u.role}};
  }
  if (at === 'POST staff/code') { // never tells whether a Gmail is on the staff list
    await limit('code', 6, 15); need(mailOn, 'Email codes are not set up yet. Ask the owner.'); const e = gmail(body.email), u = await byMail(e);
    if (u) { const job = sendCode(u, e, false).catch(x => store.put('log', `${now}-${rand(4)}`, {who:u.name, what:`Email code failed: ${text(x.message, 160)}`, at:now}, now)); if (later) later(job); else await job; } return {body:{ok:true}};
  }
  if (at === 'POST staff/code/verify') {
    await limit('verify', 15, 15); const e = gmail(body.email), c = await useCode(e, body.code, false), t = rand(32); await store.put('newpass', await sha(t), {user:c.user, email:e, exp:now + 900000}, now); return {body:{ticket:t}};
  }
  if (at === 'POST staff/code/password') {
    await limit('verify', 15, 15); const id = await sha(String(body.ticket || '')), t = await store.get('newpass', id), u = t && t.exp > now && await store.get('staff', t.user); need(u && u.email === t.email, 'This took too long. Ask for a new code.');
    u.by = 'mail'; await setPass(u, body.pass); await store.del('newpass', id); await log(u, 'Made a password with an email code'); return {token:await session(u.name.toLowerCase(), u.ver), body:{ok:true}};
  }
  if (at === 'POST staff/email') { // add a Gmail to your own account
    const u = await me(1); await limit('login', 10, 15); need(mailOn, 'Email codes are not set up yet. The owner does this in Settings.'); need(await sha(u.salt + String(body.old || '')) === u.hash, 'Your password is wrong.', 403);
    const e = gmail(body.email), o = await byMail(e); need(!o || o.name === u.name, 'This Gmail is already used by another staff member.'); await sendCode(u, e, true); return {body:{ok:true}};
  }
  if (at === 'POST staff/email/confirm') {
    const u = await me(1); await limit('verify', 15, 15); need(await sha(u.salt + String(body.old || '')) === u.hash, 'Your password is wrong.', 403); need(/^[0-9a-f]{64}$/.test(body.pass || ''), 'Your password is wrong.');
    const e = gmail(body.email), c = await useCode(e, body.code, true); need(c.user === u.name.toLowerCase(), 'This code is for another account.'); await setMail(u, e); u.by = 'mail'; await setPass(u, body.pass); await log(u, 'Added a Gmail for sign-in'); return {token:await session(u.name.toLowerCase(), u.ver), body:{ok:true}};
  }
  if (at === 'POST staff/mailtest') { const u = await me(3); await limit('mailtest', 5, 15); need(mailOn, 'Save the sender Gmail and the Brevo key first.'); const to = u.email || S.mailFrom; await mail({key:S.mailKey, from:S.mailFrom, to, subject:'Blue Elorian test email', text:'It works. Staff can now get sign-in codes by email.'}); return {body:{to}}; }
  if (at === 'POST staff/logout') { if (token) await store.del('session', await sha(token)); return {token:'', body:{ok:true}}; }
  if (at === 'GET staff/me') { const u = await me(1); return {body:{name:u.name, role:u.role, email:u.email || '', login:u.by === 'mail' ? u.email : u.name, mail:mailOn}}; }

  if (at === 'POST staff/password') {
    const u = await me(1); await limit('login', 10, 15); need(await sha(u.salt + String(body.old || '')) === u.hash, 'Your current password is wrong.', 403);
    await setPass(u, body.pass); await log(u, 'Changed their password'); return {token:await session(u.name.toLowerCase(), u.ver), body:{ok:true}};
  }
  if (at === 'POST staff/team/password') {
    const u = await me(3), x = await store.get('staff', text(body.name, 20).toLowerCase()); need(x && x.role !== 'owner', 'Use My account to change the owner password.'); need(x.by !== 'mail', 'This person makes a new password with an email code.');
    await setPass(x, body.pass); await log(u, `Set a new password for ${x.name}`); return {body:{ok:true}};
  }

  // ---------- shop and pages ----------
  if (at === 'GET staff/shop') { await me(3); return {body:{...await shop(), allow:(await store.get('world', 'allow'))?.list || [], auto:((await store.get('world', 'live'))?.v || 0) >= 5}}; }
  if (at === 'POST staff/shop/item') {
    const u = await me(3), s = await shop(), old = s.items.find(i => i.id === body.id), p = Number(body.p), was = Number(body.was || 0), cmd = text(body.cmd, 200).replace(/^\//, '');
    const d = String(body.d || '').slice(0, 1200).split('\n').map(x => text(x, 120)).filter(Boolean).slice(0, 12), n = text(body.n, 40);
    need(n && d.length, 'Add a name and at least one line about what the buyer gets.');
    need(Number.isInteger(p) && p >= 1 && p <= 100000, 'The price must be a whole number from 1 to 100000.');
    need(!was || (Number.isInteger(was) && was > p && was <= 200000), 'The old price must be higher than the price, or empty.');
    need(CATS.some(c => c[0] === body.cat) && IMGS.includes(body.img), 'Choose a category and a picture.');
    need(!cmd || cmd.includes('{player}'), 'The command must contain {player}.'); need(old || s.items.length < 80, 'The shop is full.');
    const i = {id:old ? old.id : 'i' + rand(4), cat:body.cat, n, p, img:body.img, d}; if (was) i.was = was; if (cmd) i.cmd = cmd; if (body.off) i.off = true;
    await saveShop({...s, items:old ? s.items.map(x => x.id === i.id ? i : x) : [...s.items, i]}, s.items); await log(u, `Saved shop item ${n}, ${p} taka`); return {body:i};
  }
  if (at === 'POST staff/shop/delete') { const u = await me(3), s = await shop(), i = s.items.find(x => x.id === body.id); need(i, 'Item not found.', 404); await saveShop({...s, items:s.items.filter(x => x !== i)}, s.items); await log(u, `Deleted shop item ${i.n}`); return {body:{ok:true}}; }
  if (at === 'POST staff/shop/up') { const u = await me(3), s = await shop(), k = s.items.findIndex(x => x.id === body.id); need(k >= 0, 'Item not found.', 404); let j = k - 1; while (j >= 0 && s.items[j].cat !== s.items[k].cat) j--; if (j >= 0) { const l = [...s.items]; [l[j], l[k]] = [l[k], l[j]]; await saveShop({...s, items:l}, s.items); await log(u, `Moved ${l[j].n} up`); } return {body:{ok:true}}; }
  if (at === 'POST staff/shop/perks') {
    const u = await me(3), s = await shop(), c = s.items.filter(i => i.cat === 'ranks' && !i.off).length;
    const perks = text2(body.text).map(l => { const x = l.split('|').map(y => text(y, 40)); need(x.length === c + 1 && x.every(Boolean), `Write "${x[0]}" with ${c} values, one for each rank, with | between them.`); return [x[0], x.slice(1)]; });
    await saveShop({...s, perks}, s.items); await log(u, 'Changed the rank table'); return {body:{ok:true}};
  }
  if (at === 'GET staff/ai') { await me(3); return {body:{text:(await store.get('page', 'ai'))?.text || ''}}; }
  if (at === 'POST staff/page') {
    const u = await me(2), id = body.id; let v;
    if (id === 'ai') { need(u.role === 'owner', 'Only the owner can teach the AI.', 403); v = {text:String(body.text || '').replace(/\r/g, '').trim().slice(0, 3000)}; }
    else if (id === 'rules' || id === 'faq') {
      v = String(body.text || '').replace(/\r/g, '').slice(0, 12000).split(/\n\s*\n/).map(b => { const [t, ...x] = b.trim().split('\n'); return [text(t, 140), text(x.join(' '), 700)]; }).filter(x => x[0]).slice(0, 40);
      need(v.length && v.every(x => x[1]), 'Each part needs a title line and a text line below it, then an empty line.');
    } else {
      need(id === 'team' && u.role === 'owner' && Array.isArray(body.list) && body.list.length <= 40, 'Only the owner can change the staff page.', 403);
      v = body.list.map(m => ({role:text(m.role, 30), name:text(m.name, 30), about:text(m.about, 160)})); need(v.every(m => m.role && m.name), 'Every person needs a role and a name.');
    }
    await store.put('page', id, v, now); await log(u, `Changed the ${id} page`); return {body:v};
  }

  if (at === 'GET staff/community') { await me(2); const c = await contest(); return {body:c ? await store.list('entry:' + c.id, 80) : []}; }
  if (at === 'POST staff/poll') {
    const u = await me(2);
    if (body.stop) { const p = await store.get('community', 'poll'); need(p, 'There is no poll.'); await store.put('community', 'poll', {...p, open:false}, now); await log(u, 'Ended the poll'); return {body:{ok:true}}; }
    const q = text(body.q, 140), options = text2(body.options).map(x => text(x, 60)).slice(0, 6), days = Number(body.days); need(q && options.length >= 2 && new Set(options).size === options.length, 'Add a question and 2 to 6 different answers.'); need(Number.isInteger(days) && days >= 1 && days <= 60, 'Choose 1 to 60 days.');
    await store.put('community', 'poll', {id:'p' + now, q, options, open:true, ends:now + days * 864e5}, now); await log(u, `Started a poll: ${q}`); if (S.newsHook && notify) await notify(S.newsHook, `**New poll: ${q}**\n${options.map(x => '- ' + x).join('\n')}\nVote on the website, page Community.`); return {body:{ok:true}};
  }
  if (at === 'POST staff/contest') {
    const u = await me(2), old = await contest(), title = text(body.title, 80), about = text(body.text, 600), closes = Number(body.closes), ends = Number(body.ends);
    need(title && about && closes > now - 864e5 && ends > now && ends >= closes && ends < now + 200 * 864e5, 'Add a title, a text, and an end of voting that is after the last day to send builds.');
    const c = {id:body.keep && old ? old.id : 'c' + now, title, text:about, closes, ends}; await store.put('community', 'contest', c, now); await log(u, `Saved the contest: ${title}`); if (!(body.keep && old) && S.newsHook && notify) await notify(S.newsHook, `**New build contest: ${title}**\n${about}\nSend your build on the website, page Community.`); return {body:c};
  }
  if (at === 'POST staff/entry') {
    const u = await me(2), c = await contest(), e = c && await store.get('entry:' + c.id, text(body.id, 40)); need(e, 'Build not found.', 404);
    if (body.remove) { await store.del('entry:' + c.id, e.id); await store.del('photodata', e.photo); await store.del('entrant:' + c.id, e.ign.toLowerCase()); await log(u, `Removed a build from ${e.ign}`); }
    else { await store.put('entry:' + c.id, e.id, {...e, ok:true}, e.at); await log(u, `Approved a build from ${e.ign}`); }
    return {body:{ok:true}};
  }

  // ---------- staff: world ----------
  if (at === 'GET staff/world') { const u = await me(2), w = await store.get('world', 'live'), l = await store.get('world', 'link'); return {body:{bosses:await bossList(), goal:await store.get('world', 'goal'), kills:(await store.listIds('kill', 30)), linked:!!l, seen:w?.at || 0, owner:u.role === 'owner'}}; }
  if (at === 'POST staff/link') { const u = await me(3), key = 'be_' + rand(24); await store.put('world', 'link', {hash:await sha(key), at:now}, now); await log(u, 'Made a new server key'); return {body:{key}}; }
  if (at === 'POST staff/boss') {
    const u = await me(2), l = await bossList(), old = l.find(b => b.id === body.id);
    if (body.remove) { need(old, 'Boss not found.', 404); await store.put('world', 'bosses', l.filter(b => b !== old), now); await log(u, `Removed boss ${old.name}`); return {body:{ok:true}}; }
    const name = text(body.name, 40), start = Number(body.start), every = Number(body.every || 0); need(name.length >= 3 && /[\p{L}\p{N}]/u.test(name), 'Write the boss name.'); need(old || l.length < 20, 'You can add up to 20 bosses.');
    need(!l.some(b => b !== old && b.name.toLowerCase() === name.toLowerCase()), 'This boss is already in the list.');
    need(Number.isFinite(start) && Math.abs(start - now) < 400 * 864e5 && Number.isFinite(every) && every >= 0 && every <= 720, 'Add the next start time, and hours from 0 to 720.');
    const b = {id:old ? old.id : 'b' + rand(4), name, place:text(body.place, 80), start, every}; await store.put('world', 'bosses', old ? l.map(x => x === old ? b : x) : [...l, b], now); await log(u, `Saved boss ${name}`); return {body:b};
  }
  if (at === 'POST staff/kill') {
    const u = await me(2); if (body.remove) { await store.del('kill', text(body.remove, 40)); await log(u, 'Removed a boss kill'); return {body:{ok:true}}; }
    const b = (await bossList()).find(x => x.id === body.boss), by = text(body.by, 20); need(b && /^\.?[A-Za-z0-9_]{2,20}$/.test(by), 'Choose a boss and write the player name.');
    await store.put('kill', `${now}${rand(3)}`, {boss:b.name, by, at:now}, now); await log(u, `${by} beat ${b.name}`); return {body:{ok:true}};
  }
  if (at === 'POST staff/goal') {
    const u = await me(2);
    if ('add' in body) { const n = Number(body.add); need(Number.isInteger(n) && n > 0 && n <= 1e6, 'Write a whole number.'); const g = await store.get('world', 'goal'); need(g && !g.doneAt, 'There is no open goal.'); await addGoal(n); await log(u, `Added ${n} to the goal`); return {body:{ok:true}}; }
    if (body.remove) { await store.del('world', 'goal'); await log(u, 'Removed the goal'); return {body:{ok:true}}; }
    const title = text(body.title, 100), target = Number(body.target), xp = Number(body.xp || 0), type = body.type; need(title.length >= 3 && GOALS.some(g => g[0] === type), 'Add a title and choose what is counted.');
    need(Number.isInteger(target) && target >= 1 && target <= 1e6, 'The target must be a whole number from 1 to 1000000.'); need(Number.isInteger(xp) && xp >= 0 && xp <= 1440, 'Double XP can be 0 to 1440 minutes.');
    await store.put('world', 'goal', {id:'g' + now, title, type, target:type === 'minutes' ? target * 60 : target, n:0, xp, reward:text(body.reward, 100), at:now}, now); await log(u, `Started goal: ${title}`); return {body:{ok:true}};
  }

  // ---------- staff work ----------
  if (at === 'GET staff/tickets') { const u = await me(1); return {body:(await store.list('ticket', 100)).filter(t => LEVEL[u.role] > 1 || t.topic !== 'Staff application').map(t => ({...t, chat:talk(t)}))}; }
  if (at === 'POST staff/ticket') {
    const u = await me(1), t = await store.get('ticket', text(body.id, 20)); need(t && (LEVEL[u.role] > 1 || t.topic !== 'Staff application'), 'Ticket not found.', 404);
    const say = text(body.reply, 1500), stage = body.stage; need(say || body.close || stage, 'Write an answer first.');
    if (stage) { need(LEVEL[u.role] > 1 && t.topic === 'Staff application' && STAGES.includes(stage), 'Choose a step from the list.'); t.stage = stage; }
    t.chat = talk(t); if (say) { t.reply = say; t.chat.push({staff:true, by:u.name, text:say, at:now}); } t.upd = now; if (body.close || say) t.status = body.close ? 'closed' : 'answered'; t.by = u.name; await store.put('ticket', t.id, t, t.at); await log(u, `Answered ticket ${t.id}`); return {body:t};
  }
  if (at === 'GET staff/orders') { await me(2); const g = Object.fromEntries((await store.list('give', 60)).map(x => [x.id, x])); return {body:(await store.list('order', 200)).map(o => ({...o, commands:commands(o), wait:g[o.id] ? {no:g[o.id].no || ''} : null}))}; }
  if (at === 'POST staff/order/hand') { const u = await me(2), id = text(body.id, 20), o = await store.get('order', id); need(o && o.status === 'approved', 'This order was already changed. Reload the list.', 409); await store.del('give', id); delete o.auto; await store.put('order', id, o, o.at); await log(u, `Order ${id}: by hand`); return {body:{ok:true}}; }
  if (at === 'POST staff/order') {
    const u = await me(2), o = await store.get('order', text(body.id, 20)); need(o, 'Order not found.', 404);
    const next = {waiting:['approved','rejected'], approved:['delivered'], delivered:[], rejected:['waiting']}[o.status];
    need(next.includes(body.status), 'This order was already changed. Reload the list.', 409);
    o.status = body.status; o.by = u.name; o.upd = now; if (body.status === 'rejected') o.note = text(body.note, 200);
    if (o.status === 'approved') { // the server gives the items by itself, but only with commands that its owner allowed in the server console
      const w = await store.get('world', 'live'), list = (await store.get('world', 'allow'))?.list || [];
      if (w?.v >= 5 && o.tpl?.length && o.tpl.every(x => x.c && list.includes(x.c))) { o.auto = 'wait'; await store.put('give', o.id, {id:o.id, n:o.gift || o.ign, what:o.lines.map(l => `${l.q} x ${l.n}`).join(', '), cmds:o.tpl.flatMap(x => Array(Math.min(20, x.q)).fill(x.c)).slice(0, 60)}, now); }
    } else if (o.auto) { await store.del('give', o.id); if (o.status === 'delivered') delete o.auto; }
    await store.put('order', o.id, o, o.at); await log(u, `Order ${o.id}: ${o.status}`); return {body:{...o, commands:commands(o)}};
  }
  if (at === 'POST staff/news') { const u = await me(2), n = {id:`${now}`, title:text(body.title, 80), text:text(body.text, 600), at:now}; need(n.title && n.text, 'Add a title and a text.'); await store.put('news', n.id, n, now); await log(u, `Posted news: ${n.title}`); if (S.newsHook && notify) await notify(S.newsHook, `**${n.title}**\n${n.text}`); return {body:n}; }
  if (at === 'POST staff/news/delete') { const u = await me(2); await store.del('news', text(body.id, 20)); await log(u, 'Deleted a news post'); return {body:{ok:true}}; }
  if (at === 'POST staff/event') {
    const u = await me(2), e = {id:`${now}`, title:text(body.title, 80), text:text(body.text, 600), start:Number(body.start), at:now};
    need(e.title && e.text && Number.isFinite(e.start) && e.start > now - 864e5 && e.start < now + 400 * 864e5, 'Add a title, a text and a start time in the coming year.');
    await store.put('event', e.id, e, now); await log(u, `Added event: ${e.title}`); if (S.newsHook && notify) await notify(S.newsHook, `**New event: ${e.title}**\n${e.text}\nStarts <t:${Math.floor(e.start / 1000)}:F>`); return {body:e};
  }
  if (at === 'POST staff/event/delete') { const u = await me(2); await store.del('event', text(body.id, 20)); await log(u, 'Deleted an event'); return {body:{ok:true}}; }
  if (at === 'POST staff/photo') {
    const u = await me(2), b = String(body.data || ''); need(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b) && b.length <= 700000, 'This picture could not be used. Try another one.');
    need((await store.list('photo', 60)).length < 60, 'The gallery is full. Delete a picture first.');
    const p = {id:`${now}${rand(3)}`, title:text(body.title, 80) || 'Server screenshot', at:now}; await store.put('photodata', p.id, b, now); await store.put('photo', p.id, p, now); await log(u, `Added picture: ${p.title}`); return {body:p};
  }
  if (at === 'POST staff/photo/delete') { const u = await me(2), id = text(body.id, 30); await store.del('photo', id); await store.del('photodata', id); await log(u, 'Deleted a picture'); return {body:{ok:true}}; }
  if (at === 'POST staff/boards') {
    const u = await me(2), out = {at:now};
    for (const [k, label] of BOARDS) out[k] = text2(body[k]).map(l => { const m = l.match(/^(\.?[A-Za-z0-9_]{2,20})[\s:=]+([\d,.]+)$/), n = m && Number(m[2].replace(/,/g, '')); need(m && Number.isFinite(n), `${label}: write each line as a player name, a space and a number.`); return {n:m[1], v:n}; }).sort((a, b) => b.v - a.v).slice(0, 10);
    await store.put('boards', 'main', out, now); await log(u, 'Updated the leaderboard'); return {body:out};
  }
  if (at === 'GET staff/settings') { await me(3); return {body:{...Object.fromEntries(PRIVATE.filter(k => k !== 'mailKey').map(k => [k, S[k] || ''])), mailKey:'', keySaved:!!S.mailKey}}; } // the key itself is never sent back
  if (at === 'GET staff/coupons') { await me(3); return {body:await store.list('coupon', 100)}; }
  if (at === 'POST staff/coupon') {
    const u = await me(3), id = text(body.id, 20).toUpperCase(), pct = Number(body.pct); need(/^[A-Z0-9]{3,20}$/.test(id) && Number.isInteger(pct) && pct >= 1 && pct <= 90, 'Use a code of 3 to 20 letters or numbers, and a discount from 1 to 90.');
    const c = {id, pct, creator:text(body.creator, 30), active:body.active !== false, at:now}; await store.put('coupon', id, c, now); await log(u, `Saved code ${id}`); return {body:c};
  }
  if (at === 'GET staff/team') { await me(3); return {body:(await store.list('staff', 50)).map(u => ({name:u.name, role:u.role, email:u.email || '', ready:!!u.hash, by:u.by || ''}))}; }
  if (at === 'POST staff/team') { const u = await me(3); need(body.role === 'admin' || body.role === 'officer', 'Choose Admin or Officer.'); let e = ''; if (body.email) { need(mailOn, 'Set up email codes in Settings first.'); e = gmail(body.email); need(!(await byMail(e)), 'This Gmail is already used by another staff member.'); }
    const n = await makeStaff(body.name, e ? null : body.pass, body.role); if (e) { await setMail(n, e); await store.put('staff', n.name.toLowerCase(), n, n.made); } await log(u, `Added ${n.role} ${n.name}`); return {body:{name:n.name, role:n.role}}; }
  if (at === 'POST staff/team/email') {
    const u = await me(3), x = await store.get('staff', text(body.name, 20).toLowerCase()); need(x && x.role !== 'owner', 'Use My account to add your own Gmail.'); const e = gmail(body.email); if (e === x.email) return {body:{ok:true}};
    await setMail(x, e); if (x.by === 'mail') { x.by = ''; x.hash = ''; x.ver = (x.ver || 0) + 1; } await store.put('staff', x.name.toLowerCase(), x, x.made || now); await log(u, `Set the Gmail of ${x.name}`); return {body:{ok:true}};
  }
  if (at === 'POST staff/team/delete') { const u = await me(3), id = text(body.name, 20).toLowerCase(), x = await store.get('staff', id); need(x && x.role !== 'owner', 'The owner cannot be removed.'); await store.del('staff', id); if (x.email) await store.del('mail', x.email); await log(u, `Removed ${x.name}`); return {body:{ok:true}}; }
  if (at === 'POST staff/story/delete') { const u = await me(2); await store.del('story', text(body.id, 80)); await log(u, 'Removed a line from the server story'); return {body:{ok:true}}; }
  if (at === 'POST staff/settings') {
    const u = await me(3), n = {...S};
    for (const k of [...SETTINGS, ...PRIVATE]) if (k in body) {
      const v = text(body[k], k === 'about' ? 1500 : 200);
      if (k === 'map' && v) { let url; try { url = new URL(v); } catch {} need(url && /^https?:$/.test(url.protocol), 'The map link must start with https:// or http://'); }
      if (k === 'mailKey') { if (!v) continue; if (v.toLowerCase() === 'off') { n[k] = ''; continue; } need(/^xkeysib-[A-Za-z0-9-]{20,180}$/.test(v), 'The Brevo key starts with xkeysib- and is copied from API keys, not SMTP.'); }
      if (k === 'mailFrom' && v) need(/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v), 'The sender must be an email address.');
      if (k.endsWith('Hook') && v) need(/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(v), 'Paste the full Discord webhook link.');
      if (k === 'discordId' && v) need(/^\d{17,20}$/.test(v), 'The Discord server ID has 17 to 20 digits.');
      if (LINKS.includes(k) && v) { let url; try { url = new URL(v); } catch {} need(url && url.protocol === 'https:', `The ${k} link must start with https://`); }
      if ((k === 'javaIp' || k === 'bedrockIp') && v) need(/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(v), 'The server address can only have letters, numbers, dots and a port.');
      if (['bkash','nagad','rocket'].includes(k) && v) need(/^01\d{9,10}$/.test(v), 'Payment numbers start with 01 and have 11 digits (Rocket can have 12).');
      if (k === 'season' && v) need(SEASONS.includes(v), 'Choose a season from the list.');
      if ((k === 'dailyPay' || k === 'weeklyPay') && v) need(/^\d{1,6}$/.test(v) && Number(v) <= 300000, 'A mission reward must be from 0 to 300000.');
      if (k.startsWith('off_') && v) need(/^\d{1,2}$/.test(v) && Number(v) <= 90, 'A season offer must be from 0 to 90.');
      if (k === 'apply' && v) need(v === 'open' || v === 'closed', 'Choose open or closed.');
      if (k === 'aiChat' && v) need(v === 'on' || v === 'off', 'Choose on or off.');
      if (k === 'gifts' && v) need(v === 'on' || v === 'off', 'Choose on or off.');
      if (k === 'rankSale' && v) need(v === 'open' || v === 'soon', 'Choose open or coming soon.');
      if (k === 'salePct' && v) need(/^\d{1,2}$/.test(v) && Number(v) <= 90, 'The sale discount must be from 0 to 90.');
      n[k] = v;
    }
    await store.put('settings', 'main', n, now); await log(u, 'Changed settings'); return {body:Object.fromEntries(SETTINGS.map(k => [k, n[k] || '']))};
  }
  if (at === 'GET staff/log') { await me(3); return {body:await store.list('log', 100)}; }
  throw new Err(404, 'Not found.');
}
const pubOrder = o => ({id:o.id, ign:o.ign, gift:o.gift, lines:o.lines, total:o.total, off:o.off, method:o.method, status:o.status, note:o.note || '', at:o.at, upd:o.upd || 0, auto:o.auto || ''});
const STAGES = ['received','review','interview','accepted','rejected'];
const talk = t => t.chat || [{staff:false, text:t.msg, at:t.at}, ...(t.reply ? [{staff:true, text:t.reply, at:t.at}] : [])];
const pubTicket = t => ({id:t.id, topic:t.topic, status:t.status, reply:t.reply, stage:t.stage || (t.topic === 'Staff application' ? 'received' : ''), at:t.at, upd:t.upd || 0, chat:talk(t).map(({staff, text, at}) => ({staff, text, at}))}); // which staff member answered stays private
const commands = o => o.cmds || o.lines.flatMap(l => { const i = ITEMS.find(x => x.id === l.id); return i && i.cmd ? [i.cmd.replaceAll('{player}', o.gift || o.ign)] : []; });
