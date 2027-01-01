// Крокодил из слов HACK: та же объёмная модель, что в croco/, но облегчённая, чтобы на экране помещались двое.
const WORD = "HACK*", CW = 5.4, CH = 7.4, LIGHT = 14, WAVES = 5;
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
let pts = [];
const put = (...v) => pts.push(...v);                   // x к носу, y вбок, z вверх, нормаль, яркость, цвет: 0 кожа, 1 пасть, 2 глаз, 3 зуб, 4 зрачок

function tube(path, radius, ns, na, wide = 1, tall = 1, ridge = 0) {
  for (let i = 0; i <= ns; i++) { const s = i / ns, [x, y, z] = path(s), rr = radius(s);
    for (let j = 0; j < na; j++) { const a = 2 * Math.PI * j / na, c = Math.cos(a), q = Math.sin(a), plate = Math.cos(9 * a - 1.57) * Math.cos(s * 95);
      const top = ridge && q > .9 ? ridge * Math.max(0, Math.sin(s * 70)) * Math.min(1, rr * 9) : 0;
      put(x, y + c * rr * wide, z + q * rr * tall + top, 0, c, q, (q < -.3 ? 1.1 : .92) + (ridge ? plate * .22 : 0) + top * 3, 0); } }
}
function ball(x, y, z, rr, color) { for (let i = 0; i <= 8; i++) for (let j = 0; j < 12; j++) { const a = Math.PI * i / 8, b = Math.PI * j / 6, nx = Math.sin(a) * Math.cos(b), ny = Math.sin(a) * Math.sin(b), nz = Math.cos(a); put(x + nx * rr, y + ny * rr, z + nz * rr, nx, ny, nz, 1, color); } }
function jaw(side, angle, x0, z0) {
  const ca = Math.cos(angle * side), sa = Math.sin(angle * side), L = side > 0 ? .78 : .74;
  const at = (l, y, h, nl, ny, nh, b, c) => put(x0 + l * ca - h * sa, y, z0 + l * sa + h * ca, nl * ca - nh * sa, ny, nl * sa + nh * ca, b, c);
  const wide = u => (mix(.2, .085, Math.min(1, u * 1.35)) + .03 * Math.exp(-(((u - .9) / .09) ** 2))) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - .9) / .1) ** 2));
  const tall = u => (side > 0 ? mix(.16, .06, Math.min(1, u * 1.5)) + .025 * Math.exp(-(((u - .92) / .06) ** 2)) : mix(.1, .045, u)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - .92) / .08) ** 2));
  for (let i = 0; i <= 40; i++) { const u = i / 40, w = wide(u), h = tall(u);
    for (let j = 0; j <= 20; j++) { const a = Math.PI * j / 20, c = Math.cos(a), q = Math.sin(a);
      at(u * L, c * w, side * q * h, .25, c, side * q, .95 + .12 * Math.cos(u * 60) * Math.cos(a * 6), 0); at(u * L, (j / 10 - 1) * w * .93, 0, 0, 0, -side, .75, 1); } }
  for (let n = 0; n < 7; n++) for (const e of [-1, 1]) { const u = .22 + n * .11 + (side < 0 ? .05 : 0); if (u > .93) continue;
    for (let k = 0; k <= 5; k++) at(u * L, e * wide(u) * .97, -side * .08 * k / 5, 0, e, 0, 1, 3); }
}
function build(t, step, open) {
  pts = []; const bob = Math.sin(step * 2) * .008;
  const path = s => { const x = -1.32 + s * 1.72, k = Math.max(0, (-.35 - x) / .97); return [x, Math.sin(t * 2.4 + x * 3.2) * .34 * k ** 1.3, bob - .1 * k]; };
  const fat = s => s < .56 ? mix(.012, .19, ease(s / .56) * .55 + s / .56 * .45) : s < .75 ? mix(.19, .235, ease((s - .56) / .19)) : mix(.235, .175, ease((s - .75) / .25));
  tube(path, fat, 84, 52, 1.12, .88, .075);
  for (const [hx, ph] of [[-.38, 0], [.16, Math.PI]]) for (const e of [-1, 1]) {
    const g = step + ph + (e > 0 ? Math.PI : 0), dx = Math.sin(g) * .1, up = Math.max(0, Math.cos(g)) * .06, A = [hx, e * .17, -.04], B = [hx - .05 + dx * .4, e * .33, -.08], C = [hx + .03 + dx, e * .35, -.3 + up];
    tube(s => { const p = s < .5 ? A : B, q = s < .5 ? B : C, k = s < .5 ? s * 2 : s * 2 - 1; return p.map((v, i) => mix(v, q[i], k)); }, s => mix(.11, .062, s), 18, 18); }
  const zh = bob + .02, lift = (.06 + .5 * open) * .62;
  jaw(1, lift, .34, zh); jaw(-1, lift * .8, .34, zh);
  for (const e of [-1, 1]) { const x = .34 + .17 * Math.cos(lift) - .155 * Math.sin(lift), z = zh + .17 * Math.sin(lift) + .155 * Math.cos(lift); ball(x - .02, e * .1, z - .01, .065, 0); ball(x + .014, e * .135, z + .014, .05, 2); ball(x + .03, e * .172, z + .02, .018, 4); }
  return pts;
}

