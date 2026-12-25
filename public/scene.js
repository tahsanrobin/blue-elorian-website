// Animated background made from three game screenshots: night, sunset and day.
// Mask colours: red = water, green = sky, blue = grass.
const SHOTS = [{n:'night',h:.67,fx:.86,f:[1,.8,.45]},{n:'sunset',h:.37,fx:.66,f:[1,.85,.55]},{n:'day',h:.75,fx:.5,f:[0,0,0]}];
const HOLD = 11, FADE = 4;
const FRAG = `precision highp float;varying vec2 q;uniform sampler2D ia,ma,ib,mb;uniform vec4 ca,cb;uniform vec2 r;uniform float t,x,ha,hb;uniform vec3 fl;uniform float sn,rn;
float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}
vec3 S(sampler2D i,sampler2D m,vec4 c,float h){
 vec2 u=vec2(q.x,1.-q.y)*c.xy+c.zw;vec3 w=texture2D(m,u).rgb;float d=clamp((u.y-h)/(1.-h),0.,1.),z=1./(d+.07);
 vec2 e=vec2(sin(z*8.+t*1.5+u.x*12.)+.6*sin(z*15.-t*2.1+u.x*27.),cos(z*11.+t*1.7)+.5*sin(u.x*34.+t*1.2+z*6.));
 vec2 k=u+e*vec2(.0022,.0030)*(.12+d*2.)*w.r;k=mix(u,k,smoothstep(.2,.6,texture2D(m,k).r));
 k.x+=sin(t*1.6+u.x*26.+u.y*9.)*.0028*w.b;vec3 c0=texture2D(i,k).rgb;
 float l=dot(c0,vec3(.33));c0+=c0*w.r*l*(1.-l)*smoothstep(.04,.3,d)*1.3*max(0.,sin(z*19.+t*2.6+u.x*50.)*sin(u.x*80.-t*1.7));
 if(w.g>.02){float a=fract(t*.035),b=fract(a+.5);vec2 v=vec2(.05,.004)*w.g;vec3 s=mix(texture2D(i,u-v*a).rgb,texture2D(i,u-v*b).rgb,abs(2.*a-1.));c0=mix(c0,s,w.g);}
 return c0;}
void main(){vec3 c=S(ia,ma,ca,ha);if(x>0.){vec2 p=q*vec2(r.x/r.y,1.)*3.;float n=N(p+t*.05)*.6+N(p*2.3)*.4;c=mix(c,S(ib,mb,cb,hb),smoothstep(0.,1.,x*1.8-.4+(n-.5)*.8));}
 for(int n=0;n<14;n++){float f=float(n);vec2 b=vec2(H(vec2(f,1.))+.03*sin(t*.5+f*2.),fract(H(f+vec2(9.,2.))+t*.012*(.5+H(vec2(f,3.)))));vec2 v=(q-b)*r;float a=dot(v,v);c+=fl*(.7/(1.+a*.3))*(.5+.5*sin(t*1.3+f*5.))*smoothstep(2500.,0.,a);}
 if(sn>0.){float a=0.;for(int n=0;n<4;n++){float f=float(n),z=7.+f*5.;vec2 p=q*vec2(r.x/r.y,1.)*z;p.y+=t*(1.5-f*.12);p.x+=sin(t*.5+f*2.+p.y*.6)*.35;vec2 i=floor(p),o=vec2(H(i+f),H(i+f+7.))-.5;a+=smoothstep(.13,.02,length(fract(p)-.5-o*.65))*step(.45,H(i+f+3.))*(.85-f*.14);}c=mix(c,vec3(.95,.98,1.),min(a,1.)*sn);}
 if(rn>0.){float a=0.;for(int n=0;n<3;n++){float f=float(n);vec2 p=q*vec2(r.x/r.y*(26.+f*14.),2.4+f*.8);p.x+=q.y*3.;p.y+=t*(4.6+f)+H(vec2(floor(p.x),f))*9.;vec2 i=floor(p),u=fract(p);a+=smoothstep(.09,.0,abs(u.x-.5))*smoothstep(.0,.5,u.y)*smoothstep(.62,.5,u.y)*step(.55,H(i+f*5.));}c=c*(1.-.18*rn)+vec3(.6,.75,.9)*a*.32*rn;}
 gl_FragColor=vec4(c,1.);}`;
