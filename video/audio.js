// Сводит звук видео и песен по кусочкам, чтобы длинный ролик не занимал всю память телефона.
import { Input, BlobSource, ALL_FORMATS, AudioSampleSink, Output, Mp4OutputFormat, BufferTarget, EncodedPacketSink, EncodedAudioPacketSource } from 'mediabunny';

import { layout, total, clipFade, songGain, songLen } from './model.js';

export const RATE = 48000;
// Всё, что звучит в ролике: звук видео и песни.
export function sounds(P, media) {
  const T = total(P), r = [];
  for (const x of layout(P)) { const m = media.get(x.c.media); if (m.kind === 'video' && m.audio && x.c.vol > 0) r.push({ file: m.file, isVideo: true, start: x.start, end: x.end, in: x.c.in, speed: x.c.speed, gain: (t) => x.c.vol * clipFade(x, t) }); }
  for (const s of P.songs) if (s.vol > 0 && s.start < T) { const m = media.get(s.media); if (m.badAudio) continue; r.push({ file: m.file, isVideo: m.fromVideo, start: s.start, end: Math.min(T, s.start + songLen(s)), in: s.in, speed: 1, gain: (t) => songGain(s, t) }); }
  return r;
}
// Safari надёжнее всего читает песню целиком. Держим её в памяти в сжатом вдвое виде.
const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
const whole = new WeakMap();
export const needWarm = () => typeof AudioDecoder === 'undefined';
export async function warm(file, isVideo) { for await (const p of pieces(file, 0, .1, isVideo)) if (p) break; }
function keep(file, make) {
  if (!whole.has(file)) { const p = make().then((bytes) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes)).then((b) => {
    const ch = []; for (let i = 0; i < b.numberOfChannels; i++) ch.push(b.getChannelData(i));
    const [l, r] = stereo(ch), pack = (a) => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))); return o; };
    const L = pack(l); return { rate: b.sampleRate, L, R: l === r ? L : pack(r) }; });
    whole.set(file, p); p.catch(() => whole.delete(file)); }
  return whole.get(file);
}
function* cut({ rate, L, R }, from, to) {
  const un = (a) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / 32767; return o; };
  for (let i = Math.max(0, Math.floor(from * rate)), e = Math.min(L.length, to * rate); i < e; i += rate) { const l = un(L.subarray(i, i + rate)); yield { ts: i / rate, rate, ch: [l, L === R ? l : un(R.subarray(i, i + rate))] }; }
}
const TAPS = 16, PHASES = 512;
const tables = new Map();
function sinc(cut) { // таблица фильтра для смены частоты без свиста и песка
  const key = cut.toFixed(4); if (tables.has(key)) return tables.get(key);
  const half = Math.ceil(TAPS / cut), n = half * 2, t = new Float32Array((PHASES + 1) * n);
  for (let p = 0; p <= PHASES; p++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = i - half + 1 - p / PHASES, a = Math.PI * x * cut;
      const w = Math.abs(x) >= half ? 0 : .42 + .5 * Math.cos(Math.PI * x / half) + .08 * Math.cos(2 * Math.PI * x / half);
      sum += t[p * n + i] = (Math.abs(a) < 1e-7 ? 1 : Math.sin(a) / a) * w;
    }
    for (let i = 0; i < n; i++) t[p * n + i] /= sum;
  }
  const r = { t, n, half }; tables.set(key, r); return r;
}

// Отрезки звука { ts, rate, ch: [левый, правый] } по порядку, начиная примерно с from секунд.
async function* pieces(file, from, to, isVideo) {
  if (whole.has(file) || (isWebKit && !isVideo && file.size < 60e6)) { let w = null; try { w = await keep(file, () => file.arrayBuffer()); } catch (e) { console.warn(e); } if (w) { yield* cut(w, from, to); return; } }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    let track = null;
    try { track = await input.getPrimaryAudioTrack(); } catch (e) { if (isVideo) throw e; }
    if (track && await track.canDecode()) {
      for await (const s of new AudioSampleSink(track).samples(Math.max(0, from), to)) {
        const n = s.numberOfFrames, c = s.numberOfChannels, ch = [];
        for (let i = 0; i < c; i++) { const a = new Float32Array(n); s.copyTo(a, { planeIndex: i, format: 'f32-planar' }); ch.push(a); }
        const out = { ts: s.timestamp, rate: s.sampleRate, ch: stereo(ch) };
        s.close(); yield out;
      }
      return;
    }
    if (!track && isVideo) return;
    // Старый Safari не умеет разбирать звук по частям: отдаём ему дорожку целиком.
    const make = async () => {
      if (!isVideo) return file.arrayBuffer();
      const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat(), target });
      const src = new EncodedAudioPacketSource(await track.getCodec()); out.addAudioTrack(src); await out.start();
      const meta = { decoderConfig: await track.getDecoderConfig() }, shift = Math.min(0, await track.getFirstTimestamp());
      for await (const p of new EncodedPacketSink(track).packets()) await src.add(p.clone({ timestamp: p.timestamp - shift }), meta);
      await out.finalize(); return target.buffer;
    };
    yield* cut(await keep(file, make), from, to);
  } finally { input.dispose(); }
}
function stereo(ch) {
  if (ch.length === 1) return [ch[0], ch[0]];
  if (ch.length < 6) return [ch[0], ch[1]];
  const n = ch[0].length, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = (ch[0][i] + .707 * ch[2][i] + .707 * ch[4][i]) * .6; R[i] = (ch[1][i] + .707 * ch[2][i] + .707 * ch[5][i]) * .6; }
  return [L, R];
}

