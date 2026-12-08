// The film, as a pure function of time. Every cut lands on the music's grid: B(n) is beat n at
// 130 BPM, the drop is beat 8, and the final hit is beat 40.

const RING = 108, BUB = 30, HUB = 26, HOVER = 35.5;
const dir = a => [Math.cos(a), Math.sin(a)];
const slotA = (i, n = 8) => -Math.PI/2 + i*TAU/n;
const kick = (x, freq = 16, decay = 6) => x > 0 ? Math.exp(-decay*x)*Math.sin(freq*x) : 0;
const pulse = (x, decay = 9, rise = 60) => x > 0 ? Math.exp(-decay*x)*(1-Math.exp(-rise*x)) : 0;
const L = Math.log;
const GLYPH = [0.10, 0.10, 0.12];

const ICONS_A = ['rectangle.3.group', 'music.note', 'speaker.wave.2.fill', 'switch.2', 'camera.viewfinder', 'slider.horizontal.3', 'rectangle.on.rectangle', 'macwindow'];
const ICONS_CYCLE = ['playpause.fill', 'camera.viewfinder', 'moon.fill', 'lock.fill', 'magnifyingglass', 'scissors', 'terminal.fill', 'eyedropper'];
const ICONS_WALL = ['music.note', 'folder.fill', 'safari', 'sun.max.fill', 'mic.fill', 'keyboard', 'command', 'bolt.fill', 'cup.and.saucer.fill', 'circle.lefthalf.filled', 'display', 'printer', 'clock', 'eye', 'sparkles', 'paintpalette.fill', 'star.fill', 'heart.fill', 'bell.fill', 'wifi', 'headphones', 'camera.fill', 'arrow.clockwise', 'pencil', 'globe', 'house.fill', 'gearshape.fill', 'envelope.fill', 'calendar', 'photo', 'map.fill', 'message.fill', 'play.fill', 'square.grid.2x2.fill', 'computermouse.fill', 'trash.fill', 'power', 'doc.on.doc', 'speaker.wave.2.fill', 'macwindow', 'rectangle.3.group', 'switch.2', 'slider.horizontal.3', 'forward.fill', 'backward.fill', 'mic.slash.fill', 'speaker.slash.fill', 'paintbrush.fill', 'textformat', 'airplayaudio', 'hifispeaker.fill', 'battery.100', 'lightbulb.fill', 'flashlight.on.fill', 'doc.fill', 'arrow.down.circle.fill', 'link', 'timer', 'note.text', 'chevron.left.forwardslash.chevron.right', 'inset.filled.lefthalf.rectangle', 'inset.filled.righthalf.rectangle', 'minus.rectangle', 'checkmark', 'rectangle.on.rectangle', 'pause.fill', 'app.fill', 'plus', 'lock.fill', 'moon.fill', 'scissors', 'magnifyingglass'];
const ICONS_FOLDER = ['speaker.slash.fill', 'mic.slash.fill', 'hifispeaker.fill', 'moon.fill', 'circle.lefthalf.filled', 'cup.and.saucer.fill'];

function makeTextures(eng) {
  // The pointer, drawn large so it holds up in the close shots. Tip at (30, 30) of 320 x 480.
  const c = document.createElement('canvas'); c.width = 320; c.height = 480;
  const g = c.getContext('2d'), s = 20, pts = [[0,0],[0,17.2],[4.1,13.5],[7.0,20.1],[9.7,18.9],[6.9,12.5],[12.3,12.5]];
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(30+x*s, 30+y*s) : g.moveTo(30+x*s, 30+y*s)); g.closePath(); };
  g.lineJoin = 'round';
  g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 22; g.shadowOffsetY = 9; path(); g.strokeStyle = '#fff'; g.lineWidth = 2.5*s; g.stroke(); g.restore();
  path(); g.strokeStyle = '#fff'; g.lineWidth = 2.5*s; g.stroke();
  path(); g.fillStyle = '#0c0c0e'; g.fill();
  eng.addTexture('cursor', c, true);
}

function cursor(f, x, y, opts = {}) {
  const h = clamp(100/f.cam.zoom, 15, 64)*(opts.s === undefined ? 1 : opts.s), w = h*320/480;
  if ((opts.alpha === undefined ? 1 : opts.alpha) <= 0.001) return;
  f.sprite('cursor', x + (0.5-30/320)*w, y + (0.5-30/480)*h, w, h, { rgba: true, alpha: opts.alpha === undefined ? 1 : opts.alpha });
}
// The lagging half of a bubble. It only has weight while it trails, so a bubble at rest keeps its
// true radius and doesn't reach for its neighbors.
const tail = (x, y, xt, yt, r, color, extra = {}) => ({ x: xt, y: yt, hw: r*0.72, hh: r*0.72, color, ...extra, weight: clamp(Math.hypot(x-xt, y-yt)/7)*(extra.weight === undefined ? 1 : extra.weight) });
const disc = (f, x, y, r, color, alpha = 1) => f.ring(x, y, r/2, r, { color, alpha });
function ripple(f, x, y, t, t0, r0, grow = 95, dur = 0.55, color = C.white, a = 0.5) {
  const u = (t-t0)/dur; if (u <= 0 || u >= 1) return;
  f.ring(x, y, r0 + grow*E.outCubic(u), 2.4*(1-0.6*u), { color, alpha: a*(1-u)*(1-u) });
}
// One glyph of an atlas centered on cx.
function glyphAt(f, id, gi, cx, baseline, em, opts = {}) {
  const m = MANIFEST.texts[id], g = m.glyphs[gi], s = em/m.size;
  f.text(id, cx - (g.x + g.adv/2)*s, baseline, em, { align: 0, glyphs: [gi], ...opts });
}

