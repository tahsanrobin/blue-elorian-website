// The market and the wanted board. The website only shows them. Every trade happens inside the game server, so nobody can steal through the website.
const TYPES = ['offer','sale','taken back','time over','removed by staff','bounty','bounty won','not paid','bounty taken back','bounty time over','on hold','free again'];
export function takeMarket({body, now, text, int, arr, NAME}) { // cleans what the plugin sent
  const m = body.market, name = v => NAME.test(v) ? v : '?', out = {};
  if (m && typeof m === 'object') out.market = {on:!!m.on, at:now,
    offers:arr(m.offers).slice(0, 200).filter(o => int(o?.id, 1e9) && int(o.p, 1e7)).map(o => ({id:int(o.id, 1e9), s:name(o.s), x:text(o.x, 110), type:text(o.type, 60).replace(/[^A-Z0-9_]/g, ''), n:int(o.n, 999) || 1, p:int(o.p, 1e7), ends:int(o.ends, 1e14), e:arr(o.e).slice(0, 12).map(x => text(x, 40))})),
    wanted:arr(m.wanted).slice(0, 100).filter(w => NAME.test(w?.t) && int(w.sum, 1e9)).map(w => ({t:w.t, sum:int(w.sum, 1e9), c:int(w.c, 100) || 1, why:text(w.why, 30), ends:int(w.ends, 1e14)}))};
  out.log = arr(body.trades).slice(0, 25).filter(t => /^[0-9a-f-]{8,20}$/.test(t?.id) && TYPES.includes(t.t)).map(t => ({id:t.id, t:t.t, a:name(t.a), b:t.b ? name(t.b) : '', x:text(t.x, 110), n:int(t.n, 1e9), f:text(t.f, 60), at:int(t.at, now) || now})); return out;
}
/** What the staff should look at. Works on the list with the newest first. */
export function suspicious(l) {
  const pairs = {}; for (const t of l) if (t.t === 'sale' || t.t === 'bounty won') { const k = [t.a, t.b].sort().join('|'); pairs[k] = (pairs[k] || 0) + 1; }
  return l.map(t => { const why = []; if (t.f) why.push(t.t === 'not paid' ? `Bounty not paid: ${t.f}` : `Buyer and seller: ${t.f}`); if (t.t === 'sale' && t.n >= 1e6) why.push('Very big sale'); if (t.t === 'sale' && t.usual && t.n > t.usual * 10) why.push('More than 10 times the usual price'); if ((t.t === 'sale' || t.t === 'bounty won') && pairs[[t.a, t.b].sort().join('|')] >= 5) why.push('These two do this very often'); return {...t, why}; });
}
export async function market({at, store, me}) {
  if (at === 'GET market') { const [m, pr, w] = await Promise.all([store.get('world', 'market'), store.get('world', 'prices'), store.get('world', 'live')]); return {body:{ready:(w?.v || 0) >= 6, on:!!m?.on, at:m?.at || 0, wanted:(m?.wanted || []).sort((a, b) => b.sum - a.sum), offers:(m?.offers || []).map(o => ({...o, ...(pr?.[o.type]?.[1] >= 3 ? {usual:Math.round(pr[o.type][0] * o.n)} : {})}))}}; }
  if (at === 'GET staff/trades') { await me(1); return {body:suspicious(await store.list('mlog', 300))}; }
}
