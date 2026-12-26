import { Rope, LaceGL, smooth, length, rgb } from './lace.js';
import { Soil, Wear, load } from './ground.js';
import { HOLES } from './holes.js';

const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const io = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - t, 3);

const MODELS = [
  { name: 'Reef', price: '$165', text: 'The everyday pair. Open mesh up front, thick foam underneath, suede where your foot rubs.', bg: '#1c6b79', word: '#f3efe4', fg: '#f7f4ea', btn: '#f7f4ea', btnfg: '#0d3a43', lace: '#ff6a13', lacefg: '#2a0f00', sh: '#04222a99', words: ['Leave a', 'mark'], ground: 'Reef on wet sand', look: { amt: 5.2, wet: 0 } },
  { name: 'Clove', price: '$175', text: 'The dark one. Same foam, tighter mesh, and a black upper that hides a bad week.', bg: '#e8452c', word: '#1a0d10', fg: '#1a0d10', btn: '#1a0d10', btnfg: '#fff4ee', lace: '#f4f1ea', lacefg: '#1a0d10', sh: '#5a0c0699', words: ['Get it', 'dirty'], ground: 'Clove in trail mud', look: { amt: 7.5, wet: 1 } },
  { name: 'Hitch', price: '$165', text: 'The light one. Bone suede and soft foam for people who walk more than they run.', bg: '#c6b5ee', word: '#2b1d70', fg: '#1f1553', btn: '#1f1553', btnfg: '#f4f0ff', lace: '#2447e0', lacefg: '#ffffff', sh: '#3d2b8a80', words: ['First', 'tracks'], ground: 'Hitch in fresh snow', look: { amt: 3.6, wet: 0 } }
];
let cur = 0, busy = false;

/* ---------- the shoe and its lace ---------- */
const top_ = $('#top'), gl = new LaceGL($('#laceTop')), grab = $('#grab'); let sheets = [$('#sheetA'), $('#sheetB')];
let W, H, G, st = 'idle', u = 0, t0 = 0, vel = 0, ptr = null, dir = [1, 0], right, left, awake = 0, tug = [0, 0], tv = [0, 0], swp = [], from = [], mouse = null, grip = [0, 0];

