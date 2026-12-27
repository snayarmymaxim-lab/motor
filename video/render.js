// Рисует кадр: одна и та же программа для просмотра на экране и для готового файла, поэтому они совпадают.
export const FX0 = { dark: 0, contrast: 0, bright: 0, sat: 0, warm: 0, vig: 0 };
export const FONT = 'Rubik, system-ui, sans-serif';

const VS = `#version 300 es
in vec2 a; out vec2 p; out vec2 uv; uniform vec2 size;
void main(){ gl_Position = vec4(a, 0., 1.); p = vec2(a.x, -a.y) * size * .5; uv = vec2(a.x, -a.y) * .5 + .5; }`;

const FS_MAIN = `#version 300 es
precision highp float;
in vec2 p; in vec2 uv; out vec4 o;
uniform sampler2D src, back; uniform mat2 inv; uniform vec2 raw, size;
uniform float scale, fade, useBack, fxon;
uniform float dark, contrast, bright, sat, warm, vig;
float rnd(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 s = (inv * (p / scale)) / raw + .5;
  vec2 e = vec2(.0005);
  bool inside = all(greaterThanEqual(s, -e)) && all(lessThanEqual(s, 1. + e));
  vec3 c = inside ? texture(src, s).rgb : (useBack > .5 ? texture(back, uv).rgb * .6 : vec3(0.));
  if (fxon > .5 && (inside || useBack > .5)) {
    c *= exp2(bright * 1.2);
    c *= vec3(1. + warm * .2, 1. + warm * .03, 1. - warm * .22);
    float k = contrast < 0. ? 1. + contrast * .7 : 1. + contrast * 1.2;
    c = (c - .5) * k + .5;
    c = clamp(c, 0., 1.);
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = clamp(mix(vec3(l), c, 1. + sat), 0., 1.);
    c *= 1. - dark * .92;
    c *= 1. - vig * smoothstep(.35, 1.05, length(p / size) * 1.4142);
    c += (rnd(gl_FragCoord.xy) - .5) / 255.;
  }
  o = vec4(clamp(c, 0., 1.) * fade, 1.);
}`;

const FS_COVER = `#version 300 es
precision highp float;
in vec2 p; out vec4 o; uniform sampler2D src; uniform mat2 inv; uniform vec2 raw; uniform float scale;
void main(){ o = vec4(texture(src, (inv * (p / scale)) / raw + .5).rgb, 1.); }`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 dir;
void main(){ vec3 c = vec3(0.); float w = 0.;
  for (int i = -9; i <= 9; i++) { float g = exp(-float(i * i) / 40.); c += texture(src, vec2(uv.x, 1. - uv.y) + dir * float(i)).rgb * g; w += g; }
  o = vec4(c / w, 1.); }`;

const FS_TEXT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D src;
void main(){ o = texture(src, uv); }`;

const rotM = (deg, flip) => { // столбцы матрицы: сначала поворот по часовой, потом зеркало
  const r = deg * Math.PI / 180, c = Math.round(Math.cos(r)), s = Math.round(Math.sin(r)), f = flip ? -1 : 1;
  return [f * c, s, -f * s, c];
};
const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3]];