// заранее нарисованные буквы всех оттенков: по картинке на каждый цвет крокодила
const sheets = {};
function sheet(hue, d) {
  const key = hue + "/" + d; if (sheets[key]) return sheets[key];
  const c = document.createElement("canvas"), w = Math.ceil((CW + 2) * d), h = Math.ceil((CH + 2) * d), rows = WAVES * LIGHT + LIGHT + 2; c.width = w * WORD.length; c.height = h * rows;
  const g = c.getContext("2d"); g.font = `bold ${8.6 * d}px ui-monospace, Menlo, Consolas, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
  const line = (r, color) => { g.fillStyle = color; for (let i = 0; i < WORD.length; i++) g.fillText(WORD[i], (i + .5) * w, (r + .5) * h); };
  for (let v = 0; v < WAVES; v++) for (let n = 0; n < LIGHT; n++) { const k = n / (LIGHT - 1); line(v * LIGHT + n, `hsl(${hue + (v - 2) * 17} ${92 - k * 18}% ${9 + 72 * k ** 1.15}%)`); }
  for (let n = 0; n < LIGHT; n++) { const k = n / (LIGHT - 1); line(WAVES * LIGHT + n, `hsl(342 80% ${12 + 62 * k}%)`); }
  line(rows - 2, "#ffe04a"); line(rows - 1, "#fff"); return sheets[key] = { c, w, h, rows };
}

export function stage(cv) {
  const cx = cv.getContext("2d"); let W = 1, H = 1, d = 1, cols = 1, rows = 1, zb, id, sb, sparks = [], last = 0;
  return {
    size(w, h) { W = w; H = h; d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * d); cv.height = Math.round(H * d); cols = Math.ceil(W / CW); rows = Math.ceil(H / CH); zb = new Float32Array(cols * rows); sb = new Float32Array(cols * rows); id = new Uint8Array(cols * rows); },
    clear() { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); },
    // list: {x, y - где стоит, size - пикселей в единице длины, hue, flip - смотрит влево, open - пасть 0..1, walk, t, melt 0..1 - сколько букв уже улетело, to - куда они летят}
    draw(list, now) {
      const dt = Math.min(.05, now - last); last = now; this.clear(); zb.fill(9);
      list.forEach((a, n) => { const P = build(a.t, a.walk, a.open), yaw = .42 + .1 * Math.sin(now * .8 + n), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(.42), sp = Math.sin(.42), m = a.flip ? -1 : 1;
        for (let i = 0; i < P.length; i += 8) { const px = P[i] + .1, x = px * cy - P[i + 1] * sy, y = px * sy + P[i + 1] * cy, z = P[i + 2], depth = -(y * cp + z * sp), zoom = a.size / (1 + .22 * depth);
          const c = Math.floor((a.x + m * x * zoom) / CW), r = Math.floor((a.y - (z * cp - y * sp) * zoom) / CH); if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
          const q = r * cols + c, e = depth + n * .0001; if (e >= zb[q]) continue; zb[q] = e; id[q] = n; const type = P[i + 7]; if (type > 1) { sb[q] = type === 4 ? 0 : type; continue; }
          const nx = P[i + 3] * cy - P[i + 4] * sy, ny = P[i + 3] * sy + P[i + 4] * cy, l = Math.max(0, nx * -.35 + ny * .5 + P[i + 5] * .79); sb[q] = Math.min(.999, P[i + 6] * (.12 + .8 * l ** 1.3)) + type; } });
      const S = list.map(a => sheet(a.hue, d));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const q = r * cols + c; if (zb[q] === 9) continue; const s = sb[q], a = list[id[q]], h = S[id[q]]; if (s < .07) continue;
        if (a.melt && ((c * 73 + r * 151) % 97) / 97 < a.melt) { if (Math.random() < .05 && sparks.length < 260) sparks.push({ x: c * CW, y: r * CH, k: (c + r * 3) % 5, h, row: Math.floor(LIGHT * 2.9), vx: (Math.random() - .5) * 140, vy: -Math.random() * 120, life: 1.1, to: a.to }); continue; }
        const n = Math.min(LIGHT - 1, Math.floor(s % 1 * LIGHT)), wave = Math.round(2 + 2 * Math.sin(r * .3 + c * .12 - now * 4 + (a.flash || 0) * 9));   // волна цвета бежит по словам
        const row = s === 2 ? h.rows - 2 : s === 3 || (a.flash && Math.random() < a.flash * .6) ? h.rows - 1 : s >= 1 ? WAVES * LIGHT + n : wave * LIGHT + n;
        cx.drawImage(h.c, (c + r * 3) % 5 * h.w, row * h.h, h.w, h.h, Math.round(c * CW * d), Math.round(r * CH * d), h.w, h.h); }
      sparks = sparks.filter(p => (p.life -= dt) > 0);
      for (const p of sparks) { if (p.to) { p.vx += (p.to[0] - p.x) * 9 * dt; p.vy += (p.to[1] - p.y) * 9 * dt; } else p.vy += 240 * dt; p.x += p.vx * dt; p.y += p.vy * dt; cx.globalAlpha = Math.min(1, p.life * 2); cx.drawImage(p.h.c, p.k * p.h.w, p.row * p.h.h, p.h.w, p.h.h, p.x * d, p.y * d, p.h.w, p.h.h); }
      cx.globalAlpha = 1;
    },
    burst(x, y, hue, n = 26) { const h = sheet(hue, d); for (let i = 0; i < n; i++) sparks.push({ x, y, k: i % 5, h, row: Math.floor(LIGHT * 2.8), vx: (Math.random() - .5) * 420, vy: -Math.random() * 300, life: .7 + Math.random() * .5 }); },
  };
}

// Сцена боя. f: {home: {hue}|null, guest: {hue}, win: победил ли гость}. Возвращает крокодилов на секунду t, n.end - длина сцены
export const FIGHT = 9.2;
export function fight(f, t, W, H, st, mem) {
  const size = Math.min(W / 5.2, H / 2.1), y = H * .6, gx = mix(W + size * 1.6, f.home ? W * .7 : W * .56, ease(t / 2.1)), hx = mix(-size * 1.6, W * .3, ease(t / 2.1));
  const g = { x: gx, y, size, hue: f.guest.hue, flip: true, t, walk: t < 2.1 ? t * 9 : t * 2, open: .1, flash: 0, melt: 0 };
  if (!f.home) { g.open = t > 2.3 && t < 7 ? .5 + .5 * Math.sin(t * 7) : .1; if (t > 7.2) { g.flip = false; g.x = gx + (t - 7.2) ** 2 * W * .2; g.walk = t * 10; } return [g]; }
  const h = { x: hx, y, size, hue: f.home.hue, flip: false, t: t + 2, walk: t < 2.1 ? t * 9 : t * 2, open: .1, flash: 0, melt: 0 };
  for (let i = 0; i < 4; i++) { const at = 2.3 + i * .85, k = t - at; if (k < 0 || k > .85) continue;     // четыре укуса по очереди
    const [a, b] = i % 2 ? [h, g] : [g, h], go = Math.sin(Math.min(1, k / .6) * Math.PI), dir = a === g ? -1 : 1; a.x += dir * go * W * .1; a.open = k < .3 ? ease(k / .25) : 1 - ease((k - .3) / .1); a.walk += k * 12;
    if (k > .34) { b.flash = Math.max(0, 1 - (k - .34) * 2.2); b.x += dir * b.flash * 14; if (mem.bite < i + 1) { mem.bite = i + 1; st.burst((a.x + b.x) / 2, y - size * .15, b.hue); mem.hit && mem.hit(); } } }
  if (t > 5.7) { const k = t - 5.7, [w, l] = f.win ? [g, h] : [h, g], dir = f.win ? -1 : 1;
    if (f.win) { w.x += dir * ease(k / .9) * W * .17; w.open = k < 1.9 ? .55 + .45 * Math.sin(k * 11) : .5 + .5 * Math.sin(k * 16) * Math.max(0, 1 - (k - 1.9)); l.melt = ease(k / 1.9) * 1.02; l.flash = .5; l.to = [w.x + dir * size * .75, y - size * .05]; l.size *= 1 - .35 * ease(k / 2); if (k > 2) return [w]; }
    else { l.flip = false; l.x += k * k * W * .22; l.walk += k * 14; l.melt = .15; w.open = .5 + .5 * Math.sin(k * 8); } }
  return [h, g];
}
