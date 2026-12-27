// Открывает файлы пользователя: размеры, частота кадров, битрейт, кадры для ленты.
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from 'mediabunny';
import { analyze } from './audio.js';

let nid = 1;
const isImage = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(f.name);

export async function openVisual(file) {
  const m = { id: 'm' + nid++, name: file.name, file, url: URL.createObjectURL(file), thumbs: [] };
  if (isImage(file)) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('Эту картинку браузер не открывает.'); }
    const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
    if (k < 1) { const b = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' }); bmp.close(); bmp = b; }
    Object.assign(m, { kind: 'image', bmp, w: bmp.width, h: bmp.height, dur: 3600, fps: 30 });
    const c = document.createElement('canvas'), s = 112 / Math.min(m.w, m.h); c.width = m.w * s; c.height = m.h * s; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    m.thumbs = [{ t: 0, url: c.toDataURL('image/jpeg', .8) }];
    return m;
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    let track;
    try { track = await input.getPrimaryVideoTrack(); } catch (e) { throw new Error('Не получилось прочитать файл. Подходят MP4, MOV, WebM и MKV.'); }
    if (!track) throw new Error('В файле нет видео. Песню добавляй кнопкой «Музыка».');
    m.kind = 'video'; m.codec = await track.getCodec();
    m.w = await track.getDisplayWidth(); m.h = await track.getDisplayHeight();
    m.dur = await track.computeDuration();
    const st = await track.computePacketStats(300); m.fps = Math.min(240, st.averagePacketRate || 30);
    const full = await track.computePacketStats(); m.bitrate = full.averageBitrate;
    m.hdr = await track.hasHighDynamicRange().catch(() => false);
    m.audio = !!(await input.getPrimaryAudioTrack());
    m.decodes = await track.canDecode();
  } finally { input.dispose(); }
  if (!(m.dur > 0)) throw new Error('Видео пустое или не докачалось.');
  if (!m.decodes) throw new Error(`Этот браузер не умеет показывать видео в формате ${String(m.codec || 'неизвестном').toUpperCase()}. Попробуй Safari на iPhone или Chrome посвежее.`);
  return m;
}

export async function makeThumbs(m, onthumb, idle) {
  if (m.kind !== 'video') return;
  const input = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack(), n = Math.min(40, Math.max(2, Math.ceil(m.dur))), first = Math.max(0, await track.getFirstTimestamp());
    const times = Array.from({ length: n }, (_, i) => Math.max(first, i * m.dur / n)), k = 112 / Math.min(m.w, m.h);
    const sink = new CanvasSink(track, { width: Math.round(m.w * k), height: Math.round(m.h * k), fit: 'fill', poolSize: 1 });
    let i = 0;
    for await (const r of sink.canvasesAtTimestamps(times)) {
      const t = times[i++]; if (!r) continue;
      const c = document.createElement('canvas'); c.width = r.canvas.width; c.height = r.canvas.height; c.getContext('2d').drawImage(r.canvas, 0, 0);
      m.thumbs.push({ t, url: c.toDataURL('image/jpeg', .7) });
      if (i % 5 === 0 || i === n) onthumb();
      await idle(); // во время просмотра не отнимаем силы у плеера
    }
  } finally { input.dispose(); }
}

export async function openSong(file) {
  const m = { id: 'm' + nid++, kind: 'song', name: file.name.replace(/\.[^.]+$/, ''), file, url: URL.createObjectURL(file), peaks: null };
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try { const a = await input.getPrimaryAudioTrack(); if (a) m.dur = await a.computeDuration(); m.fromVideo = !!(await input.getPrimaryVideoTrack()); m.none = !a; } catch (e) { /* формат прочитает сам браузер */ } finally { input.dispose(); }
  if (m.none) throw new Error('В этом файле нет звука.');
  if (!m.dur) {
    m.dur = await new Promise((ok, no) => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => ok(a.duration); a.onerror = () => no(new Error('Эту песню браузер не открывает. Подходят MP3, M4A, WAV, FLAC и OGG.')); a.src = m.url; });
    if (!isFinite(m.dur)) throw new Error('Не получилось узнать длину песни.');
  }
  return m;
}
export async function makePeaks(m) { try { const r = await analyze(m.file, m.fromVideo); m.beats = r.beats; m.peaks = r.peaks; } catch (e) { m.peaks = []; m.badAudio = true; } }
