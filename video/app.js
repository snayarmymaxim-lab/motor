import { Renderer, FX0, FONT, TRANS, EFFECTS, layoutText } from './render.js';
import { clipLen, layout, total, at, clipFade, songLen, songGain, textsAt, frame, spread, plainFx, look, beats, beatCut } from './model.js';
import { openVisual, makeThumbs, openSong, makePeaks } from './media.js';
import { plan, exportVideo, Cancelled } from './export.js';
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from 'mediabunny';

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null)); return e; };
const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + n); s.append(u); return s; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Math.random().toString(36).slice(2, 9);
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MIN = .1;

const media = new Map();
let P = { aspect: 'orig', fit: 'blur', clips: [], songs: [], texts: [], hand: false };
let sel = null; // { k: 'clips' | 'songs' | 'texts', id }
let panel = null, t = 0, playing = false, pps = 40, busyExport = false;
const get = () => sel && P[sel.k].find((x) => x.id === sel.id) || null;

// ---------- история ----------
let past = [], future = [], snap = JSON.stringify(P);
function commit() { const s = JSON.stringify(P); if (s !== snap) { past.push(snap); if (past.length > 100) past.shift(); future = []; snap = s; } refresh(); }
function jump(from, to) { if (!from.length) return; pause(); to.push(snap); snap = from.pop(); P = JSON.parse(snap); if (!get()) { sel = null; panel = null; } t = Math.min(t, total(P)); refresh(); }
$('undo').onclick = () => jump(past, future); $('redo').onclick = () => jump(future, past);

// ---------- просмотр ----------
let gl, glErr;
try { gl = new Renderer($('view')); gl.onrestore = () => draw(); } catch (e) { glErr = e; }
let ctx = null, clock = 0, raf = 0;
const pool = [0, 1].map(() => { const el = h('video', { playsinline: true, 'webkit-playsinline': true, preload: 'auto' }); el.muted = true; el.preservesPitch = el.webkitPreservesPitch = false; $('pool').append(el); const p = { el, media: null, clip: null, gain: null, want: null }; el.addEventListener('seeked', () => { if (p.want != null) { const w = p.want; p.want = null; seekEl(p, w); } else if (!playing) draw(); }); el.addEventListener('loadeddata', () => { if (!playing) draw(); }); return p; });
let active = null;
const songEls = new Map();

function audioOn() { // вызывается из нажатия: телефоны разрешают звук только так
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* не везде есть */ }
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (const p of pool) { p.gain = ctx.createGain(); ctx.createMediaElementSource(p.el).connect(p.gain).connect(ctx.destination); p.el.muted = false; }
  }
  if (ctx.state !== 'running') ctx.resume();
  for (const p of pool) if (!p.free && p.media) { p.free = true; p.el.play().then(() => { if (!playing || active !== p) { p.el.pause(); if (p.ready) seekEl(p, p.at); } }).catch(() => { p.free = false; }); }
  for (const s of P.songs) { const e = songEl(s); if (!e.free) { e.free = true; e.el.play().then(() => { if (!playing || !e.on) e.el.pause(); }).catch(() => { e.free = false; }); } }
}
function songEl(s) {
  let e = songEls.get(s.id);
  if (!e) { const el = new Audio(); el.preload = 'auto'; el.src = media.get(s.media).url; const g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(el).connect(g).connect(ctx.destination); e = { el, g, on: false }; songEls.set(s.id, e); }
  return e;
}
function seekEl(p, time) { if (p.el.readyState < 1) { p.el.addEventListener('loadedmetadata', () => seekEl(p, time), { once: true }); return; } if (p.el.seeking) { p.want = time; return; } if (Math.abs(p.el.currentTime - time) > .004) p.el.currentTime = time; }
function playerFor(x, keep) {
  const m = media.get(x.c.media);
  let p = pool.find((q) => q.clip === x.c.id && q.media === m.id && q !== keep) || pool.find((q) => q.media === m.id && q !== keep) || pool.find((q) => q !== keep && (keep || q !== active)) || pool[0];
  if (p.media !== m.id) { p.el.pause(); p.media = m.id; p.want = null; p.el.src = m.url; p.el.load(); }
  p.clip = x.c.id; if (p.el.playbackRate !== x.c.speed) { p.el.defaultPlaybackRate = p.el.playbackRate = x.c.speed; }
  return p;
}
const srcTime = (x, tt) => clamp(x.c.in + (tt - x.start) * x.c.speed, x.c.in, Math.max(x.c.in, x.c.out - .01));

let edge = null; // кадр, который показываем во время подрезки
function sizeView() {
  const box = $('stage').getBoundingClientRect(), f = P.clips.length ? frame(P, media) : { w: 16, h: 9 };
  const k = Math.min(box.width / f.w, box.height / f.h), w = Math.floor(f.w * k), hh = Math.floor(f.h * k), d = Math.min(2, devicePixelRatio || 1);
  const c = $('view'); c.style.width = w + 'px'; c.style.height = hh + 'px';
  const q = Math.min(1, 1600 / Math.max(w * d, hh * d));
  if (gl) gl.size(Math.max(2, Math.round(w * d * q)), Math.max(2, Math.round(hh * d * q)));
}
function draw() {
  if (!gl || busyExport) return;
  const x = at(P, t); if (!x) return;
  const m = media.get(x.c.media); let ready = true; const view = look(P, media, x, t);
  if (view.tr) { // последний кадр прошлого куска
    const y = layout(P).find((q) => Math.abs(q.end - x.start) < 1e-6 && q.c !== x.c), s = y && tail(y.c);
    if (!s) view.tr = null; else { const o = look(P, media, y, y.end - .001), key = JSON.stringify([tailKey(y.c), o, gl.canvas.width, gl.canvas.height]); if (gl.held !== key) { gl.upload(s, s.width, s.height, 0, false, media.get(y.c.media).kind === 'image'); gl.hold(key, o); } }
  }
  if (m.kind === 'image') gl.upload(m.bmp, m.w, m.h, 0, false, true);
  else {
    const p = playing && active && active.clip === x.c.id ? active : playerFor(x), el = p.el;
    if (!playing) { active = p; seekEl(p, edge != null ? edge : srcTime(x, t)); }
    if (el.readyState >= 2 && el.videoWidth && !el.seeking) { gl.upload(el, el.videoWidth, el.videoHeight); x.c.shown = undefined; }
    else if (playing) return; // новый кусок ещё просыпается: держим прошлый кадр, а не чёрный
    else { ready = still && still.id === m.id && (gl.upload(still.c, still.c.width, still.c.height), true); if (!playing) askStill(m, edge != null ? edge : srcTime(x, t)); if (!ready && gl.hasSrc && drawn === m.id) ready = true; }
  }
  if (ready) drawn = m.id; else { gl.clear(); return; }
  gl.draw({ ...view, texts: textsAt(P, t) });
}
const tails = new Map(), tailKey = (c) => c.media + ':' + c.out.toFixed(3);
function tail(c) { const m = media.get(c.media); return m.kind === 'image' ? m.bmp : tails.get(tailKey(c)) || null; }
let tailing = false;
async function getTails() { // заранее достаём кадры, из которых начинаются переходы
  if (tailing) return; tailing = true;
  try { for (let again = true; again;) { again = false;
    for (let i = 1; i < P.clips.length; i++) { const c = P.clips[i - 1], k = tailKey(c), m = media.get(c.media); if (P.clips[i].tr === 'none' || m.kind === 'image' || tails.has(k)) continue;
      while (playing || busyExport || drag) await new Promise((r) => setTimeout(r, 200));
      const input = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS });
      try { const q = Math.min(1, 1280 / Math.max(m.w, m.h)), r = await new CanvasSink(await input.getPrimaryVideoTrack(), { width: Math.round(m.w * q), height: Math.round(m.h * q), fit: 'fill' }).getCanvas(Math.max(0, c.out - .02)); tails.set(k, r ? r.canvas : null); } catch (e) { tails.set(k, null); console.warn(e); } finally { input.dispose(); }
      if (tails.size > 60) tails.delete(tails.keys().next().value);
      again = true; if (!playing) draw(); break; } } } finally { tailing = false; }
}
// Запасной путь: если телефон не показывает кадр до нажатия «Играть», достаём его сами.
let drawn = null, still = null, stillWait = 0;
function askStill(m, time) {
  clearTimeout(stillWait);
  stillWait = setTimeout(async () => {
    const p = pool.find((q) => q.media === m.id); if (playing || busyExport || !p || p.el.readyState >= 2) return;
    const input = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS });
    try { const r = await new CanvasSink(await input.getPrimaryVideoTrack(), { width: Math.round(m.w * Math.min(1, 960 / Math.max(m.w, m.h))), fit: 'fill' }).getCanvas(time); if (r && !playing) { still = { id: m.id, c: r.canvas }; draw(); } } catch (e) { console.warn(e); } finally { input.dispose(); }
  }, 350);
}

