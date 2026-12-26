// Pages: Elorian Passport, treasure hunt, lore archive and world projects.
import {$, api, day, esc, keep, pic, toast} from './ui.js';
import {heads} from './skin3d.js';
import {rankColor, rankName} from './player.js';
const n = v => Number(v || 0).toLocaleString('en'), here = k => new URLSearchParams(location.search).get(k) || '', url = p => '/player?p=' + encodeURIComponent(p), face = x => `<canvas data-head="${esc(x)}" width="8" height="8" aria-hidden="true"></canvas>`;
const bar = (have, need) => `<div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${have}"><i style="width:${Math.min(100, Math.floor(have / need * 100))}%"></i></div>`, fail = (e, x) => { if (e.isConnected) e.innerHTML = `<div class="card">${esc(x.message)}</div>`; };
const signIn = t => `<p class="soft">${t}</p><a class="btn main" style="margin-top:14px" href="/account">Sign in with a game code</a>`;

async function passport(e) {
  const name = here('p') || keep.get('me', ''); $('ppName').value = name; if (!name) { e.innerHTML = '<div class="card">Write your player name above to open your passport.</div>'; return; }
  const s = name.trim().replace(/ /g, '_'); let p, err; if (!/^\.?[A-Za-z0-9_]{2,20}$/.test(s)) return fail(e, {message:'Write the player name with letters, numbers or underscores.'});
  for (const x of [s, '.' + s.replace(/^\./, '')]) try { p = await api('GET', 'passport/' + encodeURIComponent(x)); break; } catch (z) { err = z; if (z.status !== 404) break; } if (!e.isConnected || (here('p') || keep.get('me', '')) !== name) return; if (!p) return fail(e, err);
  const got = p.stamps.filter(x => x.ok).length, mrz = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '<').padEnd(30, '<').slice(0, 30);
  e.innerHTML = `<div class="pass"><section class="id"><p class="cap">Elorian Passport</p><div class="idrow"><div class="photo">${face(p.n)}</div><dl><dt>Name</dt><dd>${esc(p.n)}</dd><dt>Rank</dt><dd><span class="rank" style="--c:${rankColor(p.rank)}">${esc(rankName(p.rank))}</span></dd><dt>Citizen since</dt><dd>${p.first ? day(p.first) : '?'}</dd>${p.team ? `<dt>Team</dt><dd>${esc(p.team.name)}</dd>` : ''}<dt>Number</dt><dd>${esc(p.no)}</dd></dl></div>
    <div class="lvl"><b>Level ${p.level}</b><span>${esc(p.title)}</span>${bar(p.pts - p.from, p.next - p.from)}<small>${n(p.next - p.pts)} points to level ${p.level + 1}</small></div><p class="mrz" aria-hidden="true">${esc(mrz('P<ELR' + p.n))}<br>${esc(mrz(p.no + '<L' + p.level + '<' + got + '/' + p.stamps.length))}</p></section>
    <section class="stamps"><p class="cap">Stamps <span>${got} / ${p.stamps.length}</span></p><ul>${p.stamps.map((x, i) => `<li class="${x.ok ? 'ok' : ''}" style="--r:${[-7, 5, -3, 8, -5, 3][i % 6]}deg">${pic(x.img)}<b>${x.name}</b><small>${x.text}</small>${x.ok ? '' : x.need > 1 ? `<small class="cnt">${n(x.have)} / ${n(x.need)}</small>` : ''}</li>`).join('')}</ul></section></div>
    <div class="row" style="margin-top:18px"><button class="main" data-copy="${esc(location.origin + '/passport?p=' + encodeURIComponent(p.n))}">Copy passport link</button><a class="btn" href="${url(p.n)}">Player profile</a></div><p class="note">Points come from playtime, mobs, missions, gifts, bosses, treasure hunts and wins. Money and ranks give no points.</p>`; heads(e);
}