// ---------------------------------------------------------------- shot 1: Press. / the ring / Flick.
function s1(f, t) {
  const tC = B(4), tD = B(8), tF = B(12), tS = B(14), tE = B(16);
  const travel = seg(t, -0.3, tC+0.1, E.inOutCubic);
  const lz = t < tC ? lerp(L(2.05), L(2.3), travel)
    : t < tD ? lerp(L(2.3), L(7.0), seg(t, tC, tD, E.inCubic))
    : tr(t, L(7.0), [tD, L(3.1), 170, 21], [tF, L(2.6), 130, 20]) + 0.07*seg(t, tD+0.3, tF)*(1-spring(t-tF, 130, 20)) + (L(5.0)-L(2.6))*seg(t, tS, tE, E.inOutCubic);
  const cx = t < tD ? lerp(lerp(-640, -150, travel), 0, seg(t, tC+0.1, tC+0.86*(tD-tC), E.inOutQuad))
    : tr(t, 0, [tF, 132, 150, 22]) + (108-132)*seg(t, tS, tE, E.inOutCubic);
  const cy = t < tD ? lerp(lerp(-100, -62, travel), 0, seg(t, tC+0.1, tC+0.86*(tD-tC), E.inOutQuad)) : 0;
  const rot = t < tD ? 0.11*seg(t, tC, tD, E.inCubic) : tr(t, 0.11, [tD, -0.035, 170, 21], [tF, 0, 130, 20]) + 0.035*seg(t, tD+0.3, tF)*(1-spring(t-tF, 130, 20));
  f.cam = { x: cx, y: cy, zoom: Math.exp(lz), rot };
  f.bg.glow = 0.22; f.bg.lift = 0.8; f.bg.px = cx*0.0004; f.bg.py = cy*0.0004;

  // "Press" with the period left out: the droplet the click makes is the period.
  if (t < tD+0.32) {
    f.text('press', -845.3, 23.4, 326, { align: 0, glyphs: [0,1,2,3,4], color: C.white, each: i => {
      const d = -0.22 + i*0.055, p = spring(t-d, 190, 19);
      const u = seg(t, tD, tD+0.3, E.outCubic);
      return { dy: (1-p)*120, dx: -15*kick(t-tC-(4-i)*0.035) - 700*u*(1+0.15*(4-i)), s: 0.84+0.16*p,
        alpha: seg(t, d, d+0.16)*(1-seg(t, tD, tD+0.13)) };
    } });
  }

  // the hub: born on the click, charged on each beat, then a label pill while a bubble is hovered
  const tH = tF+0.13;
  let hubR = tr(t, 0, [tC, 26, 600, 21], [B(7.5), 19.5, 500, 34], [tD, 22.5, 900, 40], [tD+0.12, 26, 400, 22]) + 2.4*(pulse(t-B(5)) + pulse(t-B(6)) + pulse(t-B(7)));
  const pill = spring(t-tH, 400, 26), gone = 1-seg(t, tS, tS+0.22, E.inCubic);
  const blobs = [{ x: 0, y: 0, hw: (hubR + (34.8-26)*pill)*gone, hh: (hubR + (16-26)*pill)*gone, color: C.white }];
  const icons = [];
  for (let i = 0; i < 8; i++) {
    const t0 = tD + 0.022*i, a = slotA(i), d = dir(a), sel = i === 2;
    const at = tt => {
      let p = spring(tt-t0, 340, 22);
      if (!sel) p *= 1 - spring(tt-tS-0.012*((i+6)%8), 700, 50);
      const wob = seg(tt, t0+0.5, t0+1.1);
      return [d[0]*RING*p + 1.5*wob*Math.sin(tt*1.9+i*1.3), d[1]*RING*p + 1.5*wob*Math.cos(tt*1.6+i*2.1)];
    };
    let r = BUB*spring(t-t0, 300, 25) + 3.2*pulse(t-(B(9.5)+i*BEAT/4), 10), tint = 0, alpha = 1;
    if (sel) { r += 5.5*spring(t-tH, 520, 25) + 6*spring(t-tS, 500, 21); tint = spring(t-tH, 700, 53); alpha = 1-seg(t, tS+0.25, tS+0.55); }
    else r *= 1-seg(t, tS, tS+0.2, E.inQuad);
    const p = at(t), pt = at(t-0.034), color = mix3(C.white, C.yellow, tint);
    blobs.push({ x: p[0], y: p[1], hw: r, hh: r, color, alpha }, tail(p[0], p[1], pt[0], pt[1], r, color, { alpha }));
    const pi = at(t-0.012), ia = seg(t, t0+0.06, t0+0.2)*(sel ? 1 : 1-seg(t, tS, tS+0.12));
    icons.push({ name: ICONS_A[i], x: pi[0], y: pi[1], size: (sel ? lerp(27, 30, seg(t, tS, tE)) : 27)*spring(t-t0-0.05, 400, 24)*(sel ? 1+0.18*spring(t-tH, 520, 25) : 1), alpha: ia*(sel ? 1 : 0.85) });
  }
  // a strand of goo follows the pointer across the gap
  const uf = seg(t-0.035, tF, tF+0.2, E.outQuart), sr = 11*win(t, tF, tF+0.05, tF+0.14, tF+0.36);
  blobs.push({ x: 108*uf, y: 0, hw: sr, hh: sr, color: C.white });
  f.goo('light', blobs);
  for (const ic of icons) f.icon(ic.name, ic.x, ic.y, ic.size, { color: GLYPH, alpha: ic.alpha });
  f.text('l_volume', 0, 4.7, 13, { color: GLYPH, alpha: seg(t, tH+0.08, tH+0.2)*(1-seg(t, tS, tS+0.1)) });

  ripple(f, 0, 0, t, tC, 26);
  ripple(f, 108, 0, t, tS, 40, 80, 0.45, C.white, 0.6);

  // "Flick." thrown in from the side the pointer moves toward
  if (t > tF && t < tS+0.5) {
    f.text('flick', 178, 46, 130, { align: 0, color: C.white, each: i => {
      const ts = tF+0.03+0.032*i, p = spring(t-ts, 250, 21), te = tS+0.022*(5-i), o = seg(t, te, te+0.28, E.inCubic);
      return { dx: (1-p)*360 + 520*o, skew: -0.5*clamp(1-p, -0.3, 1)*(1-seg(t, ts+0.25, ts+0.5)) - 0.4*o, alpha: seg(t, ts, ts+0.07)*(1-seg(t, te+0.1, te+0.28)) };
    } });
  }

  // the pointer
  const ue = seg(t, 0.05, 1.5, E.inOutCubic);
  let px = lerp(-330, 5, ue) + 30*Math.sin(Math.PI*ue), py = lerp(190, 7, ue) + 36*Math.sin(Math.PI*ue);
  const u2 = seg(t, tF, tF+0.2, E.outQuart);
  px += (108+7-5)*u2 - 5*win(t, tF-0.12, tF-0.02, tF, tF+0.08); py += (9-7)*u2 - 9*Math.sin(Math.PI*u2);
  const press = 1 - 0.14*win(t, tC-0.05, tC, tC+0.03, tC+0.17) - 0.14*win(t, tS-0.05, tS, tS+0.03, tS+0.17);
  cursor(f, px, py, { s: press, alpha: seg(t, 0.05, 0.25)*(1-seg(t, tS+0.12, tS+0.3)) });

  // the chosen bubble opens into the yellow field
  if (t > tS+0.1) f.bg.iris = { x: 108, y: 0, r: 34*(1 + 7.2*E.inCubic(seg(t, tS+0.1, tE-0.01))), mode: 1 };
}