function syncSongs(run) {
  if (!ctx) return;
  for (const [id, e] of songEls) if (!P.songs.some((s) => s.id === id)) { e.el.pause(); e.el.removeAttribute('src'); e.g.disconnect(); songEls.delete(id); }
  for (const s of P.songs) {
    const e = songEl(s), inside = run && t >= s.start && t < s.start + songLen(s);
    if (inside) {
      const want = s.in + t - s.start;
      if (!e.on || Math.abs(e.el.currentTime - want) > .25) { if (Math.abs(e.el.currentTime - want) > .03) e.el.currentTime = want; }
      if (e.el.paused) e.el.play().catch(() => {});
      e.g.gain.setTargetAtTime(songGain(s, t), ctx.currentTime, .015);
    } else if (e.on || !e.el.paused) { e.el.pause(); e.g.gain.value = 0; }
    e.on = inside;
  }
}
// Время ведут часы, а не видео: песня идёт ровно, даже если следующий кусок замешкался.
let rolling = false, began = 0;
function prep(x, keep) { const p = playerFor(x, keep); p.el.pause(); p.roll = false; p.ready = x.c.id; p.at = x.c.in; if (p.gain) p.gain.gain.value = 0; seekEl(p, x.c.in); return p; }
function follow(p, x, now) { // видео догоняет часы: чуть быстрее или медленнее, без перемотки
  const el = p.el; if (el.seeking || p.want != null || el.readyState < 2 || el.ended) return;
  if (el.paused) el.play().catch(() => {});
  const err = (x.c.in + (t - x.start) * x.c.speed - el.currentTime) / x.c.speed;
  if (Math.abs(err) > .5) { if (now - (p.jump || 0) > 1500) { p.jump = now; seekEl(p, Math.min(x.c.out - .01, srcTime(x, t) + .1 * x.c.speed)); } return; }
  p.chase = Math.abs(err) > (p.chase ? .015 : .05);
  const rate = x.c.speed * (p.chase ? 1 + clamp(err, -.08, .08) : 1); if (Math.abs(el.playbackRate - rate) > .004) el.playbackRate = rate;
}
function play() {
  if (!P.clips.length || playing || busyExport) return;
  if (t >= total(P) - .05) t = 0;
  playing = true; still = null; active = null; rolling = false; began = clock = performance.now();
  for (const p of pool) { p.ready = null; p.roll = false; }
  { const L = layout(P), i = L.findIndex((q) => q.c.id === at(P, t).c.id), v = (q) => q && media.get(q.c.media).kind === 'video', cur = v(L[i]) ? playerFor(L[i]) : null; if (cur) seekEl(cur, srcTime(L[i], t)); if (v(L[i + 1])) prep(L[i + 1], cur); }
  audioOn(); // оба плеера уже заряжены, поэтому телефон разрешит звук сразу обоим
  playIcon(); raf = requestAnimationFrame(tick);
}
function pause() { if (!playing) return; playing = false; cancelAnimationFrame(raf); for (const p of pool) { p.el.pause(); p.roll = false; p.ready = null; } syncSongs(false); playIcon(); scrollToT(); draw(); }
function playIcon() { $('play').firstElementChild.firstElementChild.setAttribute('href', playing ? '#i-pause' : '#i-play'); $('play').setAttribute('aria-label', playing ? 'Пауза' : 'Играть'); }
$('play').onclick = () => playing ? pause() : play();
function tick(now) {
  if (!playing) return;
  const dt = clamp((now - clock) / 1000, 0, 1); clock = now;
  const T = total(P); if (rolling) t += dt;
  if (t >= T - .001) { t = T; pause(); return; }
  const x = at(P, t), isImg = media.get(x.c.media).kind === 'image';
  if (isImg) { if (active) { active.el.pause(); active = null; } rolling = true; }
  else {
    if (!active || active.clip !== x.c.id) {
      const old = active, p = playerFor(x); if (old && old !== p) old.el.pause();
      active = p; p.chase = false; if (p.el.playbackRate !== x.c.speed) p.el.playbackRate = x.c.speed;
      if (!p.roll) seekEl(p, srcTime(x, t)); p.roll = false; p.ready = null; if (p.el.paused) p.el.play().catch(() => {});
    }
    const p = active, el = p.el; p.gain.gain.value = x.c.vol * clipFade(x, t);
    if (!rolling) { // самый старт: ждём, пока картинка тронется
      if (!el.seeking && p.want == null && !el.paused && el.readyState >= 3 && el.currentTime > srcTime(x, t) + .001) { rolling = true; t = clamp(x.start + (el.currentTime - x.c.in) / x.c.speed, x.start, x.end - .001); }
      else if (now - began > 1500) rolling = true;
    } else follow(p, x, now);
  }
  const L = layout(P), i = L.findIndex((q) => q.c.id === x.c.id), nx = L[i + 1], left = x.end - t;
  if (nx && media.get(nx.c.media).kind === 'video' && rolling) {
    let p = pool.find((q) => q !== active && q.ready === nx.c.id);
    if (!p && (t - x.start > .4 || left < 2)) p = prep(nx, active);
    // Будим следующий кусок заранее, почти стоя на месте, чтобы на стыке он уже шёл.
    if (p && left < .45 && !p.roll && !p.el.seeking && p.want == null && p.el.readyState >= 2) { p.roll = true; p.gain.gain.value = 0; p.el.playbackRate = .1; p.el.play().catch(() => {}); }
  }
  syncSongs(rolling); draw(); scrollToT(); raf = requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- лента ----------
const tl = $('tl'), track = $('track'); let expect = 0;
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60 + 1e-9); return m + ':' + (s - m * 60 < 9.95 ? '0' : '') + (Math.min(59.9, s - m * 60)).toFixed(1).replace('.', ','); };
const mmss = (s) => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function showTime() { $('time').replaceChildren(h('b', {}, fmt(t)), ' из ' + fmt(total(P))); }
function scrollToT() { expect = Math.round(t * pps); if (Math.abs(tl.scrollLeft - expect) >= 1) tl.scrollLeft = expect; showTime(); }
function setT(v) { pause(); t = clamp(v, 0, total(P)); scrollToT(); draw(); }
tl.addEventListener('scroll', () => { if (playing || drag || Math.abs(tl.scrollLeft - expect) < 2) return; expect = tl.scrollLeft; t = clamp(expect / pps, 0, total(P)); showTime(); draw(); }, { passive: true });
tl.addEventListener('pointerdown', (e) => {
  if (playing) pause();
  if (e.pointerType !== 'mouse' || e.button || e.target.closest('.h,.plus,.cut,.hint,.it.song.sel,.it.text.sel')) return;
  const x0 = e.clientX, s0 = tl.scrollLeft; let moved = false; // мышкой ленту тянем, как пальцем
  const mv = (q) => { if (Math.abs(q.clientX - x0) > 4) moved = true; if (moved) tl.scrollLeft = s0 - (q.clientX - x0); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) addEventListener('click', (q) => { q.stopPropagation(); q.preventDefault(); }, { capture: true, once: true }); setTimeout(() => {}, 0); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
tl.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tl.scrollLeft += e.deltaY; } }, { passive: false });
tl.addEventListener('click', (e) => { if (e.target.closest('button,.h')) return; const x = e.clientX - track.getBoundingClientRect().left - tl.clientWidth / 2; const v = x / pps; select(null); if (v >= 0 && v <= total(P)) setT(v); });
function zoom(k) { pps = clamp(pps * k, 2, 400); drawTimeline(); scrollToT(); }
$('zin').onclick = () => zoom(1.5); $('zout').onclick = () => zoom(1 / 1.5);
{ // щипок двумя пальцами
  const pts = new Map(); let d0 = 0, z0 = 0;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.max(20, Math.abs(a - b)); };
  tl.addEventListener('touchstart', (e) => { pts.clear(); for (const q of e.touches) pts.set(q.identifier, q.clientX); if (pts.size === 2) { d0 = dist(); z0 = pps; } }, { passive: true });
  tl.addEventListener('touchmove', (e) => { if (e.touches.length !== 2) return; e.preventDefault(); for (const q of e.touches) pts.set(q.identifier, q.clientX); zoom(z0 * dist() / d0 / pps); }, { passive: false });
}
function rows(list, s, e) { const ends = []; return list.map((x) => { let r = ends.findIndex((v) => v <= s(x) + .001); if (r < 0) r = ends.length; ends[r] = e(x); return r; }); }
let fitted = false;
function drawTimeline() {
  const T = total(P), kids = [], vw = tl.clientWidth / 2;
  const S = P.songs, X = P.texts, sr = rows(S, (s) => s.start, (s) => s.start + songLen(s)), xr = rows(X, (s) => s.start, (s) => s.end);
  const y1 = 24, y2 = y1 + 64, songsH = (S.length ? Math.max(...sr) + 1 : 1) * 42, y3 = y2 + songsH, end = Math.max(T, ...S.map((s) => s.start + songLen(s)), 0);
  track.style.width = T * pps + 'px'; track.style.height = y3 + (X.length ? (Math.max(...xr) + 1) * 36 : 0) + 6 + 'px';
  const left = (s) => vw + s * pps;
  const step = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((v) => v * pps >= 56) || 1200;
  for (let s = 0; s <= T + 1e-6; s += step) kids.push(h('span', { class: 'tick', style: `left:${left(s)}px` }, step < 1 ? s.toFixed(1).replace('.', ',') : mmss(s)));
  const item = (k, x, s, len, top, label, inner) => {
    const on = sel && sel.id === x.id, w = Math.max(6, len * pps - (k === 'clips' ? 2 : 0));
    const b = h('button', { class: `it ${k.slice(0, -1)}${on ? ' sel' : ''}`, style: `left:${left(s)}px;top:${top}px;width:${w}px`, 'aria-pressed': !!on + '', 'aria-label': label, onclick: () => { if (!wasDrag) select(on ? null : { k, id: x.id }); } }, h('span', { class: 'in' }, ...inner), );
    if (on) { for (const side of ['l', 'r']) b.append(h('i', { class: 'h ' + side, onpointerdown: (e) => trim(e, k, x, side) })); if (k !== 'clips') b.onpointerdown = (e) => move(e, k, x); }
    kids.push(b);
  };
  for (const { c, start } of layout(P)) {
    const m = media.get(c.media), w = clipLen(c) * pps, tw = Math.max(56 * clamp(m.w / m.h, .6, 1.8), w / 80), inner = [];
    if (m.thumbs.length) for (let px = 0; px < w; px += tw) { const st = c.in + px / pps * c.speed; let b = m.thumbs[0]; for (const q of m.thumbs) if (q.t <= st + .01) b = q; inner.push(h('span', { class: 'th', style: `left:${px}px;width:${tw + 1}px;background-image:url(${b.url})` })); }
    const tags = [c.eff !== 'none' && EFFECTS.find((q) => q[0] === c.eff)[1].toLowerCase(), c.speed !== 1 && '×' + String(c.speed).replace('.', ','), !plainFx(c.fx) && 'картинка', m.audio && !c.vol && 'без звука'].filter(Boolean).join(' · ');
    if (tags) inner.push(h('span', { class: 'lb' }, tags));
    item('clips', c, start, clipLen(c), y1, `Кусок «${m.name}», ${fmt(clipLen(c))}`, inner);
  }
  layout(P).forEach((q, i, L) => { // кнопка перехода на стыке
    if (!i || sel && sel.k === 'clips' || (q.end - q.start) * pps < 34 || (L[i - 1].end - L[i - 1].start) * pps < 34) return;
    kids.push(h('button', { class: 'cut' + (q.c.tr !== 'none' ? ' on' : ''), style: `left:${left(q.start) - 15}px;top:${y1 + 14}px`, 'aria-label': 'Переход между кусками', onclick: () => { cutId = q.c.id; sel = null; panel = 'trans'; setT(q.start); refresh(); } }, icon('trans')));
  });
  kids.push(h('button', { class: 'plus', style: `left:${left(T) + 22}px;top:${y1}px`, 'aria-label': 'Добавить видео или фото', onclick: () => $('fv').click() }, icon('plus')));
  S.forEach((s, i) => {
    const m = media.get(s.media), len = songLen(s), w = len * pps, inner = [];
    if (m.peaks && m.peaks.length) { const c = document.createElement('canvas'), n = c.width = clamp(Math.round(w), 1, 3000); c.height = 44; const g = c.getContext('2d'); g.fillStyle = '#8ff0b8'; for (let px = 0; px < n; px += 3) { const a = (s.in + px / n * len) * 20 | 0, b = Math.max(a + 1, (s.in + (px + 3) / n * len) * 20 | 0); let v = 0; for (let j = a; j < b; j++) v = Math.max(v, m.peaks[j] || 0); const hh = Math.max(2, v * 42 * Math.min(1, songGain(s, s.start + px / n * len))); g.fillRect(px, 44 - hh, 2, hh); } inner.push(c); }
    if (m.beats && pps > 18) { const g = document.createElement('canvas'), n = g.width = clamp(Math.round(w), 1, 3000); g.height = 44; const q = g.getContext('2d'); q.fillStyle = '#ffc821'; for (const b of m.beats) if (b >= s.in && b < s.out) q.fillRect((b - s.in) / len * n - 1, 36, 2.5, 8); inner.push(g); }
    inner.push(h('span', { class: 'lb' }, m.name));
    if (s.start + len > T) inner.push(h('span', { class: 'late', style: `width:${Math.min(w, (s.start + len - T) * pps)}px` }));
    item('songs', s, s.start, len, y2 + sr[i] * 42, `Песня «${m.name}»`, inner);
  });
  if (!S.length) kids.push(h('button', { class: 'hint', style: `left:${left(0)}px;top:${y2}px`, onclick: () => $('fa').click() }, 'Добавить музыку'));
  X.forEach((x, i) => item('texts', x, x.start, x.end - x.start, y3 + xr[i] * 36, `Текст «${x.text}»`, [h('span', { class: 'lb' }, x.text)]));
  track.replaceChildren(...kids);
}
let drag = false, wasDrag = false;
function dragging(e, mv, done) {
  e.stopPropagation(); e.preventDefault(); const x0 = e.clientX, id = e.pointerId; let on = false; pause();
  const m = (q) => { if (q.pointerId !== id) return; if (!on && Math.abs(q.clientX - x0) < 4) return; on = drag = true; mv((q.clientX - x0) / pps); drawTimeline(); };
  const up = (q) => { if (q.pointerId !== id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); drag = false; edge = null; if (on) { wasDrag = true; setTimeout(() => { wasDrag = false; }, 60); done && done(); commit(); } };
  addEventListener('pointermove', m); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
function snapTo(v, skip) { // липнет к началу, стыкам, соседним песням и бегунку
  const pts = [0, t, total(P), ...layout(P).map((x) => x.end), ...(skip && P.songs.some((s) => s.id === skip) ? [] : beats(P, media)), ...P.songs.filter((s) => s.id !== skip).flatMap((s) => [s.start, s.start + songLen(s)])];
  let b = v, d = 8 / pps; for (const q of pts) if (Math.abs(q - v) < d) { d = Math.abs(q - v); b = q; } return b;
}
function snapBeat(v) { let b = v, d = 8 / pps; for (const q of beats(P, media)) if (Math.abs(q - v) < d) { d = Math.abs(q - v); b = q; } return b; }
function trim(e, k, x, side) {
  const o = { ...x };
  if (k === 'clips') {
    const m = media.get(x.media), start = layout(P).find((q) => q.c.id === x.id).start;
    dragging(e, (d) => {
      if (side === 'l') x.in = clamp(o.in + d * x.speed, 0, o.out - MIN * x.speed); else x.out = clamp(o.in + (snapBeat(start + clipLen(o) + d) - start) * x.speed, o.in + MIN * x.speed, m.dur);
      if (m.kind === 'image' && side === 'l') { x.in = 0; x.out = clamp(o.out - d, MIN, m.dur); }
      const keep = t; t = side === 'l' ? start : start + clipLen(x) - .01; edge = side === 'l' ? x.in : Math.max(x.in, x.out - .03); draw(); t = keep;
    }, () => { t = side === 'l' ? start : Math.max(start, start + clipLen(x) - .04); auto(); });
  } else if (k === 'songs') {
    const m = media.get(x.media);
    dragging(e, (d) => { if (side === 'l') { const s = snapTo(o.start + d, x.id), dd = clamp(s - o.start, Math.max(-o.in, -o.start), songLen(o) - MIN); x.start = o.start + dd; x.in = o.in + dd; } else { const en = snapTo(o.start + songLen(o) + d, x.id); x.out = clamp(o.in + en - o.start, o.in + MIN, m.dur); } P.hand = true; });
  } else dragging(e, (d) => { if (side === 'l') x.start = clamp(snapTo(o.start + d), 0, o.end - MIN); else x.end = Math.max(o.start + MIN, snapTo(o.end + d)); });
}
function move(e, k, x) {
  if (e.button) return; const o = { ...x }, len = k === 'songs' ? songLen(x) : x.end - x.start;
  dragging(e, (d) => { let s = snapTo(o.start + d, x.id); if (s === o.start + d) { const q = snapTo(o.start + d + len, x.id); if (q !== o.start + d + len) s = q - len; } s = Math.max(0, s); x.start = s; if (k === 'songs') P.hand = true; else x.end = s + len; });
}
const auto = () => { if (!P.hand) spread(P, media); }; // пока песни не двигали руками, раскладываем сами

// ---------- действия ----------
function select(s) { sel = s; if (!s && panel !== 'fx' && panel !== 'format' && panel !== 'auto') panel = null; else if (s) panel = null; refresh(); }
const fresh = (m) => ({ id: uid(), media: m.id, in: 0, out: m.kind === 'image' ? 3 : m.dur, speed: 1, vol: 1, rot: 0, flip: false, fin: 0, fout: 0, fx: { ...FX0 }, tr: 'none', trd: .5, eff: 'none', effk: .6, zoom: 1, px: 0, py: 0 });
let busyN = 0; const busy = (s) => { $('busy').hidden = !s; if (s) $('busy').textContent = s; };
async function addVisual(files) {
  pause(); const made = []; let i = 0; busyN++;
  for (const f of files) { busy(files.length > 1 ? `Открываю ${++i} из ${files.length}` : 'Открываю видео'); try { const m = await openVisual(f); media.set(m.id, m); made.push(m); } catch (e) { console.warn(e); toast(`${f.name}: ${e.message}`, 7000); } }
  if (!--busyN) busy(null);
  if (!made.length) return;
  const start = P.clips.length === 0; let pos = P.clips.length;
  if (sel && sel.k === 'clips') pos = P.clips.findIndex((c) => c.id === sel.id) + 1;
  P.clips.splice(pos, 0, ...made.map(fresh)); auto();
  if (start) { pps = clamp((tl.clientWidth || innerWidth) * .8 / total(P), 4, 80); t = 0; } else t = layout(P)[pos].start;
  sel = null; panel = null; commit();
  const v = made.find((m) => m.kind === 'video'); if (v) toast(`${v.w}×${v.h}, ${Math.round(v.fps)} кадров/с`);
  for (const m of made) await makeThumbs(m, drawTimeline, async () => { while (playing || busyExport) await new Promise((r) => setTimeout(r, 300)); }).catch((e) => console.warn(e));
}
async function addSongs(files) {
  if (!P.clips.length) { toast('Сначала добавь видео или фото, потом музыку.'); return; }
  pause(); const made = []; busyN++; busy('Открываю музыку');
  for (const f of files) try { const m = await openSong(f); media.set(m.id, m); made.push(m); } catch (e) { console.warn(e); toast(`${f.name}: ${e.message}`, 7000); }
  if (!--busyN) busy(null); if (!made.length) return;
  for (const m of made) {
    const T = total(P), end = Math.max(0, ...P.songs.map((s) => s.start + songLen(s)));
    P.songs.push({ id: uid(), media: m.id, start: P.hand ? (end < T - .5 ? end : Math.min(t, Math.max(0, T - 1))) : 0, in: 0, out: m.dur, vol: 1, fin: 0, fout: 0 });
  }
  auto(); const s = P.songs[P.songs.length - 1]; sel = made.length === 1 && P.songs.length === 1 ? { k: 'songs', id: s.id } : null; panel = sel ? 'song' : null; commit();
  if (P.songs.length > 1) toast(P.hand ? 'Песня добавлена. Двигай её по ленте.' : 'Песни разложены по ролику с плавным переходом.');
  for (const m of made) m.ready = makePeaks(m);
  for (const m of made) { await m.ready; if (m.badAudio) toast(`«${m.name}»: браузер не может разобрать этот звук, в готовый ролик он не попадёт.`, 7000); drawTimeline(); }
}
$('fv').onchange = $('fa').onchange = $('fav').onchange = (e) => { const f = [...e.target.files], id = e.target.id; e.target.value = ''; if (f.length) id === 'fv' ? addVisual(f) : addSongs(f); };
document.querySelector('[data-act=add]').onclick = () => $('fv').click();
const isAudio = (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(f.name);
let dragN = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragN++; $('drop').hidden = false; } }); addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('drop').hidden = true; } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); dragN = 0; $('drop').hidden = true; if (busyExport) return; const f = [...e.dataTransfer.files], a = f.filter(isAudio), v = f.filter((x) => !isAudio(x)); if (v.length) await addVisual(v); if (a.length) addSongs(a); });