function geo(m) {
  const h = HOLES[m], mob = W < 760, sh = mob ? H * .66 : H * 1.06, k = Math.min(sh / h.h, W * (mob ? .86 : .5) / (h.w * .62)), r = (mob ? -9 : -13) * Math.PI / 180, cx = W * (mob ? .47 : .5), cy = H * (mob ? .345 : .5), c = Math.cos(r), s = Math.sin(r);
  const f = (x, y) => { x = (x - h.w / 2) * k; y = (y - h.h / 2) * k; return [cx + x * c - y * s, cy + x * s + y * c] };
  const L = h.L.map(p => f(...p)), R = h.R.map(p => f(...p)), o = [L[5], R[4], L[3], R[2], L[1], R[0], L[0], R[1], L[2], R[3], L[4], R[5]], segs = []; let q = 0;
  for (let j = 0; j < 11; j++) {
    const a = o[j], b = o[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = h.lip * k;
    segs.push({ a, b, l, q, v: j == 5 ? [0, l] : j < 5 ? [e, l] : [0, l - e], fade: j == 5 ? [5, 5] : j < 5 ? [9, 5] : [5, 9], row: j < 5 ? 4 - j : j == 5 ? -1 : j - 6 }); q += l;
  }
  const P = (x, y) => [x * W, y * H];
  const gl_ = mob ? [L[5], P(.28, .53), P(.1, .5), P(.07, .34), P(.13, .2)] : [L[5], P(.39, .72), P(.285, .56), P(.15, .52), P(.075, .36), P(.17, .22)];
  const gr = mob ? [R[5], P(.62, .54), P(.84, .57), P(.9, .45), P(.82, .36), P(.88, .28)] : [R[5], P(.6, .83), P(.71, .87), P(.785, .71), P(.735, .53), P(.8, .4), P(.89, .44)];
  const dense = p => even(smooth(p, 24), 160), GL_ = dense(gl_), GR = dense(gr);
  return { k, r, cx, cy, segs, Q: q, holeL: L[5], holeR: R[5], GL_, GR, a0: length(GL_), b0: length(GR), w: h.lace * k, img: h };
}
function even(pts, n) { // equal spacing
  const L = length(pts), o = []; let i = 0, s = 0, d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  for (let j = 0; j < n; j++) { const t = L * j / (n - 1); while (s + d < t && i < pts.length - 2) { s += d; i++; d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) } const f = d ? clamp((t - s) / d) : 0; o.push([mix(pts[i][0], pts[i + 1][0], f), mix(pts[i][1], pts[i + 1][1], f)]) }
  return o;
}
function cut(pts, L) { // first L px of a guide, carried on straight past its end
  const o = [pts[0]]; let s = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s + d >= L) { const f = (L - s) / d; o.push([mix(pts[i - 1][0], pts[i][0], f), mix(pts[i - 1][1], pts[i][1], f)]); return o } s += d; o.push(pts[i]) }
  const a = pts[pts.length - 6], b = pts[pts.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l;
  for (let r = L - s, j = 1; j <= 30; j++) o.push([b[0] + x * r * j / 30, b[1] + y * r * j / 30]); return o;
}
function dress(sheet, m) {
  const d = MODELS[m]; sheet.style.setProperty('--b', d.bg); sheet.style.setProperty('--w', d.word); sheet.style.setProperty('--s', d.sh);
  const wd = sheet.querySelector('.word'); wd.textContent = d.name; wd.style.setProperty('--n', ({ Reef: 1, Clove: .83, Hitch: .87 })[d.name]); const i = sheet.querySelector('img'); i.src = `img/top${m}.webp`; i.dataset.m = m;
}
function place(sheet, g, dx = 0, dy = 0) { sheet.querySelector('img').style.cssText = `width:${g.img.w * g.k}px;transform:translate(${g.cx + dx}px,${g.cy + dy}px) rotate(${g.r}rad) translate(-50%,-50%)` }
function settle() {
  right = new Rope(64, G.b0); left = new Rope(48, G.a0); for (const [r, g] of [[right, G.GR], [left, G.GL_]]) { even(g, r.n).forEach((p, i) => r.set(i, ...p)); r.bend = .06; r.damp = .8 }
  right.pin(0, ...G.holeR); left.pin(0, ...G.holeL); u = 0; vel = 0; st = 'idle'; busy = false; awake = 0; top_.classList.remove('busy', 'held');
}
function theme(m) {
  const d = MODELS[m], s = document.documentElement.style; for (const [k, v] of [['--bg', d.bg], ['--fg', d.fg], ['--btn', d.btn], ['--btnfg', d.btnfg], ['--lace', d.lace], ['--lacefg', d.lacefg]]) s.setProperty(k, v);
  $('#mname').textContent = d.name; $('#mtext').textContent = d.text; $('#mprice').textContent = d.price;
}
function release() { if (busy) return; busy = true; st = 'auto'; top_.classList.add('busy'); top_.classList.remove('held'); if (calm) return swapNow(); const e = right.get(right.n - 1); let x = e[0] - G.holeR[0], y = e[1] - G.holeR[1], l = Math.hypot(x, y) || 1; dir = [x / l, y / l]; if (dir[0] < .25) dir = [.9, dir[1] < 0 ? -.43 : .43]; vel = Math.max(vel, 6) }
function swapNow() { cur = (cur + 1) % MODELS.length; dress(sheets[0], cur); G = geo(cur); place(sheets[0], G); theme(cur); settle(); after() }

