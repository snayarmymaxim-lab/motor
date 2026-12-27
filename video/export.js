// Собирает готовый MP4 прямо на устройстве. Ничего никуда не отправляется.
import { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, StreamTarget, CanvasSource, AudioSampleSource, AudioSample, EncodedPacketSink, EncodedVideoPacketSource, VideoSampleSink, canEncodeVideo, canEncodeAudio } from 'mediabunny';
import { Renderer, FONT } from './render.js';
import { mix, RATE } from './audio.js';
import { layout, total, clipFade, look, songGain, songLen, textsAt, frame, canCopy, bitrate } from './model.js';

const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
export class Cancelled extends Error {}

export function outFps(P, media) {
  let f = 0; for (const c of P.clips) { const m = media.get(c.media); if (m.kind === 'video') f = Math.max(f, m.fps); }
  return Math.min(120, f || 30);
}

// Что получится на выходе. Если браузер не тянет такой размер, честно предлагает ближайший.
export async function plan(P, media, { quality = 'orig', codec = 'auto', mbps = 0 } = {}) {
  const fps = outFps(P, media), want = frame(P, media, quality);
  if (!mbps && canCopy(P, media, quality) && (codec === 'auto' || codec === media.get(P.clips[0].media).codec)) {
    const m = media.get(P.clips[0].media); return { copy: true, w: m.w, h: m.h, fps: m.fps, bitrate: m.bitrate, codec: m.codec, list: [] };
  }
  if (typeof VideoEncoder === 'undefined') throw new Error('Этот браузер не умеет собирать видео. Нужен Safari с iOS 16.4 или новее, свежий Chrome или Edge.');
  // На iPhone H.264 через браузер получается хуже, поэтому там сначала H.265.
  const order = codec !== 'auto' ? [codec, codec === 'avc' ? 'hevc' : 'avc'] : isWebKit ? ['hevc', 'avc'] : ['avc', 'hevc'];
  const list = [];
  for (const k of [1, 3840 / Math.max(want.w, want.h), 2560 / Math.max(want.w, want.h), 1920 / Math.max(want.w, want.h)]) {
    if (k > 1 || (k === 1 && list.length)) continue;
    const w = Math.round(want.w * k / 2) * 2, h = Math.round(want.h * k / 2) * 2;
    for (const cd of order) {
      const full = mbps ? mbps * 1e6 : bitrate(P, media, w, h, fps, cd);
      for (const b of [full, full * .6, full * .35]) {
        const opts = { width: w, height: h, bitrate: Math.round(b), frameRate: Math.round(fps), latencyMode: 'quality', bitrateMode: 'variable' };
        if (await canEncodeVideo(cd, opts).catch(() => false)) { list.push({ w, h, fps, bitrate: Math.round(b), codec: cd }); break; }
      }
    }
    if (list.length > 1) break;
  }
  if (!list.length) throw new Error('Этот браузер не может собрать MP4. Попробуй Chrome, Edge или Safari.');
  const top = list.filter((x) => x.w === list[0].w);
  return { copy: false, ...list[0], list: [...top, ...list.filter((x) => x.w !== list[0].w)], less: list[0].w < want.w - 2 };
}

// Куда писать: во временный файл браузера, а если нельзя, то в память кусками.
async function sink() {
  try {
    const root = await navigator.storage.getDirectory();
    for await (const n of root.keys()) if (n.startsWith('montage-')) await root.removeEntry(n).catch(() => {});
    const name = 'montage-' + Date.now() + '.mp4', h = await root.getFileHandle(name, { create: true });
    if (h.createWritable) {
      const w = await h.createWritable();
      return { stream: new WritableStream({ write: (c) => w.write(c), close: () => w.close(), abort: () => w.abort() }), file: async () => h.getFile(), drop: () => root.removeEntry(name).catch(() => {}) };
    }
    await root.removeEntry(name).catch(() => {});
  } catch (e) { /* пишем в память */ }
  const parts = []; let size = 0; // { pos, len, data | blob }
  return {
    stream: new WritableStream({
      write({ data, position }) {
        let at = position, d = data;
        for (const p of parts) { // правка уже записанного места (заголовок длины)
          if (!d.length || at >= p.pos + p.len || at + d.length <= p.pos) continue;
          const n = Math.min(d.length, p.pos + p.len - at), off = at - p.pos;
          p.blob = new Blob([p.blob.slice(0, off), d.slice(0, n), p.blob.slice(off + n)]); d = d.subarray(n); at += n;
        }
        if (d.length) { if (at !== size) throw new Error('Сбой записи файла'); parts.push({ pos: at, len: d.length, blob: new Blob([d.slice()]) }); size += d.length; }
      },
    }),
    file: async () => new Blob(parts.map((p) => p.blob), { type: 'video/mp4' }), drop() { parts.length = 0; },
  };
}