class Reader { // непрерывное окно исходного звука
  constructor(item) { this.item = item; this.it = null; this.base = 0; this.len = 0; this.L = new Float32Array(0); this.R = this.L; this.done = false; this.rate = 0; }
  async open(file, from, to, isVideo) { this.it = pieces(file, from, to, isVideo); await this.pull(); }
  async pull() {
    const r = await this.it.next(); if (r.done) { this.done = true; return; }
    const { ts, rate, ch } = r.value; let at = Math.round(ts * rate);
    if (!this.rate) { this.rate = rate; this.base = at; }
    if (rate !== this.rate) throw new Error('Частота звука меняется внутри файла');
    const end = this.base + this.len;
    if (Math.abs(at - end) < rate * .05) at = end; // неточность округления времени в файле
    const skip = Math.max(0, end - at), n = ch[0].length - skip; if (n <= 0) return;
    const pos = at + skip - this.base, need = pos + n;
    if (need > this.L.length) { const c = Math.max(need, this.L.length * 1.5 | 0), l = new Float32Array(c), q = new Float32Array(c); l.set(this.L.subarray(0, this.len)); q.set(this.R.subarray(0, this.len)); this.L = l; this.R = q; }
    this.L.fill(0, this.len, pos); this.R.fill(0, this.len, pos);
    this.L.set(ch[0].subarray(skip), pos); this.R.set(ch[1].subarray(skip), pos); this.len = need;
  }
  drop(before) {
    const k = Math.min(this.len, before - this.base); if (k < this.rate) return;
    this.L.copyWithin(0, k, this.len); this.R.copyWithin(0, k, this.len); this.base += k; this.len -= k;
  }
  async add(out, t0, n, from) { // t0: время ролика в отсчётах; from: где начинается звук в out
    const it = this.item, step = this.rate * it.speed / RATE;
    if (!this.rate) return;
    const a = Math.max(t0, Math.round(it.start * RATE)), b = Math.min(t0 + n, Math.round(it.end * RATE)); if (b <= a) return;
    const first = (it.in + (a / RATE - it.start) * it.speed) * this.rate;
    const plain = Math.abs(step - 1) < 1e-9, F = plain ? null : sinc(Math.min(1, 1 / step)), half = F ? F.half : 1;
    const last = first + (b - a) * step + half + 2;
    while (!this.done && this.base + this.len < last) await this.pull();
    const { L, R, base, len } = this, r0 = Math.round(first);
    for (let i = a; i < b; i++) {
      const g = it.gain(i / RATE); let l = 0, r = 0;
      if (plain) { const k = r0 + i - a - base; if (k >= 0 && k < len) { l = L[k]; r = R[k]; } }
      else {
        const x = first + (i - a) * step, xi = Math.floor(x), ph = (x - xi) * PHASES, p = ph | 0, f = ph - p, k0 = xi - half + 1 - base, o = p * F.n;
        for (let j = 0; j < F.n; j++) { const k = k0 + j; if (k < 0 || k >= len) continue; const w = F.t[o + j] + (F.t[o + F.n + j] - F.t[o + j]) * f; l += L[k] * w; r += R[k] * w; }
      }
      out[0][i - from] += l * g; out[1][i - from] += r * g;
    }
    this.drop(Math.floor(first + (b - a) * step) - half - 2);
  }
  async close() { if (this.it) await this.it.return().catch(() => {}); }
}