function split() {
  pause();
  if (sel && sel.k === 'songs') {
    const s = get(), d = t - s.start; if (d < MIN || d > songLen(s) - MIN) return toast('Поставь бегунок на то место песни, где резать.');
    const b = { ...s, id: uid(), start: t, in: s.in + d, fin: 0 }; s.out = s.in + d; s.fout = 0; P.songs.splice(P.songs.indexOf(s) + 1, 0, b); P.hand = true; sel = { k: 'songs', id: b.id };
  } else {
    const x = at(P, t), d = t - x.start; if (d < MIN || x.end - t < MIN) return toast('Поставь бегунок внутрь куска, где резать.');
    const c = x.c, b = { ...c, fx: { ...c.fx }, id: uid(), in: c.in + d * c.speed, fin: 0, tr: 'none' }; c.out = b.in; c.fout = 0; P.clips.splice(P.clips.indexOf(c) + 1, 0, b); sel = { k: 'clips', id: b.id };
    if (media.get(c.media).kind === 'image') { b.out -= b.in; b.in = 0; }
  }
  commit();
}
function del() { if (!sel) return; pause(); const l = P[sel.k]; l.splice(l.findIndex((x) => x.id === sel.id), 1); if (sel.k === 'songs' && !l.length) P.hand = false; if (sel.k !== 'texts') auto(); sel = null; panel = null; t = Math.min(t, total(P)); commit(); }
function dup() {
  pause(); const x = get(), l = P[sel.k], b = { ...x, id: uid() }; if (x.fx) b.fx = { ...x.fx };
  if (sel.k === 'songs') { b.start = x.start + songLen(x); P.hand = true; } if (sel.k === 'texts') { b.start = x.end; b.end = x.end + x.end - x.start; }
  l.splice(l.indexOf(x) + 1, 0, b); if (sel.k === 'clips') auto(); sel = { k: sel.k, id: b.id }; commit();
}
function shift(d) { pause(); const l = P.clips, i = l.findIndex((c) => c.id === sel.id), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; t = layout(P)[j].start; commit(); }
function addText() { pause(); const T = total(P), s = Math.min(t, Math.max(0, T - .5)), x = { id: uid(), text: 'Текст', start: s, end: Math.min(T, s + 3), x: .5, y: .5, size: 11, color: '#ffffff', style: 'shadow', anim: 'none' }; P.texts.push(x); t = s; sel = { k: 'texts', id: x.id }; panel = 'text'; commit(); const a = $('panel').querySelector('textarea'); if (a) { a.focus(); a.select(); } }

