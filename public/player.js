// Draws the player card: skin, rank and stats on one picture that can be shared.
export const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const COLORS = {vip:'#7dea7a', vipplus:'#4fe3b0', mvp:'#6fd6ff', mvpplus:'#ffc94d', frost:'#8fd8ff', glacier:'#6fb6ff', lunar:'#c9b8ff', eclipse:'#ffb27a', elorian:'#6ff0ff', owner:'#ffd27a', admin:'#ff9c8c', officer:'#8ff0b4'};
const MORE = ['#8ff0b4','#ffd27a','#ff9cc4','#c9b8ff','#8fd8ff','#ffb27a','#9ff0e4'];
const plus = r => String(r || '').toLowerCase().replace(/[ _-]/g, '').replace('+', 'plus'), NICE = {vip:'VIP', vipplus:'VIP+', mvp:'MVP', mvpplus:'MVP+'};
export const rankName = r => NICE[plus(r)] || (r && r.toLowerCase() !== 'default' ? r[0].toUpperCase() + r.slice(1) : 'Player');
export const rankColor = r => { const n = NICE[plus(r)] ? plus(r) : String(r || '').toLowerCase(); return COLORS[n] || (!n || n === 'default' || n === 'player' ? '#8fd8ff' : MORE[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % MORE.length]); };
export function plain() { // for players without skin data
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = (a, ...r) => { g.fillStyle = a; g.fillRect(...r); };
  f('#d9a887', 8, 8, 8, 8); f('#2b4668', 8, 8, 8, 2); f('#2b4668', 8, 10, 1, 1); f('#2b4668', 15, 10, 1, 1); f('#fff', 9, 12, 2, 1); f('#fff', 13, 12, 2, 1); f('#2f6fae', 10, 12, 1, 1); f('#2f6fae', 13, 12, 1, 1); f('#b98468', 11, 14, 2, 1);
  f('#2f6fae', 20, 20, 8, 12); f('#8fd8ff', 23, 20, 2, 12); for (const [x, y] of [[44, 20], [36, 52]]) { f('#2f6fae', x, y, 4, 5); f('#d9a887', x, y + 5, 4, 7); } for (const [x, y] of [[4, 20], [20, 52]]) { f('#1c2f50', x, y, 4, 9); f('#5b6b85', x, y + 9, 4, 3); } return c;
}
export function slimOf(s) { // skins with thin arms leave this spot empty
  if (s.height !== s.width) return false; const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'), u = s.width / 64; g.drawImage(s, 54 * u, 24 * u, 1, 1, 0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[3] === 0;
}
export function body(g, s, slim, x, y, k) { // front view, k pixels for each skin pixel
  const old = s.height === 32, a = slim ? 3 : 4, u = s.width / 64, P = (sx, sy, w, h, dx, dy, o = 0, flip) => { const R = Math.round, X = R(x + (dx - o) * k), Y = R(y + (dy - o) * k), W = R(x + (dx + w + o) * k) - X, H = R(y + (dy + h + o) * k) - Y; g.save(); if (flip) { g.translate(2 * x + (2 * dx + w) * k, 0); g.scale(-1, 1); } g.drawImage(s, sx * u, sy * u, w * u, h * u, X, Y, W, H); g.restore(); };
  g.imageSmoothingEnabled = false;
  P(4, 20, 4, 12, 4, 20); old ? P(4, 20, 4, 12, 8, 20, 0, 1) : P(20, 52, 4, 12, 8, 20); P(20, 20, 8, 12, 4, 8); P(44, 20, a, 12, 4 - a, 8); old ? P(44, 20, 4, 12, 12, 8, 0, 1) : P(36, 52, a, 12, 12, 8);
  if (!old) { P(4, 36, 4, 12, 4, 20, .25); P(4, 52, 4, 12, 8, 20, .25); P(20, 36, 8, 12, 4, 8, .25); P(44, 36, a, 12, 4 - a, 8, .25); P(52, 52, a, 12, 12, 8, .25); }
  P(8, 8, 8, 8, 4, 0); const c = document.createElement('canvas'); c.width = c.height = 1; const t = c.getContext('2d'); t.drawImage(s, 0, 0, 1, 1, 0, 0, 1, 1); if (!old || t.getImageData(0, 0, 1, 1).data[3] === 0) P(40, 8, 8, 8, 4, 0, .5);
}
export async function drawCard(cv, p, ip) {
  const W = cv.width = 1080, H = cv.height = 1080, g = cv.getContext('2d'), [bg, skin] = await Promise.all([load('/bg/night.jpg'), p.skin ? load('/api/body/' + p.n) : null, document.fonts.load('800 80px Unbounded'), document.fonts.load('700 40px Figtree')]);
  const rank = rankName(p.rank), col = rankColor(rank), font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = '#071326'; g.fillRect(0, 0, W, H); if (bg) { const k = Math.max(W / bg.width, H / bg.height); g.drawImage(bg, (W - bg.width * k) * .85, 0, bg.width * k, bg.height * k); }
  let q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#07132633'); q.addColorStop(.42, '#071326cc'); q.addColorStop(1, '#071326f2'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  q = g.createLinearGradient(0, H - 260, 0, H); q.addColorStop(0, '#07132600'); q.addColorStop(1, '#071326'); g.fillStyle = q; g.fillRect(0, H - 260, W, 260);
  q = g.createRadialGradient(236, 480, 40, 236, 480, 380); q.addColorStop(0, col + '66'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(0, 60, 640, 860);
  g.save(); g.shadowColor = '#000b'; g.shadowBlur = 0; g.fillStyle = '#0006'; g.beginPath(); g.ellipse(236, 884, 150, 22, 0, 0, 7); g.fill(); g.restore(); body(g, skin || plain(), !!skin && slimOf(skin), 236 - 8 * 22, 176, 22);
  const x = 474, fit = (t, w, size, f) => { do g.font = `${f[0]} ${size}px ${f[1]}`; while (g.measureText(t).width > w && (size -= 2) > 20); }; g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff'; fit(p.n, W - x - 56, 68, ['800', 'Unbounded']); g.fillText(p.n, x, 236);
  const name = rank; g.font = '700 32px ' + font; const w = g.measureText(name).width + 44; g.fillStyle = col; g.beginPath(); g.roundRect(x, 268, w, 56, 12); g.fill(); g.fillStyle = '#071326'; g.fillText(name, x + 22, 307);
  const n = v => Number(v).toLocaleString('en'), T = p.top || {}, S = [['Playtime', p.play >= 60 ? n(Math.floor(p.play / 60)) + ' h' : p.play + ' min', T.play], ['Level', n(p.level)], ['Player kills', n(p.kills), T.kills], ['Mob kills', n(p.mobs), T.mobs], ['Deaths', n(p.deaths)], ['Boss wins', n(p.bosses || 0)]];
  const has = p.money !== undefined, h = has ? 118 : 156; if (has) S.unshift(['Money', '$' + (p.money >= 1e12 ? Number(p.money).toLocaleString('en', {notation:'compact', maximumFractionDigits:2}) : n(p.money)), T.money]);
  S.forEach(([l, v, top], i) => { const wide = has && !i, j = has ? i + 1 : i, a = x + (wide ? 0 : j % 2) * 282, b = 366 + (j >> 1) * (h + (has ? 13 : 20)), bw = wide ? 546 : 264; g.fillStyle = '#0d2243d9'; g.strokeStyle = '#3d6ca366'; g.lineWidth = 2; g.beginPath(); g.roundRect(a, b, bw, h, 18); g.fill(); g.stroke(); g.fillStyle = '#b7cbe6'; g.font = '500 28px ' + font; g.fillText(l, a + 24, b + (has ? 40 : 48)); g.fillStyle = wide ? '#ffd27a' : '#fff'; fit(v, bw - (wide ? 190 : 48), 44, ['700', 'Unbounded']); g.fillText(v, a + 24, b + (has ? 94 : 116));
    if (top) { const s = '#' + n(top), z = wide ? 40 : 22, H = wide ? 62 : 34; g.font = `700 ${z}px ` + font; const w = g.measureText(s).width + (wide ? 36 : 20), y = b + (wide ? 16 : 14), r = a + bw - 14; g.fillStyle = top <= 3 ? '#ffd27a' : '#274b7d'; g.beginPath(); g.roundRect(r - w, y, w, H, 10); g.fill(); g.fillStyle = top <= 3 ? '#2b1a00' : '#fff'; g.fillText(s, r - w + (wide ? 18 : 10), y + H / 2 + z * .35);
      if (wide) { g.fillStyle = '#b7cbe6'; g.font = '500 20px ' + font; g.textAlign = 'right'; g.fillText(`of ${n(T.of)} players`, r, b + 104); g.textAlign = 'left'; } } });
  g.fillStyle = '#fff'; g.font = '700 36px Unbounded'; g.fillText('Blue Elorian SMP', 56, 986); g.fillStyle = '#b7cbe6'; g.font = '500 28px ' + font; g.fillText(ip ? 'Join: ' + ip : 'Java and Bedrock survival', 56, 1030);
  if (p.first) { g.textAlign = 'right'; g.fillText('Playing since ' + new Date(p.first).toLocaleDateString('en-GB', {month:'short', year:'numeric'}), W - 56, 1030); g.textAlign = 'left'; }
}