function hero(now) {
  if (st == 'held') {
    right.pin(right.n - 1, ...ptr); const b = G.b0 + u, d = Math.hypot(ptr[0] - G.holeR[0], ptr[1] - G.holeR[1]), ex = d - b * .97;
    if (ex > 0) { const go = ex * .5; u += go; vel = go; const x = (ptr[0] - G.holeR[0]) / d, y = (ptr[1] - G.holeR[1]) / d; tv[0] += x * Math.min(ex, 60) * .05; tv[1] += y * Math.min(ex, 60) * .05 }
    const far = Math.hypot(ptr[0] - grip[0], ptr[1] - grip[1]), want = far * .55; if (u < want) { const go = (want - u) * .3; u += go; vel = Math.max(vel, go); tv[0] += (ptr[0] - grip[0]) / (far || 1) * go * .09; tv[1] += (ptr[1] - grip[1]) / (far || 1) * go * .09 }
    if (far > Math.min(130, W * .24) || u > G.b0 * .3) release();
  }
  if (st == 'auto') {
    const M = G.a0 + G.Q, q = u - G.a0; let drag = 1; if (q > 0) { for (const s of G.segs) if (Math.abs(q - s.q) < 26) drag = .5 } // each eyelet bites a little
    vel = Math.min(vel * 1.09 + .6, 64); u += vel * drag; tv[0] += dir[0] * (drag < 1 ? 2.2 : .5); tv[1] += dir[1] * (drag < 1 ? 2.2 : .5);
    const b = G.b0 + u, e = right.get(right.n - 1), tx = G.holeR[0] + dir[0] * b * .97, ty = G.holeR[1] + dir[1] * b * .97; right.pin(right.n - 1, mix(e[0], tx, .3), mix(e[1], ty, .3));
    if (u >= M) { from = even(right.pts(), 80); st = 'sweep'; t0 = now; const n = (cur + 1) % MODELS.length; dress(sheets[1], n); G2 = geo(n); place(sheets[1], G2); sheets[1].style.visibility = 'visible'; sheets[1].style.clipPath = 'inset(0 0 0 100%)'; sheets[1].style.zIndex = 1; sheets[0].style.zIndex = 0 }
  }
  tv[0] = (tv[0] - tug[0] * .16) * .78; tv[1] = (tv[1] - tug[1] * .16) * .78; tug[0] += tv[0]; tug[1] += tv[1];
  if (st != 'sweep') place(sheets[0], G, tug[0], tug[1]);
  gl.clear(); const d = MODELS[cur], o = { col: rgb(d.lace), w: G.w, shadow: .34, lift: G.w * .8 }, tipL = 34 * G.k * 1.5;

  if (st == 'sweep') {
    const t = (now - t0) / 1250, n = 80, e = io(clamp((t - .1) / .9)), v = Math.sin(clamp((t - .1) / .9) * Math.PI); swp = [];
    for (let i = 0; i < n; i++) {
      const y = i / (n - 1), X = mix(W + 260, -300, e) + Math.sin(y * 6.5 + t * 6) * 46 * (.4 + v) + Math.sin(y * Math.PI) * 190 * v * (1 - 2 * Math.abs(y - .5) * .3) - 60 * v;
      const k = out(clamp((t - y * .06) / .2)); swp.push([mix(from[i][0], X, k), mix(from[i][1], mix(-60, H + 60, y), k)]);
    }
    const s = smooth(swp, 3), line = s.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(',');
    if (t > .1) sheets[1].style.clipPath = `polygon(${line},${W + 400}px ${H + 60}px,${W + 400}px -60px)`; place(sheets[1], G2, 150 * (1 - e), 0); place(sheets[0], G, -70 * e, 0);
    gl.draw(s, { ...o, w: G.w * 1.25, shadow: .42, lift: G.w * 1.4 });
    if (t >= 1) { sheets[1].style.clipPath = ''; sheets[0].style.visibility = 'hidden'; sheets.reverse(); cur = (cur + 1) % MODELS.length; G = G2; theme(cur); st = 'thread'; t0 = now; after() }
    return;
  }
  let pr, pl, A = G.a0 - u;
  if (st == 'thread') {
    const t = clamp((now - t0) / 1700); u = (G.a0 + G.Q) * (1 - io(t)); A = G.a0 - u; pr = cut(G.GR, G.b0 + u); pl = A > 2 ? cut(G.GL_, A) : null; tv[0] += Math.sin(now * .03) * .12 * (1 - t);
    if (t >= 1) { settle(); pr = null; A = G.a0 }
  }
  if (!pr) {
    const active = st != 'idle' || awake-- > 0; right.len = G.b0 + u; left.len = Math.max(4, A); right.pin(0, G.holeR[0] + tug[0], G.holeR[1] + tug[1]); left.pin(0, G.holeL[0] + tug[0], G.holeL[1] + tug[1]);
    if (active) { nudge(right); nudge(left); right.step(st == 'auto' ? 40 : 28); if (A > 4) left.step() }
    pr = smooth(right.pts(), 4); pl = A > 4 ? smooth(left.pts(), 4) : null;
  }
  // strands: row by row, alternating which side lies on top
  const list = [...G.segs].sort((a, b) => a.row - b.row || ((a.row & 1) ? 1 : -1) * (a.q - b.q));
  for (const s of list) {
    let [x, y] = s.v; const lim = -A - s.q; if (lim > x) x = lim; if (x >= y - 2) continue; const p = [], ux = (s.b[0] - s.a[0]) / s.l, uy = (s.b[1] - s.a[1]) / s.l;
    for (let i = 0; i <= 14; i++) { const z = mix(x, y, i / 14), c = Math.sin(z / s.l * Math.PI) * 5 * G.k * (s.row < 0 ? 1 : (s.row & 1 ? 1 : -1)); p.push([s.a[0] + ux * z - uy * c + tug[0], s.a[1] + uy * z + ux * c + tug[1]]) }
    gl.draw(p, { ...o, s0: s.q + x + A, tip: [tipL, 1e9], fade: [lim > s.v[0] ? 0 : s.fade[0], s.fade[1]] });
  }
  if (pl) gl.draw(pl, { ...o, s0: A, dir: -1, tip: [tipL, 1e9], fade: [6, 0], shadow: .4, lift: G.w * 1.1 });
  const Lr = length(pr), T = G.a0 + G.Q + G.b0; gl.draw(pr, { ...o, s0: T - Lr, tip: [-1e9, T - tipL], fade: [6, 0], shadow: .4, lift: G.w * 1.1 });
  if (st == 'idle' || st == 'held') { const e = right.get(right.n - 1); grab.style.transform = `translate(${e[0]}px,${e[1]}px)` }
}
let G2;
function nudge(r) { if (!mouse || st == 'held') return; for (let i = 2; i < r.n; i++) { const x = r.p[i * 2], y = r.p[i * 2 + 1], d = Math.hypot(x - mouse.x, y - mouse.y); if (d < 46) { const f = (1 - d / 46) * .5; r.p[i * 2] += clamp(mouse.dx, -30, 30) * f; r.p[i * 2 + 1] += clamp(mouse.dy, -30, 30) * f } } mouse.dx *= .5; mouse.dy *= .5 }

