// One woven lace: a rope simulation plus a WebGL ribbon that shades it like braided cotton.
export class Rope {
  constructor(n, len) {
    this.n = n; this.len = len; this.p = new Float32Array(n * 2); this.q = new Float32Array(n * 2);
    this.damp = .86; this.gx = 0; this.gy = 0; this.bend = .22; this.pins = new Map(); this.floor = null;
  }
  line(x0, y0, x1, y1, wob = 0) {
    for (let i = 0; i < this.n; i++) {
      const t = i / (this.n - 1), s = Math.sin(t * Math.PI * 3) * wob * Math.sin(t * Math.PI);
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      this.set(i, x0 + dx * t - dy / l * s, y0 + dy * t + dx / l * s);
    }
    return this;
  }
  set(i, x, y) { this.p[i * 2] = this.q[i * 2] = x; this.p[i * 2 + 1] = this.q[i * 2 + 1] = y }
  pin(i, x, y) { this.pins.set(i, [x, y]) }
  unpin(i) { this.pins.delete(i) }
  get(i) { return [this.p[i * 2], this.p[i * 2 + 1]] }
  step(iter = 28) {
    const { p, q, n } = this, r = this.len / (n - 1);
    for (let i = 0; i < n * 2; i += 2) {
      let vx = (p[i] - q[i]) * this.damp, vy = (p[i + 1] - q[i + 1]) * this.damp;
      const v = Math.hypot(vx, vy); if (v > 90) { vx *= 90 / v; vy *= 90 / v }
      q[i] = p[i]; q[i + 1] = p[i + 1]; p[i] += vx + this.gx; p[i + 1] += vy + this.gy;
    }
    const hold = () => { for (const [i, [x, y]] of this.pins) { p[i * 2] = x; p[i * 2 + 1] = y } };
    for (let k = 0; k < iter; k++) {
      hold();
      for (let j = 0; j < n - 1; j++) {
        const a = (k & 1 ? n - 2 - j : j) * 2, b = a + 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], d = Math.hypot(dx, dy) || 1e-4, f = (d - r) / d * .5;
        p[a] += dx * f; p[a + 1] += dy * f; p[b] -= dx * f; p[b + 1] -= dy * f;
      }
      if (k % 4 == 0) for (let j = 1; j < n - 1; j++) {
        const i = j * 2, mx = (p[i - 2] + p[i + 2]) / 2 - p[i], my = (p[i - 1] + p[i + 3]) / 2 - p[i + 1];
        p[i] += mx * this.bend; p[i + 1] += my * this.bend;
        p[i - 2] -= mx * this.bend * .5; p[i - 1] -= my * this.bend * .5; p[i + 2] -= mx * this.bend * .5; p[i + 3] -= my * this.bend * .5;
      }
      if (this.floor != null) for (let i = 1; i < n * 2; i += 2) if (p[i] > this.floor) p[i] = this.floor;
    }
    hold();
  }
  pts() { const o = []; for (let i = 0; i < this.n; i++) o.push([this.p[i * 2], this.p[i * 2 + 1]]); return o }
}

// Catmull-Rom resample so a ribbon never shows its joints.
export function smooth(pts, sub = 4) {
  const o = [], n = pts.length; if (n < 3) return pts;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      o.push([f(0), f(1)]);
    }
  }
  o.push(pts[n - 1]); return o;
}
export const length = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l };

