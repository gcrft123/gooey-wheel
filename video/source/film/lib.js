// Timing, easing, closed-form springs, and the frame builder the scene draws into.
const BEAT = 60/129.998;
const B = n => n*BEAT;
const TAU = Math.PI*2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b-a)*t;
const mix3 = (a, b, t) => [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)];
const E = {
  lin: x => x,
  inQuad: x => x*x, outQuad: x => 1-(1-x)*(1-x), inOutQuad: x => x < .5 ? 2*x*x : 1-Math.pow(-2*x+2,2)/2,
  inCubic: x => x*x*x, outCubic: x => 1-Math.pow(1-x,3), inOutCubic: x => x < .5 ? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2,
  inQuart: x => x*x*x*x, outQuart: x => 1-Math.pow(1-x,4), inOutQuart: x => x < .5 ? 8*x*x*x*x : 1-Math.pow(-2*x+2,4)/2,
  inQuint: x => x**5, outQuint: x => 1-Math.pow(1-x,5), inOutQuint: x => x < .5 ? 16*x**5 : 1-Math.pow(-2*x+2,5)/2,
  inExpo: x => x === 0 ? 0 : Math.pow(2,10*x-10), outExpo: x => x === 1 ? 1 : 1-Math.pow(2,-10*x),
  inOutExpo: x => x === 0 ? 0 : x === 1 ? 1 : x < .5 ? Math.pow(2,20*x-10)/2 : (2-Math.pow(2,-20*x+10))/2,
  outBack: x => { const c1 = 1.70158, c3 = c1+1; return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2); },
  inBack: x => { const c1 = 1.70158, c3 = c1+1; return c3*x*x*x-c1*x*x; },
};
// Progress of t through [a, b], eased.
const seg = (t, a, b, e = E.lin) => e(clamp((t-a)/(b-a)));
// A bump that rises over [a, b] and falls over [c, d].
const win = (t, a, b, c, d, e1 = E.outCubic, e2 = E.inCubic) => seg(t, a, b, e1)*(1-seg(t, c, d, e2));
// Step response of a damped spring with unit mass: 0 at t = 0, settling on 1.
function spring(t, k = 300, c = 24) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(k), z = c/(2*w0);
  if (z < 0.9999) { const wd = w0*Math.sqrt(1-z*z); return 1 - Math.exp(-z*w0*t)*(Math.cos(wd*t) + (z*w0/wd)*Math.sin(wd*t)); }
  if (z < 1.0001) return 1 - Math.exp(-w0*t)*(1+w0*t);
  const s = Math.sqrt(z*z-1), r1 = -w0*(z-s), r2 = -w0*(z+s);
  return 1 - (r2*Math.exp(r1*t) - r1*Math.exp(r2*t))/(r2-r1);
}
// A value that springs to each new target: tr(t, v0, [time, value, k, c], ...). Responses add,
// so a target set while the last one is still ringing keeps its momentum.
function tr(t, v0, ...steps) {
  let v = v0, prev = v0;
  for (const [t0, target, k = 300, c = 24] of steps) { v += (target-prev)*spring(t-t0, k, c); prev = target; }
  return v;
}
// Piecewise eased keyframes: kf(t, [t0, v0], [t1, v1, ease], ...).
function kf(t, ...keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) return lerp(keys[i-1][1], keys[i][1], seg(t, keys[i-1][0], keys[i][0], keys[i][2] || E.inOutCubic));
  }
  return keys[keys.length-1][1];
}
const hash = n => { const x = Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };
const hex = h => [parseInt(h.slice(1,3),16)/255, parseInt(h.slice(3,5),16)/255, parseInt(h.slice(5,7),16)/255];

const C = {
  white: [0.985,0.985,0.99], ink: [0.085,0.088,0.105], yellow: hex('#F4C544'), glyph: [0.10,0.10,0.12],
  coral: hex('#FF7A59'), blue: hex('#7C9BFF'), grey: [0.42,0.43,0.48], dim: [0.30,0.31,0.36],
};

class Frame {
  constructor() { this.items = []; this.cam = { x: 0, y: 0, zoom: 1, rot: 0 }; this.bg = { mix: 0, iris: null, glow: 0, px: 0, py: 0, lift: 0 }; }
  goo(style, blobs, opts = {}) { const it = { type: 'goo', style: typeof style === 'string' ? GOO_STYLES[style] : style, blobs, ...opts }; this.items.push(it); return it; }
  sprite(tex, x, y, w, h, opts = {}) { this.items.push({ type: 'sprite', tex, x, y, w, h, ...opts }); }
  ring(x, y, r, width, opts = {}) { this.items.push({ type: 'ring', x, y, r, width, ...opts }); }
  // A symbol centered on (x, y), `size` wide.
  icon(name, x, y, size, opts = {}) { this.sprite('sym_'+name.replace(/\./g,'_'), x, y, size, size, opts); }
  // One line of text, each glyph its own sprite. `em` is the font size in world units; (x, y) is the
  // baseline anchor. `each(i, n, g)` returns per-glyph offsets: { dx, dy, s, sx, sy, rot, alpha, skew, color }.
  text(id, x, y, em, opts = {}) {
    const m = MANIFEST.texts[id], s = em/m.size, glyphs = opts.glyphs ? opts.glyphs.map(i => m.glyphs[i]) : m.glyphs;
    const width = opts.width !== undefined ? opts.width : m.width;
    const x0 = x - width*s*(opts.align === undefined ? 0.5 : opts.align);
    const n = glyphs.length;
    glyphs.forEach((g, i) => {
      const o = opts.each ? (opts.each(i, n, g) || {}) : {};
      const alpha = (opts.alpha === undefined ? 1 : opts.alpha)*(o.alpha === undefined ? 1 : o.alpha);
      if (alpha <= 0.001) return;
      const sx = (o.s === undefined ? 1 : o.s)*(o.sx === undefined ? 1 : o.sx), sy = (o.s === undefined ? 1 : o.s)*(o.sy === undefined ? 1 : o.sy);
      const w = g.cw*s, h = m.texH*s;
      // scale about the glyph's optical center: the middle of its advance, half the cap height up
      const px = x0 + (g.x + g.adv/2)*s, py = y - m.capHeight*s/2;
      const cx0 = x0 + (g.x - m.pad + g.cw/2)*s, cy0 = y - (m.ascent + m.pad)*s + h/2;
      const cx = px + (cx0-px)*sx + (o.dx || 0), cy = py + (cy0-py)*sy + (o.dy || 0);
      this.sprite('txt_'+id, cx, cy, w*sx, h*sy, { rot: o.rot || 0, skew: o.skew || 0, color: o.color || opts.color || C.white, alpha, uv: [g.cx/m.texW, 0, (g.cx+g.cw)/m.texW, 1], screen: opts.screen });
    });
  }
}
Object.assign(window, { BEAT, B, TAU, clamp, lerp, mix3, E, seg, win, spring, tr, kf, hash, hex, C, Frame });