// ---------- кнопки и ползунки ----------
function tool(ic, name, fn, on, off) { return h('button', { class: on ? 'on' : '', onclick: fn, disabled: !!off }, icon(ic), name); }
const open = (n) => () => { panel = panel === n ? null : n; refresh(); };
function drawTools() {
  const T = $('tools'), x = get(); let k;
  if (!x) k = [tool('plus', 'Видео', () => $('fv').click()), tool('music', 'Музыка', () => P.songs.length ? open('music')() : $('fa').click(), panel === 'music'), tool('auto', 'Авто', open('auto'), panel === 'auto'), tool('fx', 'Картинка', open('fx'), panel === 'fx'), tool('cut', 'Разрезать', split), tool('text', 'Текст', addText), tool('frame', 'Формат', open('format'), panel === 'format')];
  else {
    const back = h('button', { class: 'back', 'aria-label': 'Снять выделение', onclick: () => select(null) }, icon('back'));
    const tail = [tool('copy', 'Копия', dup), tool('del', 'Удалить', del)], i = P.clips.indexOf(x), m = media.get(x.media);
    if (sel.k === 'clips') k = [back, tool('fx', 'Картинка', open('fx'), panel === 'fx'), tool('auto', 'Эффект', open('eff'), panel === 'eff'), tool('cut', 'Разрезать', split), m.kind === 'video' && tool('speed', 'Скорость', open('speed'), panel === 'speed'), m.audio && tool('vol', 'Звук', open('vol'), panel === 'vol'), tool('fade', 'Плавность', open('fade'), panel === 'fade'), tool('turn', 'Кадр', open('turn'), panel === 'turn'), tool('left', 'Раньше', () => shift(-1), 0, i === 0), tool('right', 'Позже', () => shift(1), 0, i === P.clips.length - 1), ...tail].filter(Boolean);
    if (sel.k === 'songs') k = [back, tool('vol', 'Громкость', open('song'), panel === 'song'), tool('cut', 'Разрезать', split), ...tail];
    if (sel.k === 'texts') k = [back, tool('text', 'Изменить', open('text'), panel === 'text'), ...tail];
  }
  const sc = T.scrollLeft, same = T.dataset.k === (sel ? sel.id : ''); T.replaceChildren(...k); T.dataset.k = sel ? sel.id : ''; T.scrollLeft = same ? sc : 0;
}
function slider(name, val, min, max, step, show, set, reset) {
  const out = h('output', {}, show(val)), i = h('input', { type: 'range', min, max, step, 'aria-label': name });
  const paint = () => { const v = (i.value - min) / (max - min) * 100, z = min < 0 ? -min / (max - min) * 100 : 0; i.style.setProperty('--a', Math.min(v, z) + '%'); i.style.setProperty('--p', Math.max(v, z) + '%'); };
  i.value = val; paint();
  i.oninput = () => { let v = +i.value; if (reset != null && Math.abs(v - reset) < (max - min) * .015) { v = reset; i.value = v; } paint(); out.textContent = show(v); set(v); if (!playing) draw(); };
  i.onchange = () => { commit(); };
  return h('label', { class: 'row' }, name, i, out);
}
const chips = (list, cur, fn) => h('div', { class: 'chips' }, ...list.map(([v, n]) => h('button', { 'aria-pressed': (v === cur) + '', onclick: () => fn(v) }, n)));
const pct = (v) => Math.round(v * 100) + '%', sec = (v) => v ? v.toFixed(1).replace('.', ',') + ' с' : 'нет';
let cutId = null, peekT = 0;
function peek(from, to) { // сразу показать, как выглядит
  pause(); t = clamp(from, 0, total(P)); clearTimeout(peekT); setTimeout(async () => { for (let i = 0; i < 20 && tailing; i++) await new Promise((r) => setTimeout(r, 60)); if (playing) return; play(); peekT = setTimeout(() => { if (playing) { pause(); setT(Math.min(to, total(P))); } }, (to - from) * 1000 + 250); }, 30);
}
$('play').addEventListener('click', () => clearTimeout(peekT));
async function autoCut(style) {
  if (P.clips.length < 2) return toast('Для автомонтажа добавь хотя бы два видео или фото.');
  if (P.songs.length) { busy('Слушаю ритм песни'); await Promise.all(P.songs.map((s) => media.get(s.media).ready)); busy(null); }
  pause(); const n = { fast: 2, beat: 4, calm: 8 }[style], cut = beatCut(P, media, n, auto), set = { fast: ['zoom', 'slide', 'flash', 'spin', 'up', 'glitch'], calm: ['mix'], beat: null }[style];
  if (set) P.clips.forEach((c, i) => { c.tr = i ? set[(i - 1) % set.length] : 'none'; c.trd = style === 'calm' ? .8 : .4; const img = media.get(c.media).kind === 'image'; c.eff = style === 'fast' ? (img ? 'in' : 'pulse') : img ? (i % 2 ? 'out' : 'in') : 'none'; c.effk = style === 'fast' && !img ? .35 : .4; });
  t = 0; pps = clamp(Math.max((tl.clientWidth || innerWidth) * .8 / total(P), 60 / Math.min(...P.clips.map(clipLen))), 4, 120); commit(); toast(cut ? 'Готово: стыки попадают в ритм. Нажми «Играть».' : P.songs.length ? 'Ритм в песне не нашёлся, длину кусков не менял.' : 'Готово. Добавь песню, и стыки можно будет поставить в ритм.');
}
const ANIMS = [['none', 'Нет'], ['fade', 'Проявление'], ['pop', 'Прыжок'], ['up', 'Снизу'], ['type', 'Печать']];
const LOOKS = [['Как снято', {}], ['Кино', { dark: .12, contrast: .28, sat: -.15, warm: .12, vig: .35 }], ['Ночь', { dark: .42, contrast: .3, sat: -.1, warm: -.35, vig: .5 }], ['Сочно', { contrast: .18, sat: .4, bright: .05 }], ['Ч/б', { sat: -1, contrast: .3 }], ['Закат', { warm: .75, sat: .3, contrast: .12, vig: .25 }], ['Неон', { sat: .75, contrast: .4, dark: .15, warm: -.2 }], ['Мягкий', { contrast: -.25, bright: .12, sat: -.1, warm: .12 }], ['Драма', { contrast: .55, sat: -.45, dark: .2, vig: .6 }], ['Тёплый', { warm: .5, sat: .1 }], ['Холодный', { warm: -.5, contrast: .1 }]];
let panelKey = '';
function drawPanel() {
  const box = $('panel'), x = get(); let title = '', body = null;
  if (panel === 'fx') {
    const list = x && sel.k === 'clips' ? [x] : P.clips, f = list[0] && list[0].fx; if (!f) { panel = null; return drawPanel(); }
    title = x ? 'Картинка этого куска' : 'Картинка всего ролика';
    const S = (n, k, min, sh = pct) => slider(n, f[k], min, 1, .01, sh, (v) => { for (const c of list) c.fx[k] = v; }, 0);
    const cur = LOOKS.find(([, l]) => Object.keys(FX0).every((k) => (l[k] || 0) === f[k]));
    body = [chips(LOOKS.map(([n]) => [n, n]), cur && cur[0], (n) => { for (const c of list) c.fx = { ...FX0, ...LOOKS.find((l) => l[0] === n)[1] }; commit(); }),
      S('Затемнение', 'dark', 0), S('Контраст', 'contrast', -1), S('Яркость', 'bright', -1), S('Насыщенность', 'sat', -1), S('Теплота', 'warm', -1), S('Тёмные края', 'vig', 0),
      x && P.clips.length > 1 ? h('button', { class: 'wide', onclick: () => { for (const c of P.clips) c.fx = { ...x.fx }; commit(); toast('Применил ко всем кускам.'); } }, 'Применить ко всем кускам') : null];
  } else if (panel === 'auto') {
    title = 'Автомонтаж'; body = [h('p', { class: 'cap' }, 'Подрежет куски под удары песни и расставит переходы. Вернуть всё можно стрелкой «Отменить».'), h('button', { class: 'wide main', onclick: () => autoCut('fast') }, 'Динамично, как в TikTok'), h('button', { class: 'wide', onclick: () => autoCut('calm') }, 'Спокойно, с растворением'), h('button', { class: 'wide', onclick: () => autoCut('beat') }, 'Только попасть в ритм')];
  } else if (panel === 'trans') {
    const L = layout(P), i = L.findIndex((q) => q.c.id === cutId); if (i < 1) { panel = null; return drawPanel(); } const c = L[i].c, show = () => { commit(); if (c.tr !== 'none') peek(L[i].start - .6, L[i].start + c.trd + .4); };
    title = 'Переход'; body = [chips(TRANS, c.tr, (v) => { c.tr = v; show(); }), slider('Длина', c.trd, .2, 1.5, .05, sec, (v) => { c.trd = v; }), P.clips.length > 2 ? h('button', { class: 'wide', onclick: () => { P.clips.forEach((q, j) => { if (j) { q.tr = c.tr; q.trd = c.trd; } }); commit(); toast('Поставил на все стыки.'); } }, 'Поставить на все стыки') : null];
  } else if (x && panel === 'eff') {
    const q = layout(P).find((y) => y.c.id === x.id); title = 'Эффект'; body = [chips(EFFECTS, x.eff, (v) => { x.eff = v; commit(); if (v !== 'none') peek(q.start, Math.min(q.end, q.start + 2.5)); }), slider('Сила', x.effk, .1, 1, .01, pct, (v) => { x.effk = v; }), P.clips.length > 1 ? h('button', { class: 'wide', onclick: () => { for (const c of P.clips) { c.eff = x.eff; c.effk = x.effk; } commit(); toast('Применил ко всем кускам.'); } }, 'Применить ко всем кускам') : null];
  } else if (panel === 'music') {
    title = 'Музыка'; body = [h('button', { class: 'wide main', onclick: () => $('fa').click() }, 'Добавить песню с устройства'), h('button', { class: 'wide', onclick: () => $('fav').click() }, 'Взять звук из видео'),
      P.songs.length ? h('button', { class: 'wide', onclick: () => { P.hand = false; spread(P, media); commit(); toast('Готово: песни идут подряд на весь ролик.'); } }, 'Разложить песни по ролику') : null,
      P.clips.some((c) => media.get(c.media).audio) ? slider('Звук видео', P.clips.find((c) => media.get(c.media).audio).vol, 0, 2, .01, pct, (v) => { for (const c of P.clips) c.vol = v; }, 1) : null];
  } else if (panel === 'format') {
    title = 'Формат кадра'; body = [chips([['orig', 'Как снято'], ['9:16', '9:16 TikTok, Reels'], ['16:9', '16:9 YouTube'], ['1:1', '1:1'], ['4:5', '4:5'], ['21:9', '21:9 кино']], P.aspect, (v) => { P.aspect = v; commit(); }), h('p', { class: 'cap' }, 'Если картинка не заполняет кадр'), chips([['blur', 'Размытый фон'], ['fill', 'Увеличить'], ['fit', 'Чёрные поля']], P.fit, (v) => { P.fit = v; commit(); })];
  } else if (x && panel === 'speed') { title = 'Скорость'; const set = (v) => { const L = layout(P).find((q) => q.c.id === x.id), k = clamp((t - L.start) / (L.end - L.start), 0, 1); x.speed = v; const n = layout(P).find((q) => q.c.id === x.id); if (t >= L.start && t <= L.end) t = n.start + k * (n.end - n.start); auto(); commit(); }; body = [chips([[.25, '×0,25'], [.5, '×0,5'], [.75, '×0,75'], [1, 'Обычная'], [1.25, '×1,25'], [1.5, '×1,5'], [2, '×2'], [3, '×3'], [4, '×4']], x.speed, set), h('p', { class: 'cap' }, 'Высота звука меняется вместе со скоростью.')]; }
  else if (x && panel === 'vol') { title = 'Звук видео'; body = [slider('Громкость', x.vol, 0, 2, .01, pct, (v) => { x.vol = v; }, 1), P.clips.length > 1 ? h('button', { class: 'wide', onclick: () => { for (const c of P.clips) c.vol = x.vol; commit(); toast('Применил ко всем кускам.'); } }, 'Применить ко всем кускам') : null]; }
  else if (x && panel === 'fade') { title = 'Плавность'; const mx = Math.min(3, clipLen(x) / 2); body = [slider('Появление', Math.min(x.fin, mx), 0, mx, .05, sec, (v) => { x.fin = v; }), slider('Затухание', Math.min(x.fout, mx), 0, mx, .05, sec, (v) => { x.fout = v; }), P.clips.length > 1 ? h('button', { class: 'wide', onclick: () => { for (const c of P.clips) { c.fin = Math.min(x.fin, clipLen(c) / 2); c.fout = Math.min(x.fout, clipLen(c) / 2); } commit(); toast('Применил ко всем кускам.'); } }, 'Применить ко всем кускам') : null]; }
  else if (x && panel === 'turn') { title = 'Кадр'; body = [slider('Увеличить', x.zoom, 1, 4, .01, pct, (v) => { x.zoom = v; hold(x); }, 1), h('p', { class: 'cap' }, 'Увеличенную картинку двигай пальцем прямо в кадре.'), h('div', { class: 'chips' }, h('button', { onclick: () => { x.rot = (x.rot + 90) % 360; commit(); } }, 'Повернуть на 90°'), h('button', { 'aria-pressed': x.flip + '', onclick: () => { x.flip = !x.flip; commit(); } }, 'Зеркально'))]; }
  else if (x && panel === 'song') { const mx = Math.min(10, songLen(x) / 2); title = media.get(x.media).name; body = [slider('Громкость', x.vol, 0, 2, .01, pct, (v) => { x.vol = v; }, 1), slider('Нарастание', Math.min(x.fin, mx), 0, mx, .1, sec, (v) => { x.fin = v; P.hand = true; }), slider('Затухание', Math.min(x.fout, mx), 0, mx, .1, sec, (v) => { x.fout = v; P.hand = true; }), P.clips.some((c) => media.get(c.media).audio) ? slider('Звук видео', P.clips.find((c) => media.get(c.media).audio).vol, 0, 2, .01, pct, (v) => { for (const c of P.clips) c.vol = v; }, 1) : null, h('button', { class: 'wide', onclick: () => $('fa').click() }, 'Добавить ещё песню')]; }
  else if (x && panel === 'text') {
    title = 'Текст'; const a = h('textarea', { 'aria-label': 'Надпись', maxlength: 300 }); a.value = x.text; a.oninput = () => { x.text = a.value; draw(); }; a.onchange = commit;
    body = [a, chips([['shadow', 'С тенью'], ['outline', 'С обводкой'], ['plate', 'На плашке'], ['plain', 'Простой']], x.style, (v) => { x.style = v; commit(); }),
      h('p', { class: 'cap' }, 'Появление'), chips(ANIMS, x.anim, (v) => { x.anim = v; commit(); if (v !== 'none') peek(x.start, x.end); }),
      h('div', { class: 'chips' }, ...[['#ffffff', 'Белый'], ['#ffc821', 'Жёлтый'], ['#ff4636', 'Красный'], ['#ff6fb5', 'Розовый'], ['#8a4dff', 'Фиолетовый'], ['#39b5f2', 'Голубой'], ['#1fae5b', 'Зелёный'], ['#000000', 'Чёрный']].map(([c, n]) => h('button', { class: 'col', style: `--c:${c};background:${c}`, 'aria-label': n, 'aria-pressed': (x.color === c) + '', onclick: () => { x.color = c; commit(); } }))),
      slider('Размер', x.size, 3, 40, .5, (v) => String(Math.round(v)), (v) => { x.size = v; }), h('p', { class: 'cap' }, 'Двигай надпись пальцем прямо на картинке.')];
  } else panel = null;
  box.hidden = !panel; document.body.classList.toggle('pan', !!panel); if (!panel) { panelKey = ''; return; }
  const key = panel + (sel ? sel.id : ''), sc = key === panelKey ? box.scrollTop : 0, chipsX = key === panelKey ? [...box.querySelectorAll('.chips')].map((c) => c.scrollLeft) : [], foc = key === panelKey && box.contains(document.activeElement) ? [...box.querySelectorAll('button,input,textarea')].indexOf(document.activeElement) : -1;
  box.replaceChildren(h('div', { class: 'ph' }, h('b', {}, title), h('button', { onclick: () => { panel = null; refresh(); } }, 'Готово')), ...body.filter(Boolean)); box.scrollTop = sc; panelKey = key;
  box.querySelectorAll('.chips').forEach((c, i) => { c.scrollLeft = chipsX[i] || 0; }); if (foc >= 0) { const e = box.querySelectorAll('button,input,textarea')[foc]; if (e && e.tagName !== 'TEXTAREA') e.focus({ preventScroll: true }); }
}
function refresh() {
  const has = P.clips.length > 0;
  $('empty').hidden = has; $('edit').hidden = $('tools').hidden = !has; $('view').hidden = !has; $('save').disabled = !has; $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  if (!has) { panel = null; sel = null; }
  if (has) getTails(); drawPanel(); if (has) { drawTools(); drawTimeline(); scrollToT(); } sizeView(); if (!playing) draw();
}
new ResizeObserver(() => { sizeView(); if (P.clips.length) { drawTimeline(); scrollToT(); } if (!playing) draw(); }).observe($('stage'));