const at = e => { const r = top_.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }; let moved = 0;
grab.addEventListener('pointerdown', e => { if (busy) return; grab.setPointerCapture(e.pointerId); ptr = at(e); grip = ptr; st = 'held'; moved = 0; top_.classList.add('held') });
grab.addEventListener('pointermove', e => { if (st != 'held') return; const p = at(e); moved += Math.hypot(p[0] - ptr[0], p[1] - ptr[1]); ptr = p });
const drop = () => { if (st != 'held') return; right.unpin(right.n - 1); st = 'idle'; awake = 60; top_.classList.remove('held') };
grab.addEventListener('pointerup', () => { drop(); if (moved < 6) release() }); grab.addEventListener('pointercancel', drop); grab.addEventListener('click', e => { if (e.detail == 0) release() });
top_.addEventListener('pointermove', e => { const [x, y] = at(e); if (mouse) { mouse.dx = x - mouse.x; mouse.dy = y - mouse.y; mouse.x = x; mouse.y = y } else mouse = { x, y, dx: 0, dy: 0 }; if (st == 'idle') awake = Math.max(awake, 24) });

/* ---------- a range input drawn as a lace ---------- */
class LaceSlider {
  constructor(canvas, input, lay) { this.gl = new LaceGL(canvas); this.i = input; this.lay = lay; this.r = new Rope(56, 100); this.r.gy = .7; this.r.damp = .93; this.r.bend = .1; this.x = null; this.size() }
  size() { this.gl.resize(); this.x = null }
  tick() {
    const l = this.lay(this.gl.w, this.gl.h), f = (this.i.value - this.i.min) / (this.i.max - this.i.min), tx = mix(l.a, l.b, f);
    if (this.x == null) { this.x = tx; this.v = 0; this.r.line(l.x0, l.y, tx, l.y) } this.v = (this.v + (tx - this.x) * .16) * (calm ? 0 : .72); const was = this.x; this.x = calm ? tx : this.x + this.v; const sq = (this.x - l.x0) / Math.max(1, was - l.x0); if (sq < 1) for (let i = 0; i < this.r.n * 2; i += 2) { this.r.p[i] = l.x0 + (this.r.p[i] - l.x0) * sq; this.r.q[i] = l.x0 + (this.r.q[i] - l.x0) * sq }
    const lift = Math.min(46, Math.max(0, this.v) * 2.2) + (this.i.matches(':active') ? 14 : 0); this.up = mix(this.up || 0, lift, .2); const r = this.r; r.floor = l.y; r.len = Math.max(20, Math.hypot(this.x - l.x0, this.up) * 1.002); r.pin(0, l.x0, l.y); r.pin(r.n - 1, this.x, l.y - this.up); r.step(20);
    const p = smooth(r.pts(), 4), L = length(p); this.gl.clear(); this.gl.draw(p, { col: rgb(MODELS[cur].lace), w: l.w, s0: 5000 - L, tip: [-1e9, 5000 - l.w * 3.6], shadow: .3, lift: l.w * .9 }); return this.x;
  }
}

