// Two small WebGL pieces: ground that takes footprints, and a shoe that wears in.
const V = `attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}`;
function prog(g, fs) {
  const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, V], [g.FRAGMENT_SHADER, fs]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o)); g.attachShader(p, o) }
  g.linkProgram(p); g.useProgram(p); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0); return p;
}
function tex(g, unit, src, old) {
  const t = old || g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); return t;
}
export const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src });

export class Soil {
  constructor(c, reduced) {
    this.c = c; this.reduced = reduced; const g = this.g = c.getContext('webgl', { antialias: false }); this.h = document.createElement('canvas'); this.x = this.h.getContext('2d'); this.steps = []; this.side = 1;
    this.p = prog(g, `precision highp float;varying vec2 v;uniform sampler2D ph,hm;uniform vec2 px,cov;uniform float amt,wet;
      float H(vec2 u){return texture2D(hm,u).r;}
      float B(vec2 u,float r){return (H(u+vec2(r,0.)*px)+H(u-vec2(r,0.)*px)+H(u+vec2(0.,r)*px)+H(u-vec2(0.,r)*px))*.25;}
      void main(){
        float c=B(v,1.);
        vec2 d=vec2(B(v+vec2(1.5,0.)*px,1.)-B(v-vec2(1.5,0.)*px,1.),B(v+vec2(0.,1.5)*px,1.)-B(v-vec2(0.,1.5)*px,1.));
        vec3 n=normalize(vec3(-d*amt,1.)),l=normalize(vec3(-.62,-.58,.62));
        float k=dot(n,l)/l.z;
        vec2 u=(v-.5)*cov+.5;u+=n.xy*.004;
        vec3 col=texture2D(ph,u).rgb;
        float dep=clamp((.502-c)*2.,0.,1.);
        float sh=0.;for(int i=1;i<9;i++){float s=float(i)*2.4;sh=max(sh,(H(v+vec2(-.62,-.58)*s*px*1.3)-c)-s*.0085);}
        k*=1.-clamp(sh*5.,0.,.5);
        col*=mix(1.,k,.92)*(1.-dep*mix(.24,.42,wet));
        col+=pow(max(0.,dot(reflect(-l,n),vec3(0.,0.,1.))),24.)*wet*.35*step(.004,abs(c-.502));
        gl_FragColor=vec4(col,1.);}`);
    this.U = n => g.getUniformLocation(this.p, n); g.uniform1i(this.U('ph'), 0); g.uniform1i(this.U('hm'), 1);
  }
  async set(ground, print, word, look) {
    [this.gi, this.pi] = await Promise.all([load(ground), load(print)]); this.word = word; this.look = look; tex(this.g, 0, this.gi); this.resize();
  }
  resize() {
    if (!this.gi) return; const w = this.c.clientWidth, h = this.c.clientHeight, d = Math.min(devicePixelRatio || 1, 1.5);
    this.W = w; this.H = h; this.c.width = w * d; this.c.height = h * d; this.h.width = w; this.h.height = h; this.g.viewport(0, 0, w * d, h * d); this.redraw();
  }
  redraw() { // letters are pressed into the ground first, prints trample them
    const x = this.x, w = this.W, h = this.H; x.globalAlpha = 1; x.filter = 'none'; x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, w, h);
    const lines = this.word; x.letterSpacing = '0px'; x.font = '700 100px Notch'; const fs = Math.min(w * .9 / Math.max(...lines.map(t => x.measureText(t).width)) * 100, h * .32); x.font = `700 ${fs}px Notch`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = `${-fs * .02}px`;
    lines.forEach((t, i) => { const y = h * (w < 760 ? .32 : .43) + (i - (lines.length - 1) / 2) * fs * .92; x.filter = `blur(${fs * .035}px)`; x.lineWidth = fs * .07; x.strokeStyle = 'rgb(166,166,166)'; x.strokeText(t, w / 2, y); x.filter = `blur(${Math.max(1.5, fs * .009)}px)`; x.fillStyle = 'rgb(44,44,44)'; x.fillText(t, w / 2, y) });
    x.filter = 'none'; for (const s of this.steps) this.stamp(s, 1); this.draw();
  }
  stamp(s, a) { const x = this.x, h = this.size(), w = h * this.pi.width / this.pi.height; x.save(); x.globalAlpha = a; x.translate(s.x * this.W, s.y * this.H); x.rotate(s.r); x.scale(s.f, 1); x.drawImage(this.pi, -w / 2, -h / 2, w, h); x.restore() }
  size() { return Math.min(this.H * .5, this.W * .72, 430) }
  step(px, py, r) {
    if (!this.pi) return; const s = { x: px / this.W, y: py / this.H, r, f: this.side *= -1 }; this.steps.push(s); if (this.steps.length > 60) this.steps.shift();
    if (this.reduced) { this.stamp(s, 1); return this.draw() }
    let k = 0; const f = () => { this.stamp(s, [.3, .45, .7, 1][k]); this.draw(); if (++k < 4) requestAnimationFrame(f) }; f();
  }
  clear() { this.steps = []; this.redraw() }
  draw() {
    const g = this.g, i = this.gi; tex(g, 1, this.h, this.ht || (this.ht = g.createTexture())); g.useProgram(this.p); const r = (this.W / this.H) / (i.width / i.height);
    g.uniform2f(this.U('cov'), r > 1 ? 1 : r, r > 1 ? 1 / r : 1); g.uniform2f(this.U('px'), 1 / this.W, 1 / this.H); g.uniform1f(this.U('amt'), this.look.amt); g.uniform1f(this.U('wet'), this.look.wet); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}

export class Wear {
  constructor(c) {
    this.c = c; const g = this.g = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); this.m = 0;
    this.p = prog(g, `precision highp float;varying vec2 v;uniform sampler2D a,b;uniform float m;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec4 A=texture2D(a,v),B=texture2D(b,v);vec2 q=v*vec2(2.,1.);
        float t=n(q*5.)*.45+n(q*14.)*.3+n(q*42.)*.15;t=t*.72+(1.-v.y)*.42;
        float k=smoothstep(t-.1,t+.1,m*1.3-.1);gl_FragColor=mix(A,B,k);}`);
    g.uniform1i(g.getUniformLocation(this.p, 'a'), 0); g.uniform1i(g.getUniformLocation(this.p, 'b'), 1); this.um = g.getUniformLocation(this.p, 'm');
  }
  async set(a, b) { const [x, y] = await Promise.all([load(a), load(b)]); tex(this.g, 0, x); tex(this.g, 1, y); this.ok = 1; this.c.width = 1600; this.c.height = 800; this.g.viewport(0, 0, 1600, 800); this.draw() }
  draw() { if (!this.ok) return; const g = this.g; g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.uniform1f(this.um, this.m); g.drawArrays(g.TRIANGLE_STRIP, 0, 4) }
}