const FR = 240;
// items: { file, isVideo, start, end, in, speed, gain(t) }. Отдаёт готовые куски стерео без перегруза.
export async function* mix(items, duration, from = 0) {
  const total = Math.round(duration * RATE), block = FR * 100, open = new Map();
  let node = 1, prev = null;
  const raw = async (n0) => {
    const out = [new Float32Array(block), new Float32Array(block)];
    for (const it of items) {
      const s = it.start * RATE, e = it.end * RATE;
      if (e <= n0) { if (open.has(it)) { await open.get(it).close(); open.delete(it); } continue; }
      if (s >= n0 + block) continue;
      if (!open.has(it)) { const r = new Reader(it), skip = Math.max(0, n0 / RATE - it.start) * it.speed; open.set(it, r); await r.open(it.file, it.in + skip - .05, it.in + (it.end - it.start) * it.speed + .2, it.isVideo); }
      await open.get(it).add(out, n0, block, n0);
    }
    const g = new Float32Array(block / FR); // во сколько раз тише сделать каждый кусочек, чтобы не хрипело
    for (let i = 0; i < g.length; i++) { let m = 0; for (let k = i * FR; k < (i + 1) * FR; k++) m = Math.max(m, Math.abs(out[0][k]), Math.abs(out[1][k])); g[i] = m > .999 ? .999 / m : 1; }
    return { out, g };
  };
  try {
    const n1 = Math.round(from * RATE); prev = await raw(n1); node = prev.g[0];
    for (let n0 = n1; n0 < total; n0 += block) {
      const next = n0 + block < total ? await raw(n0 + block) : { g: [1] }, { out, g } = prev;
      for (let i = 0; i < g.length; i++) {
        const to = Math.min(g[i], i + 1 < g.length ? g[i + 1] : next.g[0], node + .004);
        if (node < 1 || to < 1) for (let k = 0; k < FR; k++) { const v = node + (to - node) * k / FR; out[0][i * FR + k] *= v; out[1][i * FR + k] *= v; }
        node = to;
      }
      const n = Math.min(block, total - n0);
      yield { t: n0 / RATE, n, ch: n === block ? out : out.map((c) => c.slice(0, n)) };
      prev = next;
    }
  } finally { for (const r of open.values()) await r.close(); }
}

// Рисунок громкости (20 точек в секунду) и удары ритма.
export async function analyze(file, isVideo) {
  const res = [], low = [], all = []; let y1 = 0, y2 = 0;
  for await (const p of pieces(file, 0, Infinity, isVideo)) {
    const n = p.ch[0].length, step = p.rate / 20;
    for (let i = 0; i < n; i += 4) { const k = ((p.ts * p.rate + i) / step) | 0; if (k >= 0) { const s = (p.ch[0][i] + p.ch[1][i]) / 2, a = 1 - Math.exp(-2 * Math.PI * 160 * 4 / p.rate), j = ((p.ts * p.rate + i) / p.rate * 100) | 0; y1 += a * (s - y1); y2 += a * (y1 - y2); low[j] = (low[j] || 0) + y2 * y2; all[j] = (all[j] || 0) + s * s; const v = Math.abs(p.ch[0][i]); if (!(res[k] >= v)) res[k] = v; } }
  }
  return { peaks: Array.from(res, (v) => v || 0), beats: findBeats(low, all) };
}
function findBeats(low, all) {
  const n = all.length; if (n < 300) return [];
  const on = new Float32Array(n), db = (a, i) => Math.log(1e-3 + Math.sqrt((a[i] || 0) / 120));
  for (let i = 2; i < n; i++) on[i] = Math.max(0, db(low, i) - db(low, i - 2)) * 1.5 + Math.max(0, db(all, i) - db(all, i - 2));
  let m = 0; for (const v of on) m += v; m /= n; let sd = 0; for (const v of on) sd += (v - m) ** 2; sd = Math.sqrt(sd / n); if (sd < .02) return [];
  for (let i = 0; i < n; i++) on[i] = Math.min(6, on[i] / sd);
  const ac = (L) => { let s = 0; for (let i = L; i < n; i++) s += on[i] * on[i - L]; return s / (n - L); };
  const score = (L) => Math.max(ac(L - 1), ac(L), ac(L + 1)); let P = 50, top = 0; // темп от 65 до 185 ударов в минуту
  for (let L = 32; L <= 92; L++) { const v = (score(L) + .5 * score(2 * L)) * Math.exp(-.5 * (Math.log2(L / 50) / .7) ** 2); if (v > top) { top = v; P = L; } }
  const S = new Float32Array(n), from = new Int32Array(n).fill(-1), a = Math.round(P * .6), b = Math.round(P * 1.6), cost = Array.from({ length: b + 1 }, (_, k) => k ? 60 * Math.log(k / P) ** 2 : 0);
  for (let i = 0; i < n; i++) { let best = 0; for (let k = a; k <= b && k <= i; k++) { const v = S[i - k] - cost[k]; if (v > best) { best = v; from[i] = i - k; } } S[i] = best + on[i]; }
  let i = n - 1; for (let k = Math.max(0, n - b); k < n; k++) if (S[k] > S[i]) i = k;
  const r = []; for (; i >= 0; i = from[i]) r.push(i / 100); return r.reverse();
}