const VS = `attribute vec2 a;attribute vec4 b;uniform vec2 res,off;varying vec4 v;void main(){v=b;vec2 p=(a+off)/res*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`;
// v: across (-1..1), along (px of lace), fade at ends, half width
const FS = `precision highp float;varying vec4 v;uniform vec3 col;uniform float sh;uniform vec2 tip;uniform vec3 tipc;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
void main(){
  float x=v.x,s=v.y/v.w;
  if(sh>0.){float e=1.-abs(x);gl_FragColor=vec4(0.,0.,0.,1.)*smoothstep(0.,1.,e)*sh*v.z;return;}
  float lim=1.-.05*h(vec2(floor(s*9.),sign(x)));
  float aa=smoothstep(lim,lim-max(.07,1.4/v.w),abs(x));
  float metal=max(step(v.y,tip.x),step(tip.y,v.y));
  // herringbone braid: strands lean to the centre from both sides
  float u=s*1.75+abs(x)*1.05,strand=fract(u),id=floor(u);
  float lane=fract(abs(x)*2.6+id*.5);
  float ridge=sin(strand*3.14159)*.62+sin(lane*3.14159)*.38;
  float fib=h(vec2(floor(s*46.+abs(x)*22.),floor(x*15.+id*3.)))-.5;
  float round_=sqrt(max(0.,1.-x*x*.94));
  float lit=.5+.6*round_-.12*x;
  vec3 c=col*(lit*(.66+.46*ridge)+fib*.1);
  c+=vec3(1.,.93,.86)*pow(max(0.,1.-abs(x+.34)*1.7),3.)*ridge*.17;
  c*=1.-.36*smoothstep(.72,1.,abs(x));
  vec3 m=tipc*(.42+.75*pow(max(0.,1.-abs(x+.3)*1.15),2.))+vec3(1.)*pow(max(0.,1.-abs(x+.36)*4.),2.)*.55;
  m*=1.-.4*smoothstep(.55,1.,abs(x));
  c=mix(c,m,metal);
  gl_FragColor=vec4(c,1.)*aa*v.z;
}`;

export class LaceGL {
  constructor(canvas) {
    this.c = canvas; const g = this.g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!g) return; const mk = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o)); return o };
    const p = this.p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, VS)); g.attachShader(p, mk(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p);
    this.u = n => g.getUniformLocation(p, n); this.U = Object.fromEntries(['res', 'off', 'col', 'sh', 'tip', 'tipc'].map(n => [n, this.u(n)]));
    this.buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.buf);
    const A = g.getAttribLocation(p, 'a'), B = g.getAttribLocation(p, 'b'); g.enableVertexAttribArray(A); g.enableVertexAttribArray(B);
    g.vertexAttribPointer(A, 2, g.FLOAT, false, 24, 0); g.vertexAttribPointer(B, 4, g.FLOAT, false, 24, 8);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), w = this.c.clientWidth, h = this.c.clientHeight;
    this.c.width = w * d; this.c.height = h * d; this.w = w; this.h = h; this.g?.viewport(0, 0, w * d, h * d);
  }
  clear() { const g = this.g; g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT) }
  // pts in css px; s0 = lace coordinate of the first point; fade = [start,end] px that sink into a hole
  strip(pts, w, s0, fade = [0, 0], dir = 1) {
    const n = pts.length, v = new Float32Array(n * 12); let s = 0; const L = length(pts);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      let f = 1; if (fade[0]) f = Math.min(f, s / fade[0]); if (fade[1]) f = Math.min(f, (L - s) / fade[1]); f = Math.max(0, Math.min(1, f));
      const k = w * (.78 + .22 * f);
      for (let e = 0; e < 2; e++) v.set([pts[i][0] - dy / l * k * (e ? 1 : -1), pts[i][1] + dx / l * k * (e ? 1 : -1), e ? 1 : -1, s0 + s * dir, f, w], i * 12 + e * 6);
    }
    return v;
  }
  draw(pts, o) {
    if (!this.g || pts.length < 2) return; const g = this.g, U = this.U;
    g.uniform2f(U.res, this.w, this.h); g.uniform3fv(U.col, o.col); g.uniform2fv(U.tip, o.tip || [-1e9, 1e9]); g.uniform3fv(U.tipc, o.tipc || [.86, .86, .84]);
    if (o.shadow) {
      g.uniform1f(U.sh, o.shadow); g.uniform2f(U.off, o.lift * .55, o.lift);
      const v = this.strip(pts, o.w * (1.45 + o.lift / o.w * .25), 0, o.fade); g.bufferData(g.ARRAY_BUFFER, v, g.DYNAMIC_DRAW); g.drawArrays(g.TRIANGLE_STRIP, 0, pts.length * 2);
    }
    g.uniform1f(U.sh, 0); g.uniform2f(U.off, 0, 0);
    const v = this.strip(pts, o.w, o.s0 || 0, o.fade, o.dir || 1); g.bufferData(g.ARRAY_BUFFER, v, g.DYNAMIC_DRAW); g.drawArrays(g.TRIANGLE_STRIP, 0, pts.length * 2);
  }
}
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