let H = null, said = '';
async function hunt(e) { try { H = await api('GET', 'hunt'); } catch (x) { return fail(e, x); } if (e.isConnected) drawHunt(e); }
function drawHunt(e) {
  const h = H.hunt, m = H.me, past = H.past.length ? `<div class="card" style="margin-top:20px"><h3>Past hunts</h3><ul class="list">${H.past.map(p => `<li><span><b>${esc(p.title)}</b><br><span class="soft small">${p.wins.map(esc).join(', ')}</span></span></li>`).join('')}</ul></div>` : '';
  if (!h) { e.innerHTML = `<div class="card"><h2 style="font-size:24px">No treasure hunt right now</h2><p class="soft" style="margin-top:8px">The next one is announced here and on Discord. Until then, read the <a href="/lore">lore archive</a>. Some answers hide in old stories.</p></div>${past}`; return; }
  const left = h.places - h.wins.length, mine = m && h.open && !m.done;
  e.innerHTML = `<div class="card hunt"><div class="top"><div><h2>${esc(h.title)}</h2>${h.intro ? `<p class="soft" style="white-space:pre-line">${esc(h.intro)}</p>` : ''}</div>${h.open ? `<p><span class="soft small">Ends in</span><br><b class="timer" data-until="${h.ends}"></b></p>` : '<span class="tag rejected">Ended</span>'}</div>
    <div class="prize3"><div><b>$${n(h.reward)}</b>in-game prize</div><div><b>${left}</b>${left === 1 ? 'prize left' : 'prizes left'}</div><div><b>${h.total}</b>${h.total === 1 ? 'clue' : 'clues'}</div></div>
    ${m ? `<ol class="trail" aria-label="Your clues">${Array.from({length:h.total}, (_, i) => `<li class="${i < m.step ? 'done' : i === m.step ? 'here' : ''}">${i + 1}</li>`).join('')}</ol>` : ''}
    ${m?.done ? `<div class="clue"><p><b>${m.place ? `You found the treasure. Place ${m.place}!` : 'You solved every clue.'}</b></p><p>${m.place && h.reward ? 'The money reaches you in the game within a few minutes.' : 'A sealed chapter is open for you in the lore archive.'}</p></div>` : `<div class="clue"><small>${m ? `Clue ${m.step + 1} of ${h.total}` : 'The first clue'}</small><p style="white-space:pre-line">${esc(m ? m.clue : h.first)}</p></div>`}
    ${mine ? `<form id="huntForm"><label for="huntA">Your answer</label><div class="row" style="flex-wrap:nowrap"><input id="huntA" maxlength="80" autocomplete="off" required><button class="main" style="flex:none">Try it</button></div><p class="${said.startsWith('!') ? 'err' : 'soft'}" role="status" id="huntS">${esc(said.replace(/^!/, ''))}</p></form><p class="note">10 tries in 10 minutes. Big and small letters do not matter. You need one hour of playtime.</p>` : m || !h.open ? '' : signIn('Sign in to answer and win.')}
    ${h.wins.length ? `<p class="lab">Winners</p><div class="faces">${h.wins.map((w, i) => `<a href="${url(w)}">${face(w)}<span>#${i + 1} ${esc(w)}</span></a>`).join('')}</div>` : ''}</div>${past}`; heads(e);
}
async function answer(b) {
  b.disabled = true; try { const r = await api('POST', 'player/hunt', {answer:$('huntA').value}); said = r.ok ? r.done ? '' : 'Correct! Here is the next clue.' : '!That is not it. Read the clue once more.'; if (r.ok) { await hunt($('realm')); if (r.done && $('realm')) $('realm').querySelector('.hunt')?.classList.add('won'); $('huntA')?.focus(); } else $('huntS').className = 'err', $('huntS').textContent = said.slice(1); }
  catch (x) { if ($('huntS')) { $('huntS').className = 'err'; $('huntS').textContent = x.message; } } said = ''; b.disabled = false;
}