/* ---------- size ---------- */
const EU = ['38.5', '39', '40', '40.5', '41', '42', '42.5', '43', '44', '44.5', '45', '45.5', '46', '47', '47.5', '48'], sizeR = $('#sizeR'), sole = $('#sole'), ticks = $('#ticks');
let bench = {}; const cmOf = () => 24 + sizeR.value * .5;
const sizer = new LaceSlider($('#laceSize'), sizeR, () => ({ x0: 6, a: bench.x(24), b: bench.x(31.5), y: bench.h - 46, w: 10 }));
function layBench() {
  const w = $('.bench').clientWidth, h = $('.bench').clientHeight, tw = Math.min(w - 30, (h - 84) / .44), x = c => 6 + c / 32 * tw; bench = { w, h, x, tw };
  sizeR.style.left = x(24) - 22 + 'px'; sizeR.style.width = x(31.5) - x(24) + 44 + 'px'; sizeR.style.right = 'auto';
  ticks.innerHTML = Array.from({ length: 33 }, (_, i) => `<i style="left:${x(i) - 1}px"></i>`).join('');
}
function showSize() { const c = cmOf(), i = +sizeR.value; $('#cm').textContent = c + ' cm'; $('#us').textContent = c - 18; $('#uk').textContent = c - 19; $('#eu').textContent = EU[i]; sizeR.setAttribute('aria-valuetext', `${c} centimetres, US ${c - 18}`);[...ticks.children].forEach((t, k) => t.classList.toggle('on', k == Math.floor(c))) }
sizeR.addEventListener('input', showSize);

/* ---------- miles ---------- */
const NOTES = [[0, 'Straight out of the box. The foam is firm and the mesh has never met rain.'], [60, 'Broken in. The heel has stopped feeling new and the lace holds its shape.'], [180, 'The suede has picked up its first scuffs. Everything still springs back.'], [320, 'Halfway through its life. The toe creases where you push off.'], [440, 'Dusty, creased and still level. Time to think about the next pair.']];
const wear = new Wear($('#wear')), mileR = $('#mileR'); let note = -1;
const runner = new LaceSlider($('#laceMiles'), mileR, (w, h) => ({ x0: -40, a: 34, b: w - 34, y: h - 52, w: 11 }));
function showMiles() { $('#mi').textContent = mileR.value; const n = NOTES.findLastIndex(x => mileR.value >= x[0]); if (n != note) { note = n; $('#mitext').textContent = NOTES[n][1] } mileR.setAttribute('aria-valuetext', mileR.value + ' miles') }
mileR.addEventListener('input', () => { showMiles(); $('#mhint').classList.add('gone') });