// ---------------------------------------------------------------- shot 3: volume, then windows
function miniWheel(f, ax, ay, t, tOpen, tHover, hover, tClose) {
  if (t < tOpen || t > tClose+0.4) return;
  const k = 0.2, blobs = [], out = 1-spring(t-tClose, 900, 60);
  blobs.push({ x: ax, y: ay, hw: HUB*k*spring(t-tOpen, 700, 34)*out, hh: HUB*k*spring(t-tOpen, 700, 34)*out, color: C.ink });
  for (let i = 0; i < 8; i++) {
    const d = dir(slotA(i)), p = spring(t-tOpen-0.007*i, 700, 36)*out, h = i === hover ? spring(t-tHover, 700, 40) : 0;
    const r = BUB*k*(1+0.22*h)*spring(t-tOpen-0.007*i, 600, 34)*(1-seg(t, tClose, tClose+0.15));
    blobs.push({ x: ax+d[0]*RING*k*p, y: ay+d[1]*RING*k*p, hw: r, hh: r, color: mix3(C.ink, C.yellow, h) });
  }
  f.goo({ ...GOO_STYLES.dark, unit: k, shadowAlpha: 0.35 }, blobs);
}

function s3(f, t) {
  const t0 = B(16), tW = B(20), tX = B(23.35), tE = B(24);
  const lz = tr(t, L(5.0), [t0, L(3.45), 150, 20], [tW, L(3.0), 140, 22]) + (L(5.5)-L(3.0))*seg(t, tX, tE, E.inOutCubic);
  f.cam = { x: tr(t, 108, [t0, 226, 150, 21], [tW, 203, 140, 22]), y: 0, zoom: Math.exp(lz), rot: tr(t, 0, [t0, -0.05, 120, 20], [tW, 0, 140, 22]) };
  f.bg.mix = 1; f.bg.px = 0.02*(t-t0); f.bg.py = -0.012*(t-t0);

  const m = spring(t-tW, 300, 25), grow = spring(t-t0, 520, 27), tall = spring(t-t0-0.04, 300, 23);
  const ex = 1 + 11*E.inCubic(seg(t, tX, tE));
  const frac = tr(t, 0, [t0+0.06, 0.30, 380, 22], [B(17), 0.5, 420, 21], [B(18), 0.7, 420, 21], [B(19), 0.9, 420, 21]);
  const bump = pulse(t-B(17)) + pulse(t-B(18)) + pulse(t-B(19));
  const hw = lerp(36*grow, 232, m), hh = lerp(36*grow + 82*tall + 3*bump, 146, m), corner = lerp(36, 24, m), bx = lerp(108, 203, m);
  f.goo('dark', [{ x: bx, y: 0, hw: hw*ex, hh: hh*ex, r: corner*ex, color: C.ink }]);

  // the level, which becomes the first window
  const ihw = Math.max(hw-4, 0), ihh = Math.max(hh-4, 0), level = ihh*(1-2*frac) - 500*m;
  const e = spring(t-tX, 320, 30), snap1 = spring(t-B(22), 380, 25);
  const w1 = { x: lerp(bx + (-113)*snap1, 203, e), y: 0, hw: lerp(lerp(lerp(ihw, 100, m), 107, snap1), 40, e), hh: lerp(lerp(lerp(ihh, 70, m), 134, snap1), 40, e) };
  w1.r = lerp(lerp(Math.max(corner-4, 0), 12, m), 40, e);
  const winStyle = { ...GOO_STYLES.light, reach: lerp(4, 13, e), unit: 0.6, fall: 0, shadowAlpha: 0.3 };
  f.goo(winStyle, [{ ...w1, color: C.white, clip: [0, -1, -level] }]);
  const pop2 = spring(t-B(22.5), 500, 27), snap2 = spring(t-B(23), 380, 25);
  const w2 = { x: lerp(lerp(241, 203+113, snap2), 203, e), y: lerp(8*(1-snap2), 0, e), hw: lerp(lerp(88*pop2, 107, snap2), 40, e), hh: lerp(lerp(60*pop2, 134, snap2), 40, e) };
  w2.r = lerp(12, 40, e);
  if (t > B(22.5)) f.goo(winStyle, [{ ...w2, color: mix3([0.80,0.815,0.86], C.white, e), weight: 1-seg(t, tX+0.25, tE-0.01) }]);
  for (const [w, a, c] of [[w1, m*(1-seg(t, tX, tX+0.1)), [0.74,0.75,0.79]], [w2, seg(t, B(22.5)+0.08, B(22.5)+0.2)*(1-seg(t, tX, tX+0.1)), [0.60,0.62,0.67]]])
    for (let i = 0; i < 3; i++) disc(f, w.x-w.hw+11+7.5*i, w.y-w.hh+11, 2.4, c, a);

  // speaker glyph riding the bottom of the level
  const iy = lerp(0, ihh-30, spring(t-t0-0.02, 300, 24));
  f.icon(frac > 0.62 ? 'speaker.wave.3.fill' : 'speaker.wave.2.fill', 108, iy, 30*(1+0.1*bump), { color: GLYPH, alpha: 1-seg(t, tW-0.03, tW+0.08) });

  // the number, rolling like an odometer
  if (t < tW+0.5) {
    const D = MANIFEST.texts.digits, em = 142, cell = 0.60*em, roll = 0.82*em, vv = clamp(100*frac, 0, 99.99);
    const places = [Math.floor(vv/10) + E.inOutCubic(clamp(vv%10 - 9)), vv];
    places.forEach((v, i) => {
      const te = t0+0.10+0.045*i, pin = spring(t-te, 300, 22), xo = seg(t, tW-0.03+0.03*i, tW+0.2+0.03*i, E.inCubic);
      const cxp = 196 + cell*(i+0.5), base = 50 + (1-pin)*130 + 170*xo, al = seg(t, te, te+0.12)*(1-xo), fr = E.inOutCubic(clamp(((v - Math.floor(v))-0.3)/0.4)), d0 = Math.floor(v) % 10;
      const sc = 1 + 0.07*bump;
      glyphAt(f, 'digits', d0, cxp, base - fr*roll, em*sc, { color: C.ink, alpha: al*(1-fr) });
      if (fr > 0.001) glyphAt(f, 'digits', (d0+1) % 10, cxp, base + (1-fr)*roll, em*sc, { color: C.ink, alpha: al*fr });
    });
    const te = t0+0.19, pin = spring(t-te, 300, 22), xo = seg(t, tW+0.03, tW+0.26, E.inCubic);
    glyphAt(f, 'digits', 10, 196 + cell*2 + 0.47*em, 50 + (1-pin)*130 + 170*xo, em, { color: C.ink, alpha: 0.42*seg(t, te, te+0.12)*(1-xo) });
  }

  miniWheel(f, 203, 0, t, B(21), B(21.5)+0.06, 6, B(22));
  miniWheel(f, 241, 8, t, B(22.5), B(22.75)+0.05, 2, B(23));

  // the pointer: nudges the level up on each beat, then flicks each window into place
  const lv = Math.max(level, -ihh);
  let px = kf(t, [tW, 108+38], [tW+0.3, 203+3, E.inOutCubic], [B(21.5), 203+3], [B(21.5)+0.12, 203-19, E.outQuart], [B(22)+0.05, 203-19], [B(22.5), 241+3, E.inOutCubic], [B(22.75), 241+3], [B(22.75)+0.12, 241+22, E.outQuart]);
  let py = kf(t, [tW, lv+3], [tW+0.3, 4, E.inOutCubic], [B(22)+0.05, 4], [B(22.5), 12, E.inOutCubic]);
  if (t < tW) { px = 108+38; py = lv+3; }
  const press = 1 - 0.14*(win(t, B(22)-0.05, B(22), B(22)+0.03, B(22)+0.16) + win(t, B(23)-0.05, B(23), B(23)+0.03, B(23)+0.16));
  cursor(f, px, py, { s: press, alpha: seg(t, t0+0.22, t0+0.4)*(1-seg(t, tX-0.05, tX+0.1)) });
}

