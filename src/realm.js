// Treasure hunt, lore archive, world projects and the Elorian Passport.
import {LORE, passport} from '../public/journey.js';
const same = s => String(s ?? '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, ''); // "Oak Tree!" and "oak tree" are the same answer
export async function realm({at, body, store, now, S, need, text, limit, me, gamer, log, tell, notify, md, teams}) {
  const hunt = () => store.get('community', 'hunt'), player = async () => { const a = await gamer(); need(a, 'Please sign in first.', 401); const pid = a.n.toLowerCase(), p = await store.get('player', pid); need(p, 'Join the server once, then try again after a few minutes.'); return {pid, p}; };
  // ---------- treasure hunt ----------
  if (at === 'GET hunt') {
    const h = await hunt(), a = await gamer(), past = await store.list('huntpast', 5); if (!h) return {body:{hunt:null, me:a ? {n:a.n} : null, past}};
    const pid = a?.n.toLowerCase(), wins = (await store.list('huntwin:' + h.id, 20)).sort((x, y) => x.k - y.k), step = pid ? (await store.get('hunt:' + h.id, pid))?.step || 0 : 0, open = !h.stop && h.ends > now;
    return {body:{hunt:{id:h.id, title:h.title, intro:h.intro, total:h.clues.length, reward:h.reward, places:h.places, ends:h.ends, open, first:h.clues[0].t, wins:wins.map(w => w.n)}, me:a ? {n:a.n, step, done:step >= h.clues.length, clue:h.clues[step]?.t || '', place:wins.find(w => w.n === a.n)?.k || 0} : null, past}};
  }
  if (at === 'POST player/hunt') {
    const {pid, p} = await player(), h = await hunt(); need(h && !h.stop && h.ends > now, 'There is no treasure hunt right now.'); need(p.play >= 60, 'Play one hour on the server first. This keeps the hunt fair.');
    await limit('hunt', 40, 10); need(await store.hit(`hunt:${pid}:${Math.floor(now / 6e5)}`, now + 6e5) <= 10, 'Too many tries. Look at the clue again and come back in 10 minutes.', 429);
    const kind = 'hunt:' + h.id, step = (await store.get(kind, pid))?.step || 0; need(step < h.clues.length, 'You already found the treasure.'); const x = same(text(body.answer, 80)); need(x, 'Write an answer first.');
    if (!h.clues[step].a.some(y => same(y) === x)) return {body:{ok:false}};
    await store.put(kind, pid, {step:step + 1, at:now}, now); if (step + 1 < h.clues.length) return {body:{ok:true, step:step + 1, clue:h.clues[step + 1].t}};
    if (!await store.add('huntdone:' + h.id, pid, {n:p.n}, now)) return {body:{ok:true, done:true, place:0, money:0}}; // two fast taps count once
    let place = 0; for (let k = 1; k <= h.places && !place; k++) if (await store.add('huntwin:' + h.id, String(k), {k, n:p.n}, now)) place = k;
    const was = await store.get('hunter', pid), money = place ? h.reward : 0, key = 'hunt' + h.id; await store.put('hunter', pid, {n:p.n, count:(was?.count || 0) + 1}, now);
    await store.put('quest:' + pid, key, {title:'Treasure hunt: ' + h.title, kind:'hunt', money, paid:false, at:now}, now); if (money) await store.put('pay', `${pid}:${key}`, {id:`${pid}:${key}`, n:p.n, title:'Treasure hunt', money}, now);
    if (place) { await tell(`hunt:${h.id}:${pid}`, 'hunt', p.n, h.title); if (S.liveHook && notify) await notify(S.liveHook, `\u{1F5FA}\uFE0F **${md(p.n)}** found the treasure of **${md(h.title)}** (place ${place})`); }
    return {body:{ok:true, done:true, place, money}};
  }
  if (at === 'GET staff/hunt') { await me(3); const h = await hunt(); return {body:h ? {...h, finished:(await store.list('huntdone:' + h.id, 200)).length} : {}}; }
  if (at === 'POST staff/hunt') { // costs in-game money, so only the owner
    const u = await me(3), old = await hunt(); if (body.stop) { need(old, 'There is no treasure hunt.'); await store.put('community', 'hunt', {...old, stop:true}, now); await log(u, 'Ended the treasure hunt'); return {body:{ok:true}}; }
    const title = text(body.title, 40), intro = text(body.intro, 400), reward = Number(body.reward), places = Number(body.places), days = Number(body.days);
    const clues = String(body.clues || '').replace(/\r/g, '').slice(0, 6000).split(/\n\s*\n/).map(b => { const l = b.trim().split('\n'), a = l.at(-1).match(/^\s*(?:answer|uttor|উত্তর)\s*[:：]\s*(.+)$/i); return a && l.length > 1 ? {t:text(l.slice(0, -1).join('\n'), 400), a:a[1].split('/').map(x => text(x, 80)).filter(same).slice(0, 8)} : null; });
    need(title.length >= 3, 'Write a title.'); need(clues.length >= 1 && clues.length <= 10 && clues.every(c => c && c.t && c.a.length), 'Write 1 to 10 clues. Below each clue comes a line like "Answer: oak tree", then an empty line.');
    need(Number.isInteger(reward) && reward >= 0 && reward <= 300000, 'The prize must be from 0 to 300000.'); need(Number.isInteger(places) && places >= 1 && places <= 20, 'Choose 1 to 20 winners.'); need(Number.isInteger(days) && days >= 1 && days <= 60, 'Choose 1 to 60 days.');
    if (old) { const w = (await store.list('huntwin:' + old.id, 20)).sort((x, y) => x.k - y.k).map(x => x.n); if (w.length) await store.put('huntpast', old.id, {title:old.title, at:now, wins:w}, now); }
    await store.put('community', 'hunt', {id:'h' + now.toString(36), title, intro, clues, reward, places, ends:now + days * 864e5, at:now}, now); await log(u, `Started a treasure hunt: ${title}`); if (S.liveHook && notify) await notify(S.liveHook, `\u{1F5FA}\uFE0F **New treasure hunt: ${md(title)}**\nThe first clue is on the website, page Treasure hunt.`); return {body:{ok:true}};
  }
  // ---------- lore archive ----------
  const lore = async () => (await store.get('page', 'lore')) || LORE;
  if (at === 'GET lore') { const a = await gamer(), open = !!(a && (await store.get('hunter', a.n.toLowerCase()))?.count); return {body:{open, list:(await lore()).map(c => c.sealed && !open ? {t:c.t, sealed:true} : c)}}; } // the text of a sealed chapter never leaves the server
  if (at === 'GET staff/lore') { await me(2); return {body:{text:(await lore()).map(c => `${c.sealed ? '*' : ''}${c.t}\n${c.x}`).join('\n---\n')}}; }
  if (at === 'POST staff/lore') {
    const u = await me(2), l = String(body.text || '').replace(/\r/g, '').slice(0, 18000).split(/\n\s*-{3,}\s*(?:\n|$)/).map(b => { const [t, ...x] = b.trim().split('\n'); return {t:text(t.replace(/^\*+/, ''), 80), x:text(x.join('\n'), 3000), ...(t.startsWith('*') ? {sealed:true} : {})}; }).filter(c => c.t || c.x);
    need(l.length && l.length <= 30 && l.every(c => c.t && c.x), 'Each chapter needs a title line and text below it. Put a line with --- between two chapters.'); await store.put('page', 'lore', l, now); await log(u, 'Changed the lore archive'); return {body:{ok:true}};
  }
  // ---------- world projects ----------
  if (at === 'GET projects') { const a = await gamer(), l = await store.list('project', 12); return {body:{n:a?.n || '', list:await Promise.all(l.map(async p => ({...p, team:(await store.list('projteam:' + p.id, 60)).map(x => x.n)})))}}; }
  if (at === 'POST player/project') { const {pid, p} = await player(); await limit('project', 30, 10); const x = await store.get('project', text(body.id, 20)); need(x && !x.done, 'This project is not open any more.'); if (body.on) { need((await store.list('projteam:' + x.id, 60)).length < 60, 'This team is full.'); await store.put('projteam:' + x.id, pid, {n:p.n}, now); } else await store.del('projteam:' + x.id, pid); return {body:{ok:true}}; }
  if (at === 'POST staff/project') {
    const u = await me(2), old = body.id ? await store.get('project', text(body.id, 20)) : null; need(!body.id || old, 'Project not found.', 404); if (body.remove) { need(old, 'Project not found.', 404); await store.del('project', old.id); await log(u, `Removed project ${old.title}`); return {body:{ok:true}}; }
    const title = text(body.title, 50), about = text(body.text, 500), place = text(body.place, 60), done = !!body.done, items = String(body.items || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.{2,40}?)[\s:=]+(\d{1,7})\s*\/\s*(\d{1,7})$/); return m ? {n:text(m[1], 40), have:Math.min(+m[2], +m[3]), need:+m[3]} : null; });
    need(title.length >= 3 && about.length >= 5, 'Write a title and a short text.'); need(items.length <= 15 && items.every(i => i && i.need > 0), 'Write materials like this, one on each line: Stone bricks 200/5000'); if (!old) need((await store.list('project', 12)).length < 12, 'There are 12 projects already. Remove an old one first.');
    const p = {id:old?.id || 'p' + now.toString(36), title, text:about, place, items, done, at:old?.at || now}; await store.put('project', p.id, p, p.at); await log(u, `Saved project ${title}`); if (done && !old?.done) await tell(`project:${p.id}`, 'project', '', title); return {body:p};
  }
  // ---------- passport ----------
  const who = at.match(/^GET passport\/(\.?[A-Za-z0-9_]{2,20})$/);
  if (who) {
    const pid = who[1].toLowerCase(), p = await store.get('player', pid); need(p, 'No passport for this name yet. Join the server once, then look again after a few minutes.', 404);
    const [g, h, kills, champs, wars, T] = await Promise.all([store.get('gift', pid), store.get('hunter', pid), store.list('kill', 200), store.list('champ', 24), store.list('warwin', 30), teams()]), t = T.find(x => x.members.some(m => m.n === p.n));
    return {body:passport({n:p.n, rank:p.rank, first:p.first, play:p.play, mobs:p.mobs, walk:p.walk || 0, money:p.money || 0, missions:p.q?.total || 0, bosses:kills.filter(k => k.by === p.n).length, gifts:g?.total || 0, run:g?.best || 0, hunts:h?.count || 0, champ:champs.reduce((a, c) => a + ['play','mobs','kills','missions'].filter(f => c[f]?.[0]?.n === p.n).length, 0), wars:wars.filter(w => w.top.some(m => m.n === p.n)).length, team:t ? {id:t.id, name:t.name} : null})};
  }
}