function hold(c) { const m = (c.zoom - 1) / 2; c.px = clamp(c.px, -m, m); c.py = clamp(c.py, -m, m); } // чтобы картинка не уехала из кадра
// Надпись двигаем прямо на картинке.
$('view').addEventListener('pointerdown', (e) => {
  const c = $('view'), r = c.getBoundingClientRect(), g = document.createElement('canvas').getContext('2d'), px = (e.clientX - r.left) / r.width * c.width, py = (e.clientY - r.top) / r.height * c.height;
  const hit = [...textsAt(P, t)].reverse().find((x) => { const L = layoutText(g, x, c.width, c.height), m = 14 * c.width / r.width; return Math.abs(px - L.cx) < L.w / 2 + m && Math.abs(py - L.cy) < L.h / 2 + m; });
  const c0 = !hit && sel && sel.k === 'clips' && get();
  if (c0 && c0.zoom > 1 && at(P, t).c === c0) { pause(); const ox = c0.px, oy = c0.py, pid = e.pointerId;
    const mv = (q) => { if (q.pointerId !== pid) return; c0.px = ox + (q.clientX - e.clientX) / r.width; c0.py = oy + (q.clientY - e.clientY) / r.height; hold(c0); draw(); };
    const up = (q) => { if (q.pointerId !== pid) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); commit(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); return; }
  if (!hit) { playing ? pause() : play(); return; }
  pause(); const id = hit.id; if (!sel || sel.id !== id) { sel = { k: 'texts', id }; panel = null; refresh(); }
  const x = get(), ox = x.x, oy = x.y, pid = e.pointerId;
  const mv = (q) => { if (q.pointerId !== pid) return; const s = (v) => Math.abs(v - .5) < .015 ? .5 : v; x.x = s(clamp(ox + (q.clientX - e.clientX) / r.width, 0, 1)); x.y = s(clamp(oy + (q.clientY - e.clientY) / r.height, 0, 1)); draw(); };
  const up = (q) => { if (q.pointerId !== pid) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); commit(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
addEventListener('keydown', (e) => {
  if ($('out').open || e.target.closest('textarea') || !P.clips.length) return;
  const range = e.target.type === 'range';
  if (e.ctrlKey || e.metaKey) { if (e.code === 'KeyZ') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); } return; }
  if (e.code === 'Space' && !e.target.closest('button:not(.it)')) { e.preventDefault(); $('play').click(); } else if (e.code === 'KeyS') split(); else if (e.code === 'Delete' || e.code === 'Backspace') del();
  else if (!range && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); setT(t + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); }
});
let toastT = 0; function toast(s, ms = 3200) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, ms); }

