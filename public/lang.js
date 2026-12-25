// Bangla and English. English is the text in the pages; bn.js holds the Bangla for each text.
let now = 'en', D = null, P = []; const old = new WeakMap(), oldAttr = new WeakMap();
const save = v => { try { localStorage.setItem('be-lang', v); } catch {} };
export const lang = () => now;
const skip = e => e?.closest?.('#lang,#panel,textarea,script,style,code');
const say = t => { if (D[t]) return D[t]; for (const [r, f] of P) { const m = t.match(r); if (m) return f(...m.slice(1)); } return null; };
function node(n) {
  if (skip(n.parentElement)) return; const src = old.get(n) ?? n.nodeValue, t = src.trim().replace(/\s+/g, ' '); if (!t) return;
  if (now === 'bn') { const b = say(t); if (b) { old.set(n, src); n.nodeValue = src.replace(src.trim(), () => b); } } else if (old.has(n)) { n.nodeValue = src; old.delete(n); }
}
function attrs(e) { if (skip(e)) return; const p = e.placeholder; if (now === 'bn') { const b = p && say(p); if (b) { oldAttr.set(e, p); e.placeholder = b; } } else if (oldAttr.has(e)) { e.placeholder = oldAttr.get(e); oldAttr.delete(e); } }
function walk(r) {
  if (r.nodeType === 3) { node(r); return; } if (r.nodeType !== 1) return;
  const w = document.createTreeWalker(r, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(node); r.querySelectorAll('[placeholder]').forEach(attrs);
}
export async function setLang(v) {
  if (v === 'bn' && !D) { const m = await import('./bn.js'); D = m.T; P = m.P; }
  now = v; save(v); document.documentElement.lang = v; walk(document.body);
}
export function watch() {
  new MutationObserver(l => { if (now === 'bn') for (const m of l) for (const n of m.addedNodes) if (n.isConnected) walk(n); }).observe(document.body, {childList:true, subtree:true});
  let v; try { v = localStorage.getItem('be-lang'); } catch {} v ||= /^bn/i.test(navigator.language) ? 'bn' : 'en'; if (v === 'bn') { now = 'en'; setLang('bn').then(() => { const b = document.getElementById('lang'); b.textContent = 'English'; b.lang = 'en'; }).catch(() => {}); }
}