// ---------------------------------------------------------------- shot 4: every action
const WALL = (() => {
  const S = 92, cells = [];
  for (let r = -4; r <= 4; r++) for (let q = -9; q <= 9; q++) {
    const x = S*(q + r/2), y = S*0.8660254*r;
    if (Math.abs(x) > 570 || Math.abs(y) > 330) continue;
    cells.push({ x, y, d: Math.hypot(x, y), n: Math.max(Math.abs(q), Math.abs(r), Math.abs(q+r)), seed: hash(q*31.7 + r*57.3) });
  }
  cells.sort((a, b) => a.d - b.d);
  cells.forEach((c, i) => { c.icon = ICONS_WALL[(i*7+3) % ICONS_WALL.length]; });
  return cells;
})();
const WALL_MAX = Math.max(...WALL.map(c => c.d));

function s4(f, t) {
  const t0 = B(24), tV = B(28), tI = B(30), tE = B(32), Qx = 203;
  const steps = []; for (let j = 1; j <= 8; j++) steps.push([t0 + j*BEAT/2, L(5.5) + (L(2.6)-L(5.5))*j/8, 520, 38]);
  const lz = tr(t, L(5.5), ...steps) + (L(2.4)-L(2.6))*seg(t, tV, tI) + (L(2.9)-L(2.4))*seg(t, tI, tE, E.inOutCubic);
  f.cam = { x: Qx + 14*seg(t, tV, tI, E.inOutQuad)*(1-seg(t, tI, tE, E.inOutCubic)), y: 0, zoom: Math.exp(lz), rot: 0.075*win(t, t0, tV, tI, tE, E.inOutQuad, E.inOutQuad) };
  f.bg.glow = 0.2; f.bg.lift = 0.9;
  if (t < t0+0.3) f.goo('flat', [{ x: Qx, y: 0, hw: 5000, hh: 5000, r: 200, color: C.ink }], { alpha: 1-seg(t, t0, t0+0.3) });

  const J = [0, 1, 2, 4, 6, 7.4, 8.4, 9.2, 10];
  const blobs = [], icons = [];
  const fade = 1-seg(t, tI, tI+0.16);
  let flash = 0, swapPulse = 0;
  for (let j = 0; j < 8; j++) { const x = t-(t0+j*BEAT/2); flash = Math.max(flash, x > 0 ? Math.exp(-7*x) : 0); swapPulse += pulse(x, 11); }
  WALL.forEach((c, i) => {
    const wave = pulse(t-(tV+c.d/1300), 10, 50) + pulse(t-(B(29)+c.d/1300), 10, 50);
    const st = tI + 0.25*(1-c.d/WALL_MAX), imp = 1-E.inCubic(seg(t, st, st+0.5));
    if (i === 0) {
      const r = tr(t, 40, [t0+BEAT, 30, 200, 22], [B(31.5), 26, 300, 26]) + 3*swapPulse + 4.5*wave;
      blobs.push({ x: Qx, y: 0, hw: r, hh: r, color: mix3(C.white, C.yellow, clamp(0.9*flash + 1.1*wave)) });
      ICONS_CYCLE.forEach((name, j) => {
        const ts = t0 + j*BEAT/2, x = t-ts; if (x < 0) return;
        const next = j < 7 ? seg(t, ts+BEAT/2, ts+BEAT/2+0.085, E.inQuad) : 0;
        if (next >= 1) return;
        icons.push({ name, x: Qx, y: (1-spring(x, 520, 27))*20 - 20*next, size: r*0.9, alpha: seg(x, 0, 0.05)*(1-next)*fade });
      });
      return;
    }
    const a = t0 + J[c.n]*BEAT/2 + 0.05*c.seed;
    if (t < a) return;
    const p = lerp((c.n-1)/c.n, 1, spring(t-a, 300, 23))*imp;
    const r = (BUB*spring(t-a, 360, 26) + 4.5*wave)*lerp(0.5, 1, imp);
    blobs.push({ x: Qx + c.x*p, y: c.y*p, hw: r, hh: r, color: mix3(C.white, C.yellow, clamp(1.25*wave)), weight: 1-seg(t, B(31.0), B(31.7), E.inOutQuad) });
    icons.push({ name: c.icon, x: Qx + c.x*p, y: c.y*p, size: 27*spring(t-a-0.05, 400, 24)*(1+0.15*wave), alpha: 0.85*seg(t, a+0.07, a+0.2)*fade });
  });
  f.goo('light', blobs);
  for (const ic of icons) f.icon(ic.name, ic.x, ic.y, ic.size, { color: GLYPH, alpha: ic.alpha });
}