/* ---------- ground ---------- */
const soil = new Soil($('#soil'), calm); let lastStep = null, walked = 0;
const put = (x, y, r) => soil.step(x, y, r ?? (lastStep ? lastStep[2] : -.12) + (Math.random() - .5) * .16), pos = e => { const r = soil.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }; let down = null;
soil.c.addEventListener('pointerdown', e => { walked = 9; const [x, y] = pos(e); put(x, y); lastStep = [x, y, lastStep ? lastStep[2] : -.12]; down = e.pointerType == 'mouse' });
soil.c.addEventListener('pointermove', e => { if (!down) return; const [x, y] = pos(e), dx = x - lastStep[0], dy = y - lastStep[1], d = Math.hypot(dx, dy); if (d > soil.size() * .62) { const r = Math.atan2(dx, -dy), o = soil.size() * .17 * soil.side; put(x + Math.cos(r) * o, y + Math.sin(r) * o, r); lastStep = [x, y, r] } });
addEventListener('pointerup', () => down = null);
soil.c.addEventListener('keydown', e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); walked = 9; put(soil.W * (.12 + Math.random() * .76), soil.H * (.25 + Math.random() * .5)) } });
$('#rake').addEventListener('click', () => { soil.clear(); walked = 9 });
function stroll() { if (walked || !soil.pi) return; walked = 1; const w = soil.W, h = soil.H, m = w < 760, s = m ? [[.27, .74], [.72, .8]] : [[.09, .72], [.23, .84]]; s.forEach(([x, y], i) => setTimeout(() => { if (walked < 9) soil.step(x * w, y * h, m ? .1 : .9 - i * .1) }, 450 + i * 620)) }

/* ---------- bag and bow ---------- */
let bag = null, tied = 0, bow = 0; const tieGL = new LaceGL($('#laceTie'));
const BOW = [[-.62, .86], [-.4, .5], [-.12, .16], [0, 0], [-.3, -.3], [-.82, -.52], [-1.18, -.3], [-1.02, .06], [-.5, .1], [0, .02], [.5, .1], [1.02, .06], [1.18, -.3], [.82, -.52], [.3, -.3], [0, 0], [.12, .16], [.42, .46], [.7, .78]], BOWP = even(smooth(BOW, 16), 150);
function tieTick(now) {
  const w = tieGL.w, h = tieGL.h, m = w < 760; bow = calm ? tied : clamp(bow + (tied ? .0105 : -.022)); const cx = w / 2, cy = h * (m ? .3 : .36), S = Math.min(w * (m ? .36 : .27), h * .36), p = [];
  for (let i = 0; i < 150; i++) {
    const f = i / 149, e = io(clamp(bow * 1.7 - Math.abs(f - .5) * 1.4)), drift = calm ? 0 : now * .0006, x = mix(-60, w + 60, f), y = cy + Math.sin(f * 7 + drift) * h * .1 + Math.sin(f * 17 - drift * 1.4) * h * .025, hop = Math.sin(e * Math.PI) * -h * .12 * Math.sin(f * 9), [bx, by] = BOWP[i], puff = 1 + (calm ? 0 : Math.sin(clamp((bow - .82) / .18) * Math.PI) * .07);
    p.push([mix(x, cx + bx * S * puff, e), mix(y, cy + by * S * puff, e) + hop]);
  }
  const q = smooth(p, 3), o = { col: rgb(MODELS[bag ? bag.m : cur].lace), w: m ? 11 : 17, shadow: .34, lift: 15 }, tl = o.w * 5, L = length(q); tieGL.clear(); if (bow < .55) tieGL.draw(q, { ...o, tip: [tl, L - tl] });
  else { // loops first, tails over, knot last
    const n = q.length, a = Math.round(n * .155), z = n - Math.round(n * .15), mid = n >> 1, off = i => length(q.slice(0, i + 1)); tieGL.draw(q.slice(a, mid + 1), { ...o, s0: off(a) }); tieGL.draw(q.slice(mid, z), { ...o, s0: off(mid) }); tieGL.draw(q.slice(0, a + 1), { ...o, tip: [tl, 1e9] }); tieGL.draw(q.slice(z - 1), { ...o, s0: off(z - 1), tip: [-1e9, L - tl] });
    const k = clamp((bow - .55) / .25), r = o.w; if (k > 0) tieGL.draw(smooth([[cx - r * 1.1, cy - r * 1.5 * k], [cx - r * .2, cy - r * .5], [cx + r * .3, cy + r * .6], [cx + r * .7, cy + r * 1.9 * k]], 8), { ...o, w: r * (1 + .28 * k), fade: [8, 8], lift: 8 });
  }
}
function order() {
  const el = $('#order'); $('#bagn').textContent = bag ? 1 : 0; const d = bag && MODELS[bag.m];
  if (!bag) el.innerHTML = `<div><h2>Nothing to tie yet</h2><p>Measure your foot and add a pair. It will wait for you here.</p></div><a class="btn" href="#size">Choose your size</a>`;
  else if (!tied) el.innerHTML = `<div><h2>${d.name}, US ${bag.us}</h2><p>${d.price}, delivery and returns included. Tie the lace to place your order.</p></div><button class="btn" type="button" id="tieb">Tie it up</button>`;
  else el.innerHTML = `<div><h2>Tied</h2><p>Your ${d.name} in US ${bag.us} would be on its way. This is a concept shop, so nothing was charged.</p></div><button class="btn" type="button" id="untie">Untie it</button>`;
  $('#tieb')?.addEventListener('click', () => { tied = 1; order(); $('#untie').focus({ preventScroll: true }) }); $('#untie')?.addEventListener('click', () => { tied = 0; order(); $('#tieb').focus({ preventScroll: true }) });
}
$('#add').addEventListener('click', () => { bag = { m: cur, us: cmOf() - 18 }; tied = 0; order(); const b = $('#add'); b.textContent = 'Added to bag'; setTimeout(() => b.textContent = 'Add to bag', 1600) });

