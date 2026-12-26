// The chat window of Elorian AI.
import {$, api, esc, open, topBar} from './ui.js';
import {PAGES} from './pages.js';
import {lang} from './lang.js';
let log = [], busy = false, err = '';
const TIPS = {en:['How do I join from my phone?','What do I get with MVP?','What is the mission of today?','How do I get a diamond fast?'], bn:['ফোন থেকে কীভাবে জয়েন করব?','MVP নিলে কী কী পাব?','আজকের মিশন কী?','দ্রুত ডায়মন্ড পাব কীভাবে?']};
const text = t => esc(t).replace(/(^|[\s(])\/([a-z]{3,12})(?![a-z\/])/g, (m, a, p) => Object.hasOwn(PAGES, p) ? `${a}<a href="/${p}" data-close>/${p}</a>` : m).replace(/https:\/\/discord\.gg\/[A-Za-z0-9]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
function draw() {
  const e = $('aiLog'); if (!e) return; const t = TIPS[lang()] || TIPS.en;
  e.innerHTML = log.length || busy ? log.map(m => `<div class="me">${esc(m.q)}</div>${m.a ? `<div class="ai">${text(m.a)}</div>` : ''}`).join('') + (busy ? '<div class="ai dots" aria-label="Elorian AI is writing"><i></i><i></i><i></i></div>' : '') : `<p class="soft">Ask about the server, ranks, missions or Minecraft. Write in Bangla, Banglish or English.</p><div class="picks">${t.map(x => `<button data-tip="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
  $('aiErr').textContent = err; $('aiGo').disabled = busy; e.scrollTop = e.scrollHeight;
}
async function send(q) {
  q = q.trim(); if (!q || busy) return; const h = log.filter(m => m.a).slice(-4); busy = true; err = ''; const m = {q}; log.push(m); $('aiQ').value = ''; draw();
  try { m.a = (await api('POST', 'ai/ask', {q, h})).a; } catch (e) { err = e.message; log.pop(); if ($('aiQ')) $('aiQ').value = q; }
  busy = false; draw(); if ($('dlg').open) $('aiQ')?.focus();
}
export function show() {
  open(`${topBar('Elorian AI')}<div class="aibox"><div id="aiLog" aria-live="polite"></div><p class="err" id="aiErr" role="alert"></p><form id="aiForm"><label class="sr" for="aiQ">Your question</label><input id="aiQ" maxlength="400" autocomplete="off" placeholder="Write your question" required><button class="main" id="aiGo">Send</button></form><p class="note">The AI can make mistakes. Never write a password or code here. Questions are answered by Cloudflare Workers AI.</p></div>`);
  $('aiForm').addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); send($('aiQ').value); }); $('aiLog').addEventListener('click', e => { const b = e.target.closest('[data-tip]'); if (b) send(b.dataset.tip); }); draw(); $('aiQ').focus();
}
