// A Minecraft figure made of plain page boxes. It turns, walks and can be dragged. Works on phones without 3D graphics.
import {load, plain, slimOf} from './player.js';
const files = new Map();
const flip = (g, s, sx, sy, w, h, dx, dy) => { g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(s, sx, sy, w, h, 0, 0, w, h); g.restore(); };
function limb(g, s, sx, sy, dx, dy) { // old skins have one arm and one leg, the other side is the mirror of it
  flip(g, s, sx + 4, sy, 4, 4, dx + 4, dy); flip(g, s, sx + 8, sy, 4, 4, dx + 8, dy);
  flip(g, s, sx + 8, sy + 4, 4, 12, dx, dy + 4); flip(g, s, sx + 4, sy + 4, 4, 12, dx + 4, dy + 4); flip(g, s, sx, sy + 4, 4, 12, dx + 8, dy + 4); flip(g, s, sx + 12, sy + 4, 4, 12, dx + 12, dy + 4);
}
function whole() { // the plain figure, coloured on every side
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = (a, ...r) => { g.fillStyle = a; g.fillRect(...r); };
  f('#c4926f', 0, 0, 32, 16); f('#2b4668', 8, 0, 8, 8); f('#2b4668', 0, 8, 8, 5); f('#2b4668', 16, 8, 16, 5); f('#2b4668', 24, 8, 8, 8); f('#2a639c', 16, 16, 24, 16);
  for (const [x, y] of [[40, 16], [32, 48]]) { f('#2a639c', x, y, 16, 9); f('#c4926f', x, y + 9, 16, 7); f('#c4926f', x + 8, y, 4, 4); } for (const [x, y] of [[0, 16], [16, 48]]) { f('#1c2f50', x, y, 16, 13); f('#5b6b85', x, y + 13, 16, 3); f('#5b6b85', x + 8, y, 4, 4); }
  g.drawImage(plain(), 0, 0); return c;
}
/** The skin of a player as a 64 by 64 picture. Without one: a plain figure. */
export function skinOf(name) {
  if (!files.has(name)) files.set(name, (name ? load('/api/body/' + encodeURIComponent(name)) : Promise.resolve(null)).then(i => {
    if (!i) return {c:whole(), own:false}; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', {willReadFrequently:true}), old = i.height * 2 === i.width; g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0, 64, old ? 32 : 64);
    if (old) { if (g.getImageData(0, 0, 1, 1).data[3]) g.clearRect(32, 0, 32, 16); const s = document.createElement('canvas'); s.width = s.height = 64; s.getContext('2d').drawImage(c, 0, 0); limb(g, s, 0, 16, 16, 48); limb(g, s, 40, 16, 32, 48); } return {c, own:true};
  })); return files.get(name);
}
export async function headOf(cv, name) { const {c} = await skinOf(name); cv.width = cv.height = 8; const g = cv.getContext('2d'); g.drawImage(c, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(c, 40, 8, 8, 8, 0, 0, 8, 8); }
export const heads = r => r.querySelectorAll('canvas[data-head]').forEach(c => { const n = c.dataset.head; delete c.dataset.head; headOf(c, n); });

function box(url, k, u, v, w, h, d, over) {
  const b = document.createElement('div'), face = (x, y, fw, fh, turn, dark) => { const f = document.createElement('i'); f.style.cssText = `width:${fw * k}px;height:${fh * k}px;margin:${-fh * k / 2}px 0 0 ${-fw * k / 2}px;transform:${turn};background-image:${dark && !over ? `linear-gradient(rgba(3,12,28,${dark}),rgba(3,12,28,${dark})),` : ''}url(${url});background-size:${dark && !over ? 'auto,' : ''}${64 * k}px ${64 * k}px;background-position:${dark && !over ? '0 0,' : ''}${-x * k}px ${-y * k}px`; b.append(f); };
  face(u + d, v + d, w, h, `translateZ(${d * k / 2}px)`, 0); face(u + 2 * d + w, v + d, w, h, `rotateY(180deg) translateZ(${d * k / 2}px)`, .18); face(u, v + d, d, h, `rotateY(-90deg) translateZ(${w * k / 2}px)`, .28); face(u + d + w, v + d, d, h, `rotateY(90deg) translateZ(${w * k / 2}px)`, .28);
  face(u + d, v, w, d, `rotateX(90deg) translateZ(${h * k / 2}px)`, 0); face(u + d + w, v, w, d, `rotateX(-90deg) translateZ(${h * k / 2}px)`, .45); if (over) b.style.transform = `scale3d(${1 + over / w},${1 + over / h},${1 + over / d})`; return b;
}
/** Puts the figure into el. turn: where it looks at the start. */
export async function figure(el, name, _slim, turn = -28) {
  const {c, own} = await skinOf(name); if (!el.isConnected) return; const url = c.toDataURL(), k = (el.clientHeight || 320) / 38, a = own && slimOf(c) ? 3 : 4, rig = document.createElement('div'); rig.className = 'rig';
  const part = (x, y, pivot, uv, over, w, h, d, inflate) => { const p = document.createElement('div'); p.style.cssText = `left:${x * k}px;top:${(y - 16) * k}px;transform-origin:0 ${pivot * k}px`; p.append(box(url, k, ...uv, w, h, d), box(url, k, ...over, w, h, d, inflate)); rig.append(p); return p; };
  const head = part(0, 4, 4, [0, 0], [32, 0], 8, 8, 8, 1); part(0, 14, 0, [16, 16], [16, 32], 8, 12, 4, .5);
  const ar = part(-4 - a / 2, 14, -5, [40, 16], [40, 32], a, 12, 4, .5), al = part(4 + a / 2, 14, -5, [32, 48], [48, 48], a, 12, 4, .5), lr = part(-2, 26, -6, [0, 16], [0, 32], 4, 12, 4, .5), ll = part(2, 26, -6, [16, 48], [0, 48], 4, 12, 4, .5);
  el.replaceChildren(rig); const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let yaw = turn, hold = null, seen = true, last = 0, t = 0, rest = 0;
  const pose = () => { const s = Math.sin(t * 3.2) * (calm ? 0 : 1); rig.style.transform = `rotateX(-8deg) rotateY(${yaw}deg)`; ar.style.transform = `rotateX(${s * 22}deg)`; al.style.transform = `rotateX(${-s * 22}deg)`; lr.style.transform = `rotateX(${-s * 24}deg)`; ll.style.transform = `rotateX(${s * 24}deg)`; head.style.transform = `rotateY(${calm ? 0 : Math.sin(t * .7) * 9}deg)`; };
  el.onpointerdown = e => { hold = {x:e.clientX, yaw}; el.setPointerCapture(e.pointerId); }; el.onpointermove = e => { if (hold) { yaw = hold.yaw + (e.clientX - hold.x) * .7; if (calm) pose(); } }; el.onpointerup = el.onpointercancel = () => { hold = null; rest = 2; };
  pose(); if (calm) return; const io = new IntersectionObserver(l => { seen = l.at(-1).isIntersecting; }); io.observe(el);
  const run = n => { if (!rig.isConnected) { io.disconnect(); return; } requestAnimationFrame(run); if (!seen || document.hidden || n - last < 30) { if (!seen) last = n; return; } const dt = Math.min(.1, (n - last) / 1000); last = n; t += dt; if (!hold && (rest -= dt) < 0) yaw += dt * 22; pose(); }; requestAnimationFrame(run);
}
