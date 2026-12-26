// Small helpers that the public website and the staff panel both use.
import {GOALS} from './catalog.js';
export const $ = i => document.getElementById(i), all = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const tk = n => '৳' + Number(n).toLocaleString('en'), day = t => new Date(t).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
export const pic = i => `<img src="/items/${i}.webp" alt="" loading="lazy">`;
export const keep = {get(k, d) { try { return JSON.parse(localStorage.getItem('be-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('be-' + k, JSON.stringify(v)); } catch {} }};

// ---------- talking to the server ----------
export async function api(method, path, body) {
  let f, r; try { f = await fetch('/api/' + path, {method, headers:body ? {'content-type':'application/json'} : {}, body:body && JSON.stringify(body)}); } catch { throw new Error('No connection to the server. Check your internet and try again.'); }
  r = {status:f.status, body:await f.json().catch(() => ({error:'The server did not answer correctly. Please try again.'}))};
  if (r.status !== 200) { const e = new Error(r.body.error); e.status = r.status; throw e; }
  return r.body;
}
export async function slowHash(name, pass) { // the password itself never leaves this device
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:new TextEncoder().encode('blue-elorian:' + name.trim().toLowerCase()), iterations:250000}, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export const post = (n, del) => `<article class="post"><small>${day(n.at)}</small><h3>${esc(n.title)}</h3><p class="soft" style="white-space:pre-line">${esc(n.text)}</p>${del ? `<button data-delnews="${esc(n.id)}" style="margin-top:8px">Delete</button>` : ''}</article>`;
export const face = m => /^[A-Za-z0-9_]{3,16}$/.test(m.name) ? `<img class="head" src="/api/skin/${m.name}" alt="" width="64" height="64">` : '<span class="head"></span>';
export const when = t => new Date(t).toLocaleString('en-GB', {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
export const left = t => { const m = Math.floor((t - Date.now()) / 60000); return m <= 0 ? 'Started' : m >= 2880 ? `In ${Math.floor(m / 1440)} days` : m >= 60 ? `In ${Math.floor(m / 60)} h ${m % 60} min` : `In ${m} min`; };
export const event = (e, del) => `<div class="card event"><b class="px">${left(e.start)}</b><h3>${esc(e.title)}</h3><p class="small">${when(e.start)}, your local time</p><p class="soft" style="white-space:pre-line">${esc(e.text)}</p>${del ? `<div><button data-delevent="${esc(e.id)}">Delete</button></div>` : ''}</div>`;
export const SOC = [['discord','Discord'],['facebook','Facebook'],['instagram','Instagram'],['youtube','YouTube']];
export const pollCard = p => { const all = p.votes.reduce((a, b) => a + b, 0), done = p.mine !== null || !p.open; return `<div class="card"><h3>${esc(p.q)}</h3><div class="bars">${p.options.map((o, i) => `<button ${done ? 'disabled' : `data-vote="${p.id}:${i}"`} class="${p.mine === i ? 'mine' : ''}">${done ? `<i style="width:${all ? Math.round(p.votes[i] / all * 100) : 0}%"></i>` : ''}<span>${esc(o)}</span>${done ? `<b>${all ? Math.round(p.votes[i] / all * 100) : 0}%</b>` : ''}</button>`).join('')}</div><p class="note">${p.open ? done ? 'Thanks for your vote.' : 'Tap an answer to vote.' : 'This poll has ended.'} <span>${all} ${all === 1 ? 'vote' : 'votes'}</span></p></div>`; };
export const goalNum = (g, v) => g.type === 'minutes' ? Math.floor(v / 60) : v;
export const goalCard = g => { const p = Math.min(100, Math.floor(g.n / g.target * 100)); return `<div class="card goal"><div class="top"><h3>${esc(g.title)}</h3><b>${p}%</b></div><div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="Goal progress"><i style="width:${p}%"></i></div><p>${goalNum(g, g.n).toLocaleString('en')} / ${goalNum(g, g.target).toLocaleString('en')} <span>${GOALS.find(x => x[0] === g.type)[2]}</span></p>${g.doneAt ? '<p class="px"><b>Goal reached. Thank you, everyone!</b></p>' : ''}${g.xp ? `<p class="soft">Reward: double XP for ${g.xp} minutes</p>` : ''}${g.reward ? `<p class="soft">${esc(g.reward)}</p>` : ''}</div>`; };
export async function shrink(file) { // smaller file, and no hidden location data from the phone
  let b; try { b = await createImageBitmap(file); } catch { throw new Error('This file is not a picture that can be used.'); }
  for (const [side, q] of [[1600, .82], [1400, .7], [1100, .6], [800, .5]]) {
    const k = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length < 520000) return d;
  }
  throw new Error('This picture is too large.');
}
export const open = html => { $('dlg').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; };
export const topBar = t => `<div class="top"><h3 id="dlgT">${t}</h3><button data-close>Close</button></div>`;
export const opts = (l, v) => l.map(x => `<option value="${x[0]}" ${x[0] === v ? 'selected' : ''}>${x[1]}</option>`).join('');
export const twice = (b, f) => { if (b.dataset.sure) f(); else { const t = b.textContent; b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { b.textContent = t; delete b.dataset.sure; }, 4000); } };
let tm; export const toast = t => { const e = $('toast'); ($('dlg').open ? $('dlg') : document.body).append(e); e.textContent = t; e.hidden = false; clearTimeout(tm); tm = setTimeout(() => e.hidden = true, 2800); };
export const act = async (f, msg) => { try { await f(); if (msg) toast(msg); } catch (e) { toast(e.message); } };

export const LATER = '<button disabled>Coming soon</button>';