/* ---------- wiring ---------- */
async function after() { // everything below follows the chosen shoe
  const m = cur; sole.src = `img/sole${m}.webp`; $('#sole').alt = `Outsole of ${MODELS[m].name}`; $('#gtext').textContent = MODELS[m].ground; $('#say').textContent = `${MODELS[m].name}, ${MODELS[m].price}`; sheets[0].querySelector('img').alt = `${MODELS[m].name} running shoe from above`;
  walked = 0; soil.steps = []; await Promise.all([wear.set(`img/side${m}.webp`, `img/side${m}w.webp`), soil.set(`img/ground${m}.webp`, `img/print${m}.png`, MODELS[m].words, MODELS[m].look)]).catch(e => console.error(e));
}
function resize() {
  const nw = top_.clientWidth, nh = top_.clientHeight; if (nw == W && nh == H) return; W = nw; H = nh; gl.resize(); G = geo(cur);
  if (st == 'sweep') { sheets[1].style.visibility = 'hidden'; sheets[1].style.clipPath = '' } settle(); place(sheets[0], G); layBench(); sizer.size(); runner.size(); tieGL.resize(); soil.resize(); showSize();
}
const seen = new Set(), eye = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)), { rootMargin: '80px' });['top', 'size', 'miles', 'ground', 'tie'].forEach(i => eye.observe(document.getElementById(i)));
new IntersectionObserver(es => es.forEach(e => e.isIntersecting && stroll()), { threshold: .45 }).observe($('#ground'));
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); if (now - last < 13) return; last = now;
  if (seen.has('top')) hero(now);
  if (seen.has('size')) { const x = sizer.tick(), w = x - 6; sole.style.cssText = `width:${w}px;transform:translateY(${bench.h - 74}px) translateY(-100%)` }
  if (seen.has('miles')) { runner.tick(); const l = runner.lay(runner.gl.w, runner.gl.h), f = clamp((runner.x - l.a) / (l.b - l.a)); if (Math.abs(f - wear.m) > .001) { wear.m = f; wear.draw() } }
  if (seen.has('tie')) tieTick(now);
}
(async () => {
  await Promise.all([document.fonts.load('700 80px Notch', 'Reef'), load('img/top0.webp')]).catch(() => { });
  dress(sheets[0], 0); theme(0); resize(); showMiles(); order(); after(); if (!calm) { st = 'thread'; busy = true; top_.classList.add('busy'); u = G.a0 + G.Q; t0 = performance.now() + 250 }
  addEventListener('resize', resize); requestAnimationFrame(frame); window.__ready = 1; for (const i of [1, 2]) load(`img/top${i}.webp`).catch(() => { });
})();
window.__o = { state: () => st, release, put, get G() { return G }, soil, right: () => right };