// The shot for a Minecraft time of day: 0 night, 1 sunrise or sunset, 2 day.
export const shotFor = t => t < 11500 ? 2 : t < 13200 ? 1 : t < 22800 ? 0 : 1;
// season() gives the theme. world() gives {time, storm} of the real server, or null to cycle through the day.
export async function startScene(cv, season = () => '', world = () => null) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; // the still picture in style.css stays
  const g = cv.getContext('webgl', {antialias:false, alpha:false, powerPreference:'low-power'}); if (!g) return;
  const p = g.createProgram();
  for (const [t, s] of [[g.VERTEX_SHADER,'attribute vec2 a;varying vec2 q;void main(){q=a*.5+.5;gl_Position=vec4(a,0.,1.);}'],[g.FRAGMENT_SHADER,FRAG]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); }
  g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return; g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['ia','ma','ib','mb','ca','cb','r','t','x','ha','hb','fl','sn','rn']) U[n] = g.getUniformLocation(p, n);
  ['ia','ma','ib','mb'].forEach((n, i) => g.uniform1i(U[n], i));
  const tex = async f => {
    const res = await fetch(f); if (!res.ok) throw new Error(f); const b = await createImageBitmap(await res.blob()), t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, b);
    for (const [k, v] of [[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MIN_FILTER,g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    return {t, w:b.width, h:b.height};
  };
  const load = async s => { [s.i, s.m] = await Promise.all([tex(`/bg/${s.n}.jpg`), tex(`/bg/${s.n}-m.jpg`)]); s.ok = true; };
  await load(SHOTS[0]); (async () => { await load(SHOTS[1]); await load(SHOTS[2]); })().catch(() => {});
  const t0 = performance.now(); let last = 0, on = false, cur = 0, since = 0, to = -1, wet = 0, sharp = 1.35, gap = 32, slow = 0, count = 0;
  const cover = (s, W, H, t) => { const z = 1.05 + .02 * Math.sin(t * .11), k = Math.max(W / s.i.w, H / s.i.h) * z, x = W / (s.i.w * k), y = H / (s.i.h * k); return [x, y, (1 - x) * Math.min(1, Math.max(0, s.fx + .04 * Math.sin(t * .07))), (1 - y) * .5]; };
  const bind = (s, n) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, s.i.t); g.activeTexture(g.TEXTURE1 + n); g.bindTexture(g.TEXTURE_2D, s.m.t); };
  const tick = now => {
    if (document.hidden) { on = false; return; } requestAnimationFrame(tick); if (now - last < gap) return;
    slow += (Math.min(400, now - last) - gap - slow) * .08; last = now; // on a slow phone: fewer pixels first, then fewer pictures
    if (++count > 60 && slow > 24) { count = 0; slow = 0; if (sharp > .6) sharp *= .7; else gap = 100; }
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(sharp, devicePixelRatio || 1), t = (now - t0) / 1000; if (!W) return;
    if (cv.width !== (W * d | 0) || cv.height !== (H * d | 0)) { cv.width = W * d; cv.height = H * d; g.viewport(0, 0, cv.width, cv.height); }
    const live = world(), want = live ? shotFor(live.time) : (cur + 1) % 3; // a fade that has started is always finished
    if (to < 0 && SHOTS[want].ok && (live ? want !== cur : t - since > HOLD)) { to = want; since = t; }
    let A = SHOTS[cur], B = to < 0 ? A : SHOTS[to], x = to < 0 ? 0 : (t - since) / FADE;
    if (x >= 1) { cur = to; to = -1; since = t; A = B = SHOTS[cur]; x = 0; }
    bind(A, 0); bind(B, 2); g.uniform4fv(U.ca, cover(A, W, H, t)); g.uniform4fv(U.cb, cover(B, W, H, t)); g.uniform1f(U.ha, A.h); g.uniform1f(U.hb, B.h);
    g.uniform3fv(U.fl, A.f.map((v, i) => v + (B.f[i] - v) * x)); { const w = season(), r = live ? live.storm : w === 'rain'; wet += ((r ? 1 : 0) - wet) * .03; if (wet < .01) wet = 0; g.uniform1f(U.sn, w === 'winter' ? .9 * (1 - wet) : 0); g.uniform1f(U.rn, wet); if (w === 'eid') g.uniform3f(U.fl, 1.4, 1, .4); if (w === 'halloween') g.uniform3f(U.fl, 1.5, .6, .15); } g.uniform2f(U.r, W, H); g.uniform1f(U.t, t % 3600); g.uniform1f(U.x, x); g.drawArrays(g.TRIANGLES, 0, 3); cv.classList.add('on');
  };
  const wake = () => { if (!on && !document.hidden) { on = true; requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', wake); wake();
}
