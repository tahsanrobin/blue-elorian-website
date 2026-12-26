// Daily gift, team war and profile looks. The server and the page use the same lists.
import {weekNo, dayNo} from './quests.js';
export const GIFTS = [1000, 1500, 2000, 2500, 3000, 4000, 7000], NEED = 10; // in-game money for day 1 to 7 in a row, minutes to play first
/** s: what is saved for the player. day: the gift that waits today, 1 to 7. */
export function gift(s, now) { const d = dayNo(now), last = s?.d || 0, got = last === d, run = last >= d - 1 ? s?.run || 0 : 0; return {got, run, day:got ? (run - 1) % 7 + 1 : run % 7 + 1, best:s?.best || 0, total:s?.total || 0}; }

/** Points of one player in this week. Every part has a top, so one player with a mob farm cannot win alone. */
export function warPoints(p, now) {
  const q = p.q; if (!q || q.w !== weekNo(now) || !q.wb) return 0; const g = f => Math.max(0, (p[f] || 0) - (q.wb[f] ?? p[f] ?? 0));
  return Math.min(300, Math.floor(g('play') / 10)) + Math.min(300, Math.floor(g('mobs') / 10)) + (q.wd?.length ? 100 : 0);
}
export const TOP_OF_TEAM = 5; // the best five members count, so small teams have a chance
export function war(teams, players, now) {
  const by = Object.fromEntries(players.map(p => [p.n.toLowerCase(), p]));
  return teams.map(t => { const m = t.members.map(x => ({n:x.n, p:by[x.n.toLowerCase()] ? warPoints(by[x.n.toLowerCase()], now) : 0})).filter(x => x.p > 0).sort((a, b) => b.p - a.p).slice(0, TOP_OF_TEAM); return {id:t.id, name:t.name, tag:t.tag || '', color:t.color || '', pts:m.reduce((a, x) => a + x.p, 0), top:m}; }).filter(t => t.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 20);
}

export const BACKS = [['', 'Rank colour'],['night', 'Night'],['sunset', 'Sunset'],['day', 'Day'],['aurora', 'Aurora'],['ember', 'Ember'],['royal', 'Royal']];
export const FRAMES = [['', 'No frame', 0],['silver', 'Silver', 0],['ice', 'Ice', 2],['gold', 'Gold', 4]]; // the last number: rank that is needed, 1 VIP to 4 MVP+
const LEVELS = {vip:1, vipplus:2, mvp:3, mvpplus:4, owner:9, admin:9, dev:9};
export const rankLevel = r => LEVELS[String(r || '').toLowerCase().replace(/[ _-]/g, '').replace('+', 'plus')] || 0;
/** The look that may be shown. A frame goes away when the rank is gone. */
export const look = (s, rank, has) => s ? {bg:s.bg || '', frame:(FRAMES.find(f => f[0] === s.frame)?.[2] ?? 99) <= rankLevel(rank) ? s.frame : '', badge:has(s.badge) ? s.badge : ''} : {bg:'', frame:'', badge:''};