// ---------------------------------------------------------------- shot 5: Make it yours.
const R5 = [203, 0], FA = Math.PI/4, F5 = [R5[0] + RING*Math.cos(FA), R5[1] + RING*Math.sin(FA)];
function cam5(t) {
  const t0 = B(32), tO = B(37), tK = B(38.5);
  return {
    x: tr(t, R5[0], [t0, R5[0]-165, 140, 20], [tO, F5[0]-16, 150, 22], [tK, F5[0], 170, 25]),
    y: tr(t, R5[1], [tO, F5[1]-16, 150, 22], [tK, F5[1], 170, 25]),
    zoom: Math.exp(tr(t, L(2.9), [t0, L(2.4), 140, 20], [tO, L(3.0), 150, 22], [tK, L(6.2), 90, 17])), rot: 0,
  };
}
function s5(f, t) {
  const t0 = B(32), tO = B(37), tK = B(38.5), tE = B(40);
  f.cam = cam5(t); f.bg.glow = 0.25; f.bg.lift = 0.9; f.bg.px = (f.cam.x-203)*0.0004;

  // two lines, set left of the ring
  const tx = R5[0]-540, em = 118, m = MANIFEST.texts.yours, s = em/m.size;
  const line = (glyphs, base, start) => f.text('yours', tx - m.glyphs[glyphs[0]].x*s - (24/420)*em*(glyphs[0] === 0 ? 1 : 0.3), base, em, { align: 0, glyphs, color: C.white, each: i => {
    const ts = start + 0.03*i, p = spring(t-ts, 230, 20), te = B(36.55) + 0.014*i, o = seg(t, te, te+0.26, E.inCubic);
    return { dy: (1-p)*70, dx: -260*o, s: 0.86+0.14*p, alpha: seg(t, ts, ts+0.1)*(1-seg(t, te+0.08, te+0.26)) };
  } });
  if (t < B(37.3)) { line([0,1,2,3,4,5,6], -22, t0+0.04); line([8,9,10,11,12,13], 104, B(33)); }

  const open = spring(t-tO, 300, 28), close = spring(t-tK, 700, 52), mini = open;
  const custom = [null, { t: B(33), color: C.yellow, icon: 'star.fill' }, null, null, { t: B(33.5), color: C.coral, icon: 'heart.fill' }, null, { t: B(34), color: C.blue, icon: 'bolt.fill' }, null];
  const Mx = F5[0] - 85*Math.cos(FA), My = F5[1] - 85*Math.sin(FA);
  const toMini = (x, y) => [lerp(x, Mx + (x-R5[0])*0.38, mini), lerp(y, My + (y-R5[1])*0.38, mini)];
  const toHub = (x, y) => [lerp(x, F5[0], close), lerp(y, F5[1], close)];
  const blobs = [], icons = [];
  const miniK = lerp(1, 0.38*0.6, mini), miniA = lerp(1, 0.6, mini)*(1-seg(t, tK+0.05, tK+0.3));
  const fadeMini = 1-seg(t, tK+0.1, tK+0.35);
  { // the parent hub
    const hr = tr(t, 26, [t0, 21, 900, 40], [t0+0.1, 26, 400, 22]);
    const [x, y] = toHub(...toMini(R5[0], R5[1]));
    blobs.push({ x, y, hw: hr*lerp(1, 0.38*0.75, mini), hh: hr*lerp(1, 0.38*0.75, mini), color: C.white, alpha: miniA, weight: fadeMini });
  }
  // the drag: bubble 0 is lifted and carried a quarter turn; the two it passes slide back a slot
  const tG = B(35), tDrop = B(36), ud = seg(t, tG+0.06, tDrop-0.06, E.inOutCubic), held = win(t, tG, tG+0.08, tDrop, tDrop+0.1);
  for (let i = 0; i < 8; i++) {
    const tb = t0 + 0.018*i;
    const at = tt => {
      const p = spring(tt-tb, 340, 22);
      let a = slotA(i), rad = RING*p;
      if (i === 0) {
        const udt = seg(tt, tG+0.06, tDrop-0.06, E.inOutCubic);
        a = slotA(0) + udt*(TAU/4); rad = RING*p + 26*Math.sin(Math.PI*udt)*seg(tt, tG, tG+0.1) ;
      } else if (i === 1) a = slotA(1) - (TAU/8)*spring(tt-(tG+0.42*(tDrop-tG)), 260, 24);
      else if (i === 2) a = slotA(2) - (TAU/8)*spring(tt-(tG+0.72*(tDrop-tG)), 260, 24);
      const wob = seg(tt, tb+0.5, tb+1.1)*(1-mini);
      return [R5[0] + Math.cos(a)*rad + 1.5*wob*Math.sin(tt*1.9+i*1.3), R5[1] + Math.sin(a)*rad + 1.5*wob*Math.cos(tt*1.6+i*2.1)];
    };
    const c = custom[i], tint = c ? spring(t-c.t, 700, 53) : 0, color = c ? mix3(C.white, c.color, tint) : C.white;
    let r = BUB*spring(t-tb, 300, 25) + (c ? 6*pulse(t-c.t, 8) : 0) + (i === 0 ? 4*held + 5*pulse(t-tDrop, 9) : 0);
    const isFolder = i === 3;
    let [x, y] = at(t), [xt, yt] = at(t-0.034);
    if (isFolder) {
      // the folder bubble becomes the hub of its own ring
      r = lerp(r + 5.5*win(t, B(36.5), B(36.6), tO, tO+0.1), HUB, open);
      r = tr(t, r, [B(39.45), r-6.5, 500, 34]);
      blobs.push({ x, y, hw: r, hh: r, color: mix3(C.white, C.yellow, win(t, B(36.5), B(36.62), tO, tO+0.12)) });
      icons.push({ name: ICONS_A[3], x, y, size: 27*spring(t-tb-0.05, 400, 24), alpha: 0.85*seg(t, tb+0.06, tb+0.2)*(1-seg(t, tO, tO+0.1)) });
      continue;
    }
    [x, y] = toHub(...toMini(x, y)); [xt, yt] = toHub(...toMini(xt, yt));
    blobs.push({ x, y, hw: r*miniK, hh: r*miniK, color, alpha: miniA, weight: fadeMini }, tail(x, y, xt, yt, r*miniK, color, { alpha: miniA, weight: fadeMini }));
    const [ix, iy] = toMini(...at(t-0.012)), base = 27*spring(t-tb-0.05, 400, 24), ia = 0.85*seg(t, tb+0.06, tb+0.2)*(1-seg(t, tO, tO+0.1));
    if (c) {
      const sw = seg(t, c.t-0.02, c.t+0.1);
      if (sw < 1) icons.push({ name: ICONS_A[i], x: ix, y: iy, size: base*(1-0.4*sw), alpha: ia*(1-sw) });
      icons.push({ name: c.icon, x: ix, y: iy, size: base*spring(t-c.t, 520, 22), alpha: ia*seg(t, c.t, c.t+0.06) });
    } else icons.push({ name: ICONS_A[i], x: ix, y: iy, size: base*(1+0.12*(i === 0 ? held : 0)), alpha: ia });
  }
  // the folder's place in the small ring, and its own bubbles fanned around it
  if (t > tO) {
    const [x, y] = toHub(Mx + RING*0.38*Math.cos(FA), My + RING*0.38*Math.sin(FA)), rr = BUB*0.38*0.6*open;
    blobs.push({ x, y, hw: rr, hh: rr, color: C.white, alpha: 1-seg(t, tK+0.05, tK+0.3), weight: fadeMini });
    for (let j = 0; j < 6; j++) {
      const a = FA + (-122 + 244*j/5)*Math.PI/180, tb = tO + 0.02*j;
      const at = tt => { const p = spring(tt-tb, 340, 22)*(1-spring(tt-tK-0.01*j, 700, 50)); return [F5[0] + Math.cos(a)*RING*p, F5[1] + Math.sin(a)*RING*p]; };
      const r = BUB*spring(t-tb, 300, 25)*(1-seg(t, tK, tK+0.2, E.inQuad)), [x2, y2] = at(t), [xt, yt] = at(t-0.034), [ix, iy] = at(t-0.012);
      blobs.push({ x: x2, y: y2, hw: r, hh: r, color: C.white }, tail(x2, y2, xt, yt, r, C.white));
      icons.push({ name: ICONS_FOLDER[j], x: ix, y: iy, size: 27*spring(t-tb-0.05, 400, 24), alpha: 0.85*seg(t, tb+0.06, tb+0.2)*(1-seg(t, tK, tK+0.1)) });
    }
  }
  f.goo('light', blobs);
  for (const ic of icons) f.icon(ic.name, ic.x, ic.y, ic.size, { color: GLYPH, alpha: ic.alpha });
  for (const c of custom) if (c) { const i = custom.indexOf(c), d = dir(slotA(i)); ripple(f, R5[0]+d[0]*RING, R5[1]+d[1]*RING, t, c.t, 32, 34, 0.4, c.color, 0.7); }

  // the pointer: in from the corner, carries the bubble, then opens the folder
  const b0 = dir(slotA(0)), aDrag = slotA(0) + ud*(TAU/4), rDrag = RING + 26*Math.sin(Math.PI*ud);
  const uin = seg(t, B(34.1), B(34.95), E.outQuart);
  let px, py;
  if (t < tG+0.06) { px = lerp(R5[0]+230, R5[0]+b0[0]*RING+5, uin) - 30*Math.sin(Math.PI*uin); py = lerp(R5[1]+210, R5[1]+b0[1]*RING+7, uin); }
  else if (t < tDrop) { px = R5[0] + Math.cos(aDrag)*rDrag + 5; py = R5[1] + Math.sin(aDrag)*rDrag + 7; }
  else { const u = seg(t, tDrop+0.04, B(36.55), E.inOutCubic); px = lerp(R5[0]+RING+5, F5[0]+5, u); py = lerp(R5[1]+7, F5[1]+7, u); }
  const press = 1 - 0.12*held - 0.14*win(t, tO-0.05, tO, tO+0.03, tO+0.16);
  cursor(f, px, py, { s: press, alpha: seg(t, B(34.1), B(34.3))*(1-seg(t, tK-0.1, tK+0.08)) });
}