// ---------- готовый файл ----------
const opt = { quality: 'orig', codec: 'auto', mbps: 0 }; let job = null, last = null, planN = 0;
const NAMES = { avc: 'H.264', hevc: 'H.265', av1: 'AV1', vp9: 'VP9' };
const body = (...k) => $('outb').replaceChildren(...k.filter(Boolean));
$('save').onclick = () => { pause(); $('out').showModal(); setup(); };
$('out').addEventListener('cancel', (e) => { if (job) e.preventDefault(); });
$('out').addEventListener('close', () => { if (last) { const l = last; last = null; setTimeout(() => { URL.revokeObjectURL(l.url); l.drop(); }, 60000); } });
async function setup(err) {
  const n = ++planN; let pl = null, bad = err;
  $('outh').textContent = 'Готовый ролик'; body(h('p', { class: 'n' }, 'Проверяю, что умеет браузер'));
  try { pl = await plan(P, media, opt); } catch (e) { bad = e; } if (n !== planN || job) return;
  const T = total(P), hdr = P.clips.some((c) => media.get(c.media).hdr), low = P.clips.some((c) => { const m = media.get(c.media); return m.kind === 'video' && Math.min(m.w, m.h) < 2160; });
  const own = Math.min(...Object.values(frame(P, media))), Q = [['orig', 'Как снято'], ['2160', '4K'], ['1440', '2K'], ['1080', '1080p'], ['720', '720p']].filter(([v]) => v === 'orig' || +v !== own);
  body(
    pl && h('p', { class: 'size' }, `${pl.w}×${pl.h}`),
    pl && h('p', { class: 'n' }, pl.copy ? `${Math.round(pl.fps)} кадров/с, ${mmss(T)}. Картинка берётся из исходника как есть, без потери качества.` : `${Math.round(pl.fps)} кадров/с, ${mmss(T)}, до ${Math.round(pl.bitrate / 1e6)} Мбит/с, ${NAMES[pl.codec]}, примерно до ${size(T * pl.bitrate / 8)}`),
    pl && pl.less && h('p', { class: 'bad' }, 'Такой размер кадра, как в исходнике, это устройство собрать не может. Выбран самый большой из доступных.'),
    pl && !pl.copy && hdr && h('p', { class: 'n' }, 'Исходник снят в HDR. После правок цвета станут обычными (SDR).'),
    bad && h('p', { class: 'bad' }, bad.message || String(bad)),
    h('div', {}, h('p', { class: 'cap' }, 'Размер кадра'), chips(Q, opt.quality, (v) => { opt.quality = v; setup(); })),
    h('div', {}, h('p', { class: 'cap' }, 'Битрейт, Мбит/с'), chips([[0, 'Максимум'], [100, '100'], [50, '50'], [25, '25'], [10, '10']], opt.mbps, (v) => { opt.mbps = v; setup(); })),
    pl && opt.mbps > 0 && opt.mbps <= 25 && Math.min(pl.w, pl.h) >= 2000 && h('p', { class: 'n' }, 'Для 4K это мало: файл будет лёгким, но в движении картинка может рассыпаться на квадратики.'),
    h('div', {}, h('p', { class: 'cap' }, 'Кодек'), chips([['auto', 'Сам выберет'], ['avc', 'H.264, откроется везде'], ['hevc', 'H.265, чётче']], opt.codec, (v) => { opt.codec = v; setup(); })),
    iOS && low && h('details', {}, h('summary', {}, 'Снимал в 4K, а здесь меньше?'), h('p', { class: 'n' }, 'iPhone может сжать видео, когда отдаёт его из «Фото». Сохрани ролик в «Файлы» и выбери его оттуда.')),
    pl && h('button', { class: 'main big', onclick: () => go(pl) }, bad ? 'Попробовать ещё раз' : 'Собрать и скачать'), h('button', { class: 'link', onclick: () => $('out').close() }, 'Назад к монтажу'));
}
const size = (b) => b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' ГБ' : Math.max(1, Math.round(b / 1e6)) + ' МБ';
async function go(pl) {
  if (job) return; job = new AbortController(); busyExport = true; let lock = null;
  for (const p of pool) { p.el.pause(); }
  const bar = h('i'), say = h('p', { class: 'n', role: 'status' }, 'Готовлю'), num = h('p', { class: 'size' }, '0%');
  $('outh').textContent = 'Собираю ролик'; body(num, h('div', { class: 'bar' }, bar), say, h('p', { class: 'n' }, 'Не закрывай страницу и не гаси экран.'), h('button', { onclick: () => job && job.abort() }, 'Отменить'));
  const wake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* не везде есть */ } }; wake();
  const vis = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', vis);
  const t0 = performance.now(); let shown = 0;
  try {
    const r = await exportVideo(P, media, pl, { signal: job.signal, progress: (p) => { const now = performance.now(); if (now - shown < 200) return; shown = now; num.textContent = Math.floor(p * 100) + '%'; bar.style.width = p * 100 + '%'; const el = (now - t0) / 1000; if (el > 3 && p > .02) { const left = el / p - el; say.textContent = left > 60 ? `Осталось около ${Math.round(left / 60)} мин` : `Осталось около ${Math.max(1, Math.round(left))} с`; } } });
    done(r);
  } catch (e) { job = null; if (e instanceof Cancelled) setup(); else { console.error(e); setup(new Error('Не получилось собрать ролик. ' + (e.message || ''))); } }
  finally { job = null; busyExport = false; document.removeEventListener('visibilitychange', vis); if (lock) lock.release().catch(() => {}); draw(); }
}
function done(r) {
  last = { ...r, url: URL.createObjectURL(r.file) }; $('outh').textContent = 'Готово';
  const load = () => { const a = h('a', { href: last.url, download: r.file.name }); document.body.append(a); a.click(); a.remove(); };
  let can = false; try { can = navigator.canShare && navigator.canShare({ files: [r.file] }); } catch (e) { /* нет */ }
  const share = () => navigator.share({ files: [r.file] }).catch((e) => { if (e.name !== 'AbortError') toast('Не получилось поделиться. Нажми «Скачать».'); });
  const photo = iOS && can;
  body(h('p', { class: 'size' }, `${r.w}×${r.h}`), h('p', { class: 'n' }, `${mmss(r.seconds)}, ${size(r.file.size)}, в среднем ${Math.max(1, Math.round(r.file.size * 8 / r.seconds / 1e6))} Мбит/с, ${NAMES[r.codec] || r.codec}`),
    photo && h('p', { class: 'n' }, 'Нажми кнопку и выбери «Сохранить видео»: ролик попадёт в «Фото».'), !photo && h('p', { class: 'n' }, 'Файл уже скачивается. Ищи его в загрузках.'),
    photo ? h('button', { class: 'main big', onclick: share }, 'Сохранить в «Фото»') : h('button', { class: 'main big', onclick: load }, 'Скачать ещё раз'),
    photo ? h('button', { onclick: load }, 'Скачать файлом') : can && h('button', { onclick: share }, 'Поделиться'), h('button', { class: 'link', onclick: () => $('out').close() }, 'Назад к монтажу'));
  if (!photo) load();
}
addEventListener('beforeunload', (e) => { if (P.clips.length) e.preventDefault(); });

document.fonts.load(`900 40px ${FONT}`, 'Яz').catch(() => {});
if (glErr) toast(glErr.message, 60000);
refresh();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
