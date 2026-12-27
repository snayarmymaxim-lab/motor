// Устройство ролика: куски видео идут друг за другом, песни и тексты лежат по времени.
export const clipLen = (c) => (c.out - c.in) / c.speed;
export function layout(P) { let t = 0; return P.clips.map((c) => { const s = t; t += clipLen(c); return { c, start: s, end: t }; }); }
export const total = (P) => P.clips.reduce((s, c) => s + clipLen(c), 0);
export function at(P, t) { const L = layout(P); for (const x of L) if (t < x.end - 1e-6) return x; return L[L.length - 1] || null; }
export const fadeAt = (len, x, fin, fout) => { let g = 1; if (fin > 0) g = Math.min(g, x / fin); if (fout > 0) g = Math.min(g, (len - x) / fout); return Math.max(0, Math.min(1, g)); };
export const clipFade = (x, t) => fadeAt(x.end - x.start, t - x.start, x.c.fin, x.c.fout);
export const songLen = (s) => s.out - s.in;
export const songGain = (s, t) => s.vol * fadeAt(songLen(s), t - s.start, s.fin, s.fout);
export const textsAt = (P, t) => P.texts.filter((x) => t >= x.start - 1e-6 && t < x.end);
const even = (v) => Math.max(2, Math.round(v / 2) * 2);

// Кадр готового ролика. По умолчанию столько же пикселей, сколько в самом чётком исходнике.
export function frame(P, media, quality = 'orig') {
  let ratio = 16 / 9, short = 0;
  const dims = P.clips.map((c) => { const m = media.get(c.media); const turned = c.rot % 180 !== 0; return { m, w: turned ? m.h : m.w, h: turned ? m.w : m.h }; });
  if (dims.length) ratio = dims[0].w / dims[0].h;
  const vids = dims.filter((d) => d.m.kind === 'video');
  for (const d of vids.length ? vids : dims) short = Math.max(short, Math.min(d.w, d.h));
  if (!vids.length) short = Math.min(short || 1080, 2160);
  if (P.aspect !== 'orig') { const [a, b] = P.aspect.split(':'); ratio = a / b; }
  if (quality !== 'orig') short = +quality;
  if (P.aspect === 'orig' && dims.length && short === Math.min(dims[0].w, dims[0].h)) return { w: even(dims[0].w), h: even(dims[0].h) };
  return ratio >= 1 ? { w: even(short * ratio), h: even(short) } : { w: even(short), h: even(short / ratio) };
}

// Песни подряд, поровну на весь ролик, с мягким переходом.
export function spread(P, media) {
  const T = total(P), n = P.songs.length; if (!n || !T) return;
  const full = P.songs.map((s) => media.get(s.media).dur), sum = full.reduce((a, b) => a + b, 0), x = n > 1 ? Math.min(1, T / n / 4) : 0;
  const len = full.map(() => 0);
  if (sum <= T) full.forEach((d, i) => { len[i] = d; });
  else { let left = T + x * (n - 1); const todo = new Set(full.keys()); // короткие песни целиком, остаток поровну между длинными
    for (;;) { const share = left / todo.size; const s = [...todo].filter((i) => full[i] <= share); if (!s.length) { for (const i of todo) len[i] = share; break; } for (const i of s) { len[i] = full[i]; left -= full[i]; todo.delete(i); } if (!todo.size) break; } }
  let t = 0; const cross = sum > T ? x : 0;
  P.songs.forEach((s, i) => { s.in = 0; s.out = len[i]; s.start = t; t += len[i] - cross; s.fin = i && cross ? cross : 0; s.fout = i < n - 1 ? cross : (t + cross >= T - .01 ? Math.min(1.5, len[i] / 3) : 0); });
}

// Что нарисовать в момент t: переход от прошлого куска, живой эффект, увеличение.
export function look(P, media, x, t) {
  const c = x.c, first = P.clips[0] === c, len = x.end - x.start, d = Math.min(c.trd, len), a = t - x.start;
  return { fx: c.fx, fit: P.fit, rot: c.rot, flip: c.flip, zoom: c.zoom, px: c.px, py: c.py, fade: clipFade(x, t), time: t,
    tr: c.tr !== 'none' && !first && a < d ? { type: c.tr, q: Math.max(0, a / d) } : null,
    eff: c.eff !== 'none' ? { type: c.eff, k: c.effk, prog: Math.max(0, Math.min(1, a / len)), beat: pulse(P, media, t) } : null };
}
// Удары всех песен на ленте ролика.
export function beats(P, media) {
  const r = []; for (const s of P.songs) for (const b of media.get(s.media).beats || []) if (b >= s.in && b < s.out) r.push(b - s.in + s.start); return r.sort((a, b) => a - b);
}
function pulse(P, media, t) {
  let last = null, any = false;
  for (const s of P.songs) { const B = media.get(s.media).beats; if (!B || !B.length || !s.vol) continue; any = true; const x = t - s.start + s.in; if (x < s.in || x >= s.out) continue;
    let lo = 0, hi = B.length; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m] <= x) lo = m + 1; else hi = m; } if (lo && (last == null || x - B[lo - 1] < last)) last = x - B[lo - 1]; }
  if (!any) last = t % .5; // музыки нет: 120 ударов в минуту
  return last == null ? 0 : Math.exp(-last * 7);
}
// Подрезает куски так, чтобы стыки попадали на каждый n-й удар.
export function beatCut(P, media, n, relay) {
  const orig = P.clips.map((c) => c.out); let hits = 0;
  for (let pass = 0; pass < 3; pass++) {
    const B = beats(P, media); if (B.length < 2) return 0; let t = 0; hits = 0;
    P.clips.forEach((c, i) => {
      c.out = orig[i]; const img = media.get(c.media).kind === 'image', max = img ? 30 : clipLen(c), after = B.filter((b) => b > t + .25 && b <= t + max + 1e-3);
      if (after.length) { c.out = Math.min(orig[i] + (img ? 30 : 0), c.in + (after[Math.min(n, after.length) - 1] - t) * c.speed); hits++; }
      t += clipLen(c);
    });
    relay();
  }
  return hits;
}

export const plainFx = (fx) => !Object.values(fx).some((v) => v);
// Можно ли взять картинку из исходника как есть, без пережатия.
export function canCopy(P, media, quality) {
  if (P.clips.length !== 1 || P.texts.length || P.aspect !== 'orig' || quality !== 'orig') return false;
  const c = P.clips[0], m = media.get(c.media);
  return m.kind === 'video' && ['avc', 'hevc', 'av1', 'vp9'].includes(m.codec) && c.in === 0 && c.out === m.dur && c.speed === 1 && !c.rot && !c.flip && !c.fin && !c.fout && plainFx(c.fx) && c.eff === 'none' && c.zoom === 1;
}
// Битрейт с запасом: не меньше исходника и не меньше того, что нужно такому кадру.
export function bitrate(P, media, w, h, fps, codec) {
  let src = 0, area = 0;
  for (const c of P.clips) { const m = media.get(c.media); if (m.bitrate) { const b = m.bitrate * (m.codec === 'hevc' && codec === 'avc' ? 1.8 : 1.3); if (b > src) src = b; area = Math.max(area, m.w * m.h); } }
  const need = w * h * Math.pow(Math.max(fps, 24), .8) * (codec === 'avc' ? .42 : .3);
  return Math.round(Math.min(codec === 'avc' ? 200e6 : 150e6, Math.max(12e6, need, src)));
}