// ---------------------------------------------------------------- shot 6: the mark
function s6(f, t) {
  const t0 = B(40), c0 = cam5(t0), H = F5;
  const k = 105, c = 20.5, slow = 1 + 0.03*seg(t, t0, 20.2);
  f.cam = { x: tr(t, c0.x, [t0, H[0]+301, k, c]), y: tr(t, c0.y, [t0, H[1]+2, k, c]), zoom: Math.exp(tr(t, L(c0.zoom), [t0, L(1.72), k, c]))*slow, rot: 0 };
  f.bg.glow = tr(t, 0.25, [t0, 1.0, 50, 14]); f.bg.lift = 1; f.bg.px = (f.cam.x-203)*0.0004;
  const blobs = [{ x: H[0], y: H[1], hw: tr(t, 19.5, [t0, 26, 500, 20]), hh: tr(t, 19.5, [t0, 26, 500, 20]), color: C.white }];
  for (let i = 0; i < 8; i++) {
    const tb = t0 + 0.016*i, d = dir(slotA(i)), hot = i === 1;
    const at = tt => { const p = spring(tt-tb, 340, 22); return [H[0]+d[0]*RING*p, H[1]+d[1]*RING*p]; };
    const r = (hot ? 34 : BUB)*spring(t-tb, 300, 25), color = hot ? C.yellow : C.white, [x, y] = at(t), [xt, yt] = at(t-0.034);
    blobs.push({ x, y, hw: r, hh: r, color }, tail(x, y, xt, yt, r, color));
    if (hot) {
      // the bridge from the hub, as in the app icon
      const p = spring(t-tb-0.05, 260, 24);
      blobs.push({ x: H[0]+d[0]*RING*0.34*p, y: H[1]+d[1]*RING*0.34*p, hw: 13.5*p, hh: 13.5*p, color: C.white }, { x: H[0]+d[0]*RING*0.56*p, y: H[1]+d[1]*RING*0.56*p, hw: 15*p, hh: 15*p, color: C.yellow });
    }
  }
  f.goo('light', blobs);
  f.text('gooey', H[0]+196, H[1]+40, 190, { align: 0, color: C.white, each: i => {
    const ts = t0+0.07+0.045*i, p = spring(t-ts, 230, 20);
    return { dx: -(1-p)*110, s: 0.55+0.45*p, alpha: seg(t, ts, ts+0.1) };
  } });
  f.text('free', H[0]+200, H[1]+104, 42, { align: 0, color: [0.62,0.63,0.68], alpha: seg(t, t0+0.6, t0+0.95, E.outCubic), each: () => ({ dy: 10*(1-seg(t, t0+0.6, t0+1.0, E.outCubic)) }) });
}

// Stretches where something crosses the frame fast enough to need extra subframes.
const FAST = [[B(8)-0.03, B(8)+0.4, 4], [B(12), B(12)+0.35, 3], [B(14), B(16)+0.3, 3], [B(20), B(20)+0.3, 2], [B(23.3), B(24)+0.1, 3], [B(30), B(32), 2], [B(32), B(32)+0.3, 2], [B(36.5), B(37.4), 2], [B(40), B(40)+0.45, 3]];
function scene(t) {
  const f = new Frame();
  for (const [a, b, m] of FAST) if (t >= a && t <= b) f.blur = m;
  if (t < B(16)) s1(f, t); else if (t < B(24)) s3(f, t); else if (t < B(32)) s4(f, t); else if (t < B(40)) s5(f, t); else s6(f, t);
  return f;
}