let L = null, ch = 0;
async function lore(e) { try { L = await api('GET', 'lore'); } catch (x) { return fail(e, x); } if (e.isConnected) drawLore(e); }
function drawLore(e) {
  ch = Math.min(ch, L.list.length - 1); const c = L.list[ch];
  e.innerHTML = `<div class="book"><nav aria-label="Chapters">${L.list.map((x, i) => `<button data-ch="${i}" aria-current="${i === ch}"><small>${i + 1}</small><span>${esc(x.t)}</span>${x.sealed && !L.open ? '<em>Sealed</em>' : ''}</button>`).join('')}</nav><article class="leaf" id="leaf" tabindex="-1"><small>Chapter ${ch + 1}</small><h2>${esc(c.t)}</h2>${c.x ? c.x.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('') : '<p>This chapter is sealed. It opens for players who finish a treasure hunt.</p><p><a href="/hunt">Go to the treasure hunt</a></p>'}<div class="turn"><button data-ch="${ch - 1}" ${ch ? '' : 'disabled'}>Back</button><button data-ch="${ch + 1}" ${ch < L.list.length - 1 ? '' : 'disabled'}>Next chapter</button></div></article></div>`;
}

let J = null;
async function projects(e) { try { J = await api('GET', 'projects'); } catch (x) { return fail(e, x); } if (e.isConnected) drawProjects(e); }
function drawProjects(e) {
  e.innerHTML = J.list.length ? J.list.map(p => { const have = p.items.reduce((a, i) => a + i.have, 0), need = p.items.reduce((a, i) => a + i.need, 0), pct = p.done ? 100 : need ? Math.floor(have / need * 100) : 0, me = p.team.includes(J.n);
    return `<div class="card proj"><div class="top"><div><h2>${esc(p.title)}</h2>${p.place ? `<p class="soft"><span>Place</span>: ${esc(p.place)}</p>` : ''}</div>${p.done ? '<span class="tag delivered">Finished</span>' : `<b class="px pct">${pct}%</b>`}</div><p style="white-space:pre-line">${esc(p.text)}</p>${need ? `<div style="margin:14px 0">${bar(pct, 100)}</div><ul class="mats">${p.items.map(i => `<li class="${i.have >= i.need ? 'ok' : ''}"><span>${esc(i.n)}</span><b>${n(i.have)} / ${n(i.need)}</b>${bar(i.have, i.need)}</li>`).join('')}</ul>` : ''}
      <p class="lab"><span>Builders</span> ${p.team.length}</p>${p.team.length ? `<div class="faces">${p.team.slice(0, 24).map(x => `<a href="${url(x)}">${face(x)}<span>${esc(x)}</span></a>`).join('')}</div>` : '<p class="soft">Nobody yet. Be the first builder.</p>'}${p.done ? '' : J.n ? `<button class="${me ? '' : 'main'}" style="margin-top:14px" data-join="${esc(p.id)}" data-on="${me ? '' : 1}">${me ? 'Leave the team' : 'I want to help'}</button>` : `<div style="margin-top:14px">${signIn('Sign in to join the builders.')}</div>`}</div>`; }).join('') : '<div class="card"><h2 style="font-size:24px">No project right now</h2><p class="soft" style="margin-top:8px">The staff starts big builds here that everyone can help with. Have an idea? Send it on the <a href="/support">Support page</a>.</p></div>'; heads(e);
}
const SHOW = {passport, hunt, lore, projects};
document.addEventListener('click', async v => {
  const b = v.target.closest('#realm button'); if (!b) return; const d = b.dataset, e = $('realm');
  if (d.ch !== undefined && L) { ch = Math.max(0, Math.min(L.list.length - 1, Number(d.ch))); drawLore(e); $('leaf').focus({preventScroll:true}); if (innerWidth < 800) $('leaf').scrollIntoView({block:'start'}); }
  if (d.join) { b.disabled = true; try { await api('POST', 'player/project', {id:d.join, on:!!d.on}); await projects(e); toast(d.on ? 'You are in the team' : 'You left the team'); } catch (x) { toast(x.message); b.disabled = false; } }
});
document.addEventListener('submit', v => { if (v.target.id === 'huntForm') { v.preventDefault(); answer(v.target.querySelector('button')); } });
export const show = p => { const e = $('realm'); if (e) return SHOW[p](e); };