export async function exportVideo(P, media, pl, { signal, progress }) {
  const tries = pl.copy ? [pl] : pl.list; let err;
  for (const v of tries) {
    try { return await run(P, media, v, signal, progress); } catch (e) {
      if (e instanceof Cancelled || signal.aborted) throw new Cancelled();
      if (e.name === 'QuotaExceededError') throw new Error('Не хватает места на устройстве. Освободи память и попробуй ещё раз.');
      console.warn('Не вышло с', v, e); err = e;
      if (e.fatal) break;
    }
  }
  throw err;
}

async function run(P, media, v, signal, progress) {
  const T = total(P), out = await sink(), L = layout(P);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(out.stream, { chunked: true, chunkSize: 8 << 20 }) });
  const stop = () => { if (signal.aborted) throw new Cancelled(); };
  let gl = null, audioIt = null, encErr = null;
  try {
    const items = [];
    for (const x of L) { const m = media.get(x.c.media); if (m.kind === 'video' && m.audio && x.c.vol > 0) items.push({ file: m.file, isVideo: true, start: x.start, end: x.end, in: x.c.in, speed: x.c.speed, gain: (t) => x.c.vol * clipFade(x, t) }); }
    for (const s of P.songs) if (s.vol > 0 && s.start < T) { const m = media.get(s.media); if (m.badAudio) continue; items.push({ file: m.file, isVideo: m.fromVideo, start: s.start, end: Math.min(T, s.start + songLen(s)), in: s.in, speed: 1, gain: (t) => songGain(s, t) }); }

    await Promise.all(P.songs.map((s) => media.get(s.media).ready)); // ритм нужен эффектам
    let vs, canvas;
    if (v.copy) { vs = new EncodedVideoPacketSource(v.codec); }
    else {
      canvas = document.createElement('canvas'); canvas.width = v.w; canvas.height = v.h; gl = new Renderer(canvas, true);
      if (gl.gl.drawingBufferWidth !== v.w || gl.gl.drawingBufferHeight !== v.h) throw new Error('Видеокарта не тянет такой размер кадра');
      if (P.texts.length) await Promise.all([document.fonts.load(`900 40px ${FONT}`, 'Я'), document.fonts.load(`900 40px ${FONT}`, 'A')]).catch(() => {});
      vs = new CanvasSource(canvas, { codec: v.codec, bitrate: v.bitrate, keyFrameInterval: 2, latencyMode: 'quality', bitrateMode: 'variable', onEncoderConfig: (c) => { c.framerate = Math.round(v.fps); } });
    }
    let meta = {}, shift = 0, copyIn = null, copyTrack = null;
    if (v.copy) {
      copyIn = new Input({ source: new BlobSource(media.get(P.clips[0].media).file), formats: ALL_FORMATS }); copyTrack = await copyIn.getPrimaryVideoTrack();
      meta = { rotation: await copyTrack.getRotation(), flip: await copyTrack.getFlip() }; shift = Math.min(0, await copyTrack.getFirstTimestamp());
    }
    output.addVideoTrack(vs, meta);
    let as = null;
    if (items.length) {
      const num = { numberOfChannels: 2, sampleRate: RATE }; let rate = 0;
      for (const b of [320000, 256000, 192000]) if (await canEncodeAudio('aac', { ...num, bitrate: b }).catch(() => false)) { rate = b; break; }
      if (!rate) { const { registerAacEncoder } = await import('./lib/mediabunny-aac-encoder.min.mjs'); registerAacEncoder(); rate = 320000; }
      as = new AudioSampleSource({ codec: 'aac', bitrate: rate }); output.addAudioTrack(as);
      audioIt = mix(items, T);
    }
    await output.start();

    let aT = 0, aDone = !as;
    const audioTo = async (t) => { // звук держим чуть впереди картинки
      while (!aDone && aT < t) {
        stop(); const r = await audioIt.next(); if (r.done) { aDone = true; as.close(); break; }
        const { ch, n, t: at } = r.value, data = new Float32Array(n * 2); data.set(ch[0], 0); data.set(ch[1], n);
        const s = new AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: RATE, timestamp: at }); await as.add(s); s.close(); aT = at + n / RATE;
      }
    };

    if (v.copy) {
      const cfg = { decoderConfig: await copyTrack.getDecoderConfig() };
      try { for await (const p of new EncodedPacketSink(copyTrack).packets()) { stop(); await audioTo(p.timestamp + 1); await vs.add(p.clone({ timestamp: p.timestamp - shift }), cfg); progress(Math.min(1, p.timestamp / T)); } }
      finally { copyIn.dispose(); }
    } else {
      const minGap = .8 / v.fps; let lastT = -1, beat = performance.now();
      const put = async (t, dur, x) => {
        stop(); await audioTo(t + 1);
        gl.draw({ ...look(P, media, x, t), texts: textsAt(P, t) });
        if (gl.lost) throw new Error('Браузер отключил видеокарту. Закрой лишние вкладки и попробуй ещё раз.');
        await vs.add(t, Math.max(.001, dur)); lastT = t; progress(Math.min(1, t / T));
        if (performance.now() - beat > 60) { await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); beat = performance.now(); }
      };
      let was = null;
      for (const x of L) {
        const m = media.get(x.c.media), end = x.end, step = 1 / v.fps;
        if (was && x.c.tr !== 'none') gl.hold(null, look(P, media, was, was.end - .001)); was = x;
        const moving = x.c.tr !== 'none' || x.c.eff !== 'none' || x.c.fin || x.c.fout || P.texts.some((q) => q.end > x.start && q.start < end);
        const fill = async (to) => { while (moving && to - lastT > 1.6 * step) await put(lastT + step, step, x); }; // в замедлении эффекты идут плавно
        if (m.kind === 'image') {
          gl.upload(m.bmp, m.w, m.h, 0, false, true);
          const n = Math.max(1, Math.round((end - x.start) * v.fps)); for (let i = 0; i < n; i++) await put(x.start + i / v.fps, 1 / v.fps, x);
          continue;
        }
        const input = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS });
        try {
          const track = await input.getPrimaryVideoTrack(); let any = false;
          for await (const s of new VideoSampleSink(track).samples(x.c.in, x.c.out)) {
            try {
              const first = !any, t = first ? x.start : x.start + (s.timestamp - x.c.in) / x.c.speed;
              if (t >= end - 1e-4 || (!first && t - lastT < minGap)) continue; // лишние кадры при ускорении
              if (!first) await fill(t);
              any = true;
              const f = s.toVideoFrame();
              try { gl.upload(f, s.squarePixelWidth, s.squarePixelHeight, s.rotation, s.flip); } finally { f.close(); }
              await put(t, Math.min(end - t, s.duration / x.c.speed || 1 / v.fps), x);
              // При замедлении и на стыке с титрами кадр просто держится до следующего.
            } finally { s.close(); }
          }
          if (any) await fill(end);
          if (!any) throw Object.assign(new Error(`Не получилось прочитать кадры из «${m.name}».`), { fatal: true });
        } finally { input.dispose(); }
      }
    }
    vs.close(); await audioTo(Infinity); stop();
    await output.finalize();
    const f = await out.file();
    return { file: new File([f], fileName(), { type: 'video/mp4' }), w: v.w, h: v.h, fps: v.fps, copy: v.copy, codec: v.codec, seconds: T, drop: out.drop };
  } catch (e) {
    await output.cancel().catch(() => {}); if (audioIt) await audioIt.return().catch(() => {}); await out.drop(); throw e;
  } finally { if (gl) gl.free(); }
}
function fileName() { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `montage-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.mp4`; }