export class Renderer {
  constructor(canvas, forExport) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: !!forExport, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Этот браузер не умеет рисовать видео (нет WebGL 2). Обнови браузер.');
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.onrestore && this.onrestore(); });
  }
  init() {
    const gl = this.gl;
    this.main = this.prog(FS_MAIN); this.cover = this.prog(FS_COVER); this.blur = this.prog(FS_BLUR); this.txt = this.prog(FS_TEXT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = this.mkTex(); this.textTex = this.mkTex(); this.textKey = null; this.hasSrc = false; this.lastStill = null;
    this.fb = null;
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
  }
  prog(fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  mkTex(w, h) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  }
  size(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.textKey = null; } }
  // source: кадр видео или картинка. w,h: её размер до поворота. rot,flip: поворот из файла.
  upload(source, w, h, rot = 0, flip = false, still = false) {
    if (this.lost) return;
    const gl = this.gl;
    this.raw = [w, h]; this.meta = rotM(rot, flip); this.hasSrc = true;
    if (still && this.lastStill === source) return;
    this.lastStill = still ? source : null;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (still) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, still ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  }
  clear() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  draw({ fx = FX0, fit = 'fit', rot = 0, flip = false, fade = 1, texts = [] }) {
    if (this.lost) return;
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    if (!this.hasSrc) this.clear();
    else {
      const M = mul(rotM(rot, flip), this.meta), inv = [M[0], M[2], M[1], M[3]], [w, h] = this.raw;
      const turned = Math.abs(M[1]) > .5, dw = turned ? h : w, dh = turned ? w : h;
      const inS = Math.min(W / dw, H / dh), cov = Math.max(W / dw, H / dh);
      const near = cov / inS < 1.006; // разница в пару пикселей из-за чётности: полос не оставляем
      const back = fit === 'blur' && !near;
      gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
      if (back) {
        const bw = W > H ? 192 : Math.round(192 * W / H), bh = W > H ? Math.round(192 * H / W) : 192;
        if (!this.fb || this.fb.w !== bw || this.fb.h !== bh) this.fb = { w: bw, h: bh, t: [this.mkTex(bw, bh), this.mkTex(bw, bh)], f: [gl.createFramebuffer(), gl.createFramebuffer()] };
        const pass = (P, to, tex) => { gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.f[to]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fb.t[to], 0); gl.viewport(0, 0, bw, bh); gl.bindTexture(gl.TEXTURE_2D, tex); };
        pass(this.cover, 0, this.tex); gl.uniform2f(this.cover.u.size, W, H); gl.uniformMatrix2fv(this.cover.u.inv, false, inv); gl.uniform2f(this.cover.u.raw, w, h); gl.uniform1f(this.cover.u.scale, cov); gl.drawArrays(gl.TRIANGLES, 0, 3);
        pass(this.blur, 1, this.fb.t[0]); gl.uniform2f(this.blur.u.dir, 1 / bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        pass(this.blur, 0, this.fb.t[1]); gl.uniform2f(this.blur.u.dir, 0, 1 / bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      const { p, u } = this.main; gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, back ? this.fb.t[0] : this.tex);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.uniform1i(u.src, 0); gl.uniform1i(u.back, 1); gl.uniformMatrix2fv(u.inv, false, inv); gl.uniform2f(u.raw, w, h); gl.uniform2f(u.size, W, H);
      gl.uniform1f(u.scale, fit === 'fill' || near ? cov : inS); gl.uniform1f(u.useBack, back ? 1 : 0); gl.uniform1f(u.fade, fade);
      let active = 0; for (const k in FX0) { gl.uniform1f(u[k], fx[k] || 0); if (fx[k]) active = 1; }
      gl.uniform1f(u.fxon, active);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (texts.length) {
      const key = JSON.stringify([W, H, texts.map((t) => [t.text, t.x, t.y, t.size, t.color, t.style])]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.textTex);
      if (key !== this.textKey) {
        const c = this.textCanvas || (this.textCanvas = document.createElement('canvas'));
        c.width = W; c.height = H; const g = c.getContext('2d');
        for (const t of texts) drawText(g, t, W, H);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        this.textKey = key;
      }
      gl.useProgram(this.txt.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    }
  }
  free() { const e = this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
}

export function layoutText(g, t, W, H) {
  const px = Math.min(W, H) * t.size / 100, max = W * .92, lines = [];
  g.font = `900 ${px}px ${FONT}`;
  for (const para of t.text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) { if (line && g.measureText(line + ch).width > max) { lines.push(line); line = ''; } line += ch; }
    }
    lines.push(line);
  }
  const w = Math.max(...lines.map((l) => g.measureText(l).width)), lh = px * 1.16;
  return { px, lines, w, h: lh * lines.length, lh, cx: t.x * W, cy: t.y * H };
}
function drawText(g, t, W, H) {
  const L = layoutText(g, t, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const light = parseInt(t.color.slice(1, 3), 16) * .3 + parseInt(t.color.slice(3, 5), 16) * .59 + parseInt(t.color.slice(5, 7), 16) * .11 > 120;
  if (t.style === 'plate') {
    g.fillStyle = t.color; const m = L.px * .32;
    g.beginPath(); g.roundRect(L.cx - L.w / 2 - m, L.cy - L.h / 2 - m * .45, L.w + 2 * m, L.h + m * .9, L.px * .22); g.fill();
  }
  L.lines.forEach((s, i) => {
    const y = L.cy - L.h / 2 + L.lh * (i + .53);
    if (t.style === 'outline') { g.strokeStyle = light ? '#000' : '#fff'; g.lineWidth = L.px * .17; g.strokeText(s, L.cx, y); }
    if (t.style === 'shadow') { g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = L.px * .2; g.shadowOffsetY = L.px * .05; }
    g.fillStyle = t.style === 'plate' ? (light ? '#10152e' : '#fff') : t.color;
    g.fillText(s, L.cx, y);
    g.shadowColor = 'transparent';
  });
}
