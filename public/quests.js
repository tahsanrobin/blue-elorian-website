// Missions and badges. The server and the page use the same lists.
const DAY = 864e5, BD = 6 * 36e5; // a new day starts at midnight in Bangladesh
export const dayNo = t => Math.floor((t + BD) / DAY), weekNo = t => Math.floor((dayNo(t) + 3) / 7); // a new week starts on Monday
export const dayEnd = t => (dayNo(t) + 1) * DAY - BD, weekEnd = t => ((weekNo(t) + 1) * 7 - 3) * DAY - BD;
export const FIELDS = ['play','mobs','kills','fish','bred','walk','trades','enchants'];
// id, title, counted number, target. The last four numbers need plugin 1.3.
const DAILY = [
  [['d-play30','Play for 30 minutes','play',30],['d-play60','Play for 1 hour','play',60],['d-play90','Play for 90 minutes','play',90]],
  [['d-mobs25','Defeat 25 mobs','mobs',25],['d-mobs50','Defeat 50 mobs','mobs',50],['d-mobs80','Defeat 80 mobs','mobs',80]],
  [['d-kill1','Win a fight against a player','kills',1],['d-fish5','Catch 5 fish','fish',5],['d-bred4','Breed 4 animals','bred',4],['d-walk2','Walk 2,000 blocks','walk',2000],['d-trade5','Trade 5 times with villagers','trades',5],['d-ench1','Enchant an item','enchants',1]]
];
const WEEKLY = [
  [['w-play5','Play for 5 hours','play',300],['w-play8','Play for 8 hours','play',480]],
  [['w-mobs300','Defeat 300 mobs','mobs',300],['w-mobs500','Defeat 500 mobs','mobs',500]],
  [['w-kill5','Win 5 fights against players','kills',5],['w-fish30','Catch 30 fish','fish',30],['w-walk20','Walk 20,000 blocks','walk',20000],['w-trade40','Trade 40 times with villagers','trades',40]]
];
const pick = (groups, n, v) => groups.map((g, i) => { const l = g.filter(q => v >= 3 || ['play','mobs','kills'].includes(q[2])); return l[(n * 7 + i * 3) % l.length]; }).map(([id, title, field, need]) => ({id, title, field, need}));
export const daily = (t, v) => pick(DAILY, dayNo(t), v), weekly = (t, v) => pick(WEEKLY, weekNo(t), v);
export const BADGES = [
  ['b-new','phone','First steps','Play for 1 hour','play',60],['b-home','chest','At home','Play for 24 hours','play',1440],['b-old','elorian','Old friend','Play for 100 hours','play',6000],
  ['b-hunt','sword','Hunter','Defeat 100 mobs','mobs',100],['b-slay','armor','Slayer','Defeat 1,000 mobs','mobs',1000],['b-doom','bundleelorian','Night terror','Defeat 10,000 mobs','mobs',10000],
  ['b-duel','pick','Duelist','Win 10 fights against players','kills',10],['b-champ','lunar','Champion','Win 100 fights against players','kills',100],
  ['b-rich','coin1','Saver','Own $100,000','money',100000],['b-mill','coin3','Millionaire','Own $1,000,000','money',1000000],
  ['b-boss','cage','Boss breaker','Beat a boss','bosses',1],['b-boss10','bundlemoon','Boss legend','Beat 10 bosses','bosses',10],
  ['b-miss','key','On a mission','Finish 10 missions','missions',10],['b-miss100','key10','Mission master','Finish 100 missions','missions',100]
];
/** Moves the mission counters of one player forward. was: the stored player, p: the new numbers. Returns the missions that were just finished. */
export function step(was, p, now, v) {
  const old = was.q || {}, base = was.n ? was : p, start = () => Object.fromEntries(FIELDS.filter(f => (base[f] ?? p[f]) !== undefined).map(f => [f, base[f] ?? p[f]]));
  const q = {d:dayNo(now), w:weekNo(now), total:old.total || 0}; const sameD = old.d === q.d, sameW = old.w === q.w;
  q.db = sameD ? old.db : start(); q.dd = sameD ? old.dd : []; q.wb = sameW ? old.wb : start(); q.wd = sameW ? old.wd : [];
  for (const f of FIELDS) if (p[f] !== undefined) { q.db[f] ??= p[f]; q.wb[f] ??= p[f]; }
  const done = []; const check = (list, b, d, kind, n) => { for (const m of list) if (!d.includes(m.id) && p[m.field] - b[m.field] >= m.need) { d.push(m.id); q.total++; done.push({...m, kind, key:`${kind}${n}-${m.id}`}); } };
  check(daily(now, v), q.db, q.dd, 'daily', q.d); check(weekly(now, v), q.wb, q.wd, 'weekly', q.w); return {q, done};
}
/** What the page shows for one player. */
export function progress(p, now, v) {
  const q = p.q || {}, view = (list, b, d) => list.map(m => ({...m, have:d?.includes(m.id) ? m.need : Math.max(0, Math.min(m.need, (p[m.field] ?? 0) - (b?.[m.field] ?? p[m.field] ?? 0))), done:!!d?.includes(m.id)}));
  return {daily:view(daily(now, v), q.d === dayNo(now) ? q.db : null, q.d === dayNo(now) ? q.dd : null), weekly:view(weekly(now, v), q.w === weekNo(now) ? q.wb : null, q.w === weekNo(now) ? q.wd : null), total:q.total || 0};
}
