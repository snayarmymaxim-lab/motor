// Рисунок игрока -> контур -> 3D-деталь. Сборка двигателя из нарисованных деталей.
const BAY = { w: 124, l: 95 }; // место под капотом, см
const TIERS = [['Чугун СЧ-20', '#7d828f'], ['Сталь 40ХН', '#a9b4c4'], ['Алюминий АК-12', '#d9e2ea'], ['Кованая сталь 4340-R', '#7f9cc9'], ['Титан ВТ-9', '#c9a27a'],
  ['Инконель 725', '#e0b04a'], ['Карбон-керамика CX', '#3d4260'], ['Вольфрамит W-90', '#8b6fd6'], ['Нитрид хрома NX-12', '#4fc3d9'], ['Графеналь G-7', '#2f7d5b'],
  ['Иридиевый сплав IR-X', '#f07fb0'], ['Рениум Ультра', '#ff7043'], ['Плазмостал P-1', '#39e0ff'], ['Неоадамит', '#a6ff4d']];
const tier = (l) => { const n = Math.floor(l / 5), k = Math.floor(n / TIERS.length); return { name: TIERS[n % TIERS.length][0] + (k ? ' Mk ' + (k + 1) : ''), color: TIERS[n % TIERS.length][1] }; };
const TINT = { block: '#e8412f', crank: '#8fa0b8', rods: '#5e8df0', pistons: '#f4f6fa', valves: '#ffb020', plugs: '#ffffff', turbo: '#c7d0dc', clutch: '#39b56a', battery: '#24314f', diff: '#d9583c', brakes: '#aab4c2', radiator: '#8895a8',
  cam: '#c9d4e4', inj: '#ff7a2f', intake: '#3d7bff', exhaust: '#b98a5c', blower: '#d8dee8', filter: '#ff4fa0', cooler: '#9fb4c8', flywheel: '#6d7a94', gen: '#b7c46a', pump: '#22b8a6' };
const ENGINE = ['block', 'crank', 'rods', 'pistons', 'valves', 'plugs', 'turbo', 'clutch'];
const INFO = {
  block: ['сверху', 'Основа мотора. Его форма и есть форма двигателя: рисуй узким, если хочешь уместить несколько.'],
  crank: ['сбоку', 'Лежит внизу блока и превращает ход поршней во вращение.'], rods: ['сбоку', 'Соединяют поршни с коленвалом.'],
  pistons: ['сбоку', 'Ходят в цилиндрах вверх-вниз. В готовом моторе их видно сверху.'], valves: ['сбоку', 'Впускают смесь и выпускают выхлоп.'],
  plugs: ['сбоку', 'Дают искру в каждый цилиндр.'], turbo: ['спереди', 'Нагнетает воздух. Ставится на мотор сверху.'], clutch: ['спереди', 'Муфта стартера: крутит мотор при запуске и отцепляется.'],
  battery: ['сверху', 'Питает стартер и свечи. Тоже занимает место под капотом.'], diff: ['сзади', 'Делит тягу между задними колёсами. Ставится под корму.'],
  brakes: ['сбоку', 'Стоят в колёсах, их видно за спицами.'], radiator: ['спереди', 'Охлаждает мотор. Стоит в носу и место под капотом не занимает.'],
  cam: ['сбоку', 'Крутится над клапанами и открывает их в нужный момент.'], inj: ['сбоку', 'Впрыскивают топливо в каждый цилиндр.'], intake: ['сбоку', 'Раздаёт воздух по цилиндрам.'],
  exhaust: ['сбоку', 'Собирает выхлоп со всех цилиндров.'], blower: ['спереди', 'Стоит сверху и вдувает воздух с самых низких оборотов.'], filter: ['сверху', 'Чистит воздух перед мотором.'],
  cooler: ['спереди', 'Остужает воздух после турбины, перегрев наступает реже.'], flywheel: ['спереди', 'Тяжёлый диск, который сглаживает рывки мотора.'], gen: ['спереди', 'Вырабатывает ток, пока мотор крутится.'], pump: ['спереди', 'Гоняет масло и бережёт мотор от перегрева.']
};
const CMP = { block: 1, battery: 1 }; // рисуются в сантиметрах

// ---- образцы ----
const circ = (x, y, r, n = 28, a0 = 0, a1 = 6.2832) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(a0 + (a1 - a0) * i / (n - 1)), y + r * Math.sin(a0 + (a1 - a0) * i / (n - 1))]);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const add = (...p) => p.map((q) => ({ p: q })), cut = (...p) => p.map((q) => ({ p: q, hole: 1 }));
const SAMPLE = {
  block: add([[.36, .16], [.6, .16], [.64, .22], [.64, .8], [.58, .86], [.38, .86], [.33, .8], [.33, .6], [.3, .56], [.3, .42], [.33, .38], [.33, .22]]),
  crank: add(rect(.04, .46, .92, .09), rect(.14, .5, .1, .24), rect(.32, .26, .1, .24), rect(.54, .26, .1, .24), rect(.72, .5, .1, .24)),
  rods: [...add(circ(.5, .16, .1), [[.45, .22], [.55, .22], [.58, .68], [.42, .68]], circ(.5, .8, .17)), ...cut(circ(.5, .16, .05), circ(.5, .8, .1))],
  pistons: add([[.2, .14], [.8, .14], [.8, .24], [.77, .26], [.8, .28], [.8, .36], [.77, .38], [.8, .4], [.8, .84], [.2, .84], [.2, .4], [.23, .38], [.2, .36], [.2, .28], [.23, .26], [.2, .24]]),
  valves: add([[.47, .06], [.53, .06], [.53, .72], [.6, .82], [.78, .9], [.78, .95], [.22, .95], [.22, .9], [.4, .82], [.47, .72]]),
  plugs: add([[.45, .04], [.55, .04], [.55, .12], [.6, .14], [.6, .42], [.7, .44], [.7, .58], [.6, .6], [.6, .86], [.53, .88], [.53, .96], [.47, .96], [.47, .88], [.4, .86], [.4, .6], [.3, .58], [.3, .44], [.4, .42], [.4, .14], [.45, .12]]),
  turbo: [...add(circ(.46, .56, .34), rect(.52, .1, .36, .26), rect(.62, .2, .18, .36)), ...cut(circ(.46, .56, .15))],
  clutch: [...add(Array.from({ length: 48 }, (_, i) => { const r = i % 4 < 2 ? .42 : .35, a = i / 48 * 6.2832; return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; })), ...cut(circ(.5, .5, .15))],
  battery: add(rect(.38, .38, .24, .2)),
  diff: add(circ(.5, .5, .24), rect(.04, .44, .92, .12), rect(.42, .2, .16, .2)),
  brakes: [...add(circ(.5, .5, .44, 40)), ...cut(circ(.5, .5, .12), ...Array.from({ length: 8 }, (_, i) => circ(.5 + .29 * Math.cos(i * .7854), .5 + .29 * Math.sin(i * .7854), .045, 12)))],
  radiator: add(rect(.06, .28, .88, .44), rect(.2, .2, .14, .1), rect(.68, .2, .14, .1)),
  cam: add(rect(.03, .47, .94, .06), circ(.16, .45, .08), circ(.33, .55, .08), circ(.5, .45, .08), circ(.67, .55, .08), circ(.84, .45, .08)),
  inj: add([[.42, .05], [.58, .05], [.58, .2], [.66, .24], [.66, .5], [.58, .56], [.58, .74], [.53, .78], [.53, .95], [.47, .95], [.47, .78], [.42, .74], [.42, .56], [.34, .5], [.34, .24], [.42, .2]]),
  intake: add(rect(.05, .58, .9, .16), ...[.08, .31, .54, .77].map((x) => [[x, .3], [x + .15, .3], [x + .12, .62], [x + .03, .62]])),
  exhaust: add(...[.05, .28, .51, .74].map((x) => [[x, .25], [x + .12, .25], [.62 + x * .12, .68], [.5 + x * .12, .68]]), rect(.03, .2, .86, .07), [[.48, .64], [.74, .64], [.95, .8], [.95, .92], [.62, .84]]),
  blower: add([[.14, .4], [.86, .4], [.94, .8], [.06, .8]], rect(.22, .26, .56, .16), rect(.3, .14, .4, .14), rect(.2, .1, .6, .06)),
  filter: [...add(Array.from({ length: 72 }, (_, i) => { const r = i % 4 < 2 ? .44 : .39, a = i / 72 * 6.2832; return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; })), ...cut(circ(.5, .5, .13))],
  cooler: add(rect(.14, .3, .72, .4), [[.03, .26], [.16, .3], [.16, .7], [.03, .74]], [[.84, .3], [.97, .26], [.97, .74], [.84, .7]]),
  flywheel: [...add(circ(.5, .5, .45, 40)), ...cut(circ(.5, .5, .09), ...Array.from({ length: 6 }, (_, i) => circ(.5 + .27 * Math.cos(i * 1.0472), .5 + .27 * Math.sin(i * 1.0472), .07, 14)))],
  gen: [...add(circ(.5, .52, .32), rect(.1, .42, .8, .1), rect(.42, .1, .16, .2)), ...cut(circ(.5, .52, .1), circ(.15, .47, .025, 10), circ(.85, .47, .025, 10))],
  pump: [...add(circ(.44, .56, .3), rect(.6, .3, .32, .16), rect(.36, .06, .16, .24)), ...cut(circ(.44, .56, .1))]
};

// ---- контур из рисунка ----
const RES = 150, tmpC = document.createElement('canvas'), tmpX = tmpC.getContext('2d', { willReadFrequently: true });
function trace(ops, id) {
  const asp = CMP[id] ? BAY.l / BAY.w : 1, W = RES, H = Math.round(RES * asp); tmpC.width = W + 2; tmpC.height = H + 2;
  tmpX.setTransform(1, 0, 0, 1, 1, 1); tmpX.lineWidth = 3; tmpX.lineJoin = tmpX.lineCap = 'round';
  for (const o of ops) {
    if (!o.p.length) continue; tmpX.globalCompositeOperation = o.hole ? 'destination-out' : 'source-over'; tmpX.beginPath();
    o.p.forEach((q, i) => tmpX[i ? 'lineTo' : 'moveTo'](q[0] * W, q[1] * H)); tmpX.closePath(); tmpX.fill(); tmpX.stroke();
  }
  tmpX.globalCompositeOperation = 'source-over'; tmpX.setTransform(1, 0, 0, 1, 0, 0);
  const w = W + 2, h = H + 2, im = tmpX.getImageData(0, 0, w, h).data, on = (x, y) => x > 0 && y > 0 && x < w - 1 && y < h - 1 && im[(y * w + x) * 4 + 3] > 127;
  const E = new Map(), put = (a, b, c, d) => { const k = a + b * 1000, l = E.get(k); if (l) l.push(c + d * 1000); else E.set(k, [c + d * 1000]); };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (on(x, y)) {
    if (!on(x, y - 1)) put(x, y, x + 1, y); if (!on(x + 1, y)) put(x + 1, y, x + 1, y + 1); if (!on(x, y + 1)) put(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) put(x, y + 1, x, y);
  }
  const outer = [], holes = [];
  while (E.size) {
    const s = E.keys().next().value; let k = s, loop = [];
    do { loop.push([k % 1000, Math.floor(k / 1000)]); const l = E.get(k); if (!l) break; const nx = l.pop(); if (!l.length) E.delete(k); k = nx; } while (k !== s);
    for (let t = 0; t < 3; t++) loop = loop.map((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length]; return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]; });
    const A = area(loop); if (Math.abs(A) < 14) continue;
    const half = loop.length >> 1, sm = [...rdp(loop.slice(0, half + 1), .55).slice(0, -1), ...rdp([...loop.slice(half), loop[0]], .55).slice(0, -1)];
    if (sm.length < 3) continue; (A > 0 ? outer : holes).push(sm.map((p) => [Math.round((p[0] - 1) / W * 1000), Math.round((p[1] - 1) / H * 1000)]));
  }
  const polys = outer.map((o) => ({ o: o.flat(), h: [] }));
  for (const q of holes) { const t = outer.findIndex((o) => inside(o, q[0])); if (t >= 0) polys[t].h.push(q.flat()); }
  return polys.length ? { polys } : null;
}
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function inside(p, q) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
function rdp(p, e) {
  let m = 0, k = 0; const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.hypot(dx, dy) < .01 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / l; if (d > m) { m = d; k = i; } }
  return m > e ? [...rdp(p.slice(0, k + 1), e).slice(0, -1), ...rdp(p.slice(k), e)] : [a, b];
}
const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
function bbox(s) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of s.polys) for (let i = 0; i < p.o.length; i += 2) { a = Math.min(a, p.o[i]); c = Math.max(c, p.o[i]); b = Math.min(b, p.o[i + 1]); d = Math.max(d, p.o[i + 1]); } return { x0: a, y0: b, x1: c, y1: d, cx: (a + c) / 2, cy: (b + d) / 2, w: c - a, h: d - b }; }
const cmSize = (s) => { const b = bbox(s); return [Math.round(b.w * BAY.w / 1000), Math.round(b.h * BAY.l / 1000)]; };

// ---- геометрия ----
const MC = new Map();
const mat = (id, lv) => { const t = tier(lv), K = id + t.color + (lv < 5), old = MC.get(K); if (old) return old; const c = new THREE.Color(t.color).lerp(new THREE.Color(TINT[id]), lv < 5 ? .5 : .28); const m = new THREE.MeshPhongMaterial({ color: c, specular: 0x8899aa, shininess: 50 + Math.min(80, lv * 2) }); MC.set(K, m); return m; };
function shapes(s, map) { return s.polys.map((p) => { const sh = new THREE.Shape(pairs(p.o).map(map)); sh.holes = p.h.map((h) => new THREE.Path(pairs(h).map(map))); return sh; }); }
// одинаковые детали строим один раз: копии моторов и прокачка не тормозят
const GC = new Map(), memo = (k, f) => { let g = GC.get(k); if (!g) { if (GC.size > 160) GC.clear(); GC.set(k, g = f()); } return g; };
const flat = (s, h) => memo('flat' + h + JSON.stringify(s.polys), () => makeFlat(s, h));
const geo = (s, id) => memo(id + JSON.stringify(s.polys), () => makeGeo(s, id));
function makeFlat(s, height, bevel = .012) { // вид сверху -> объём вверх, метры
  const b = bbox(s), kx = BAY.w / 1e5, kz = BAY.l / 1e5;
  const g = new THREE.ExtrudeGeometry(shapes(s, (p) => new THREE.Vector2((b.cx - p[0]) * kx, (p[1] - b.cy) * kz)), { depth: height - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 2 });
  return g.translate(0, 0, bevel).rotateX(-Math.PI / 2);
}
function rows(s, n) { // ширина рисунка по высоте
  const b = bbox(s), out = [];
  for (let k = 0; k < n; k++) {
    const y = b.y0 + (k + .5) / n * b.h; const xs = [];
    for (const p of s.polys) for (const f of [p.o, ...p.h]) for (let i = 0; i < f.length; i += 2) { const j = (i + 2) % f.length; if ((f[i + 1] > y) !== (f[j + 1] > y)) xs.push(f[i] + (y - f[i + 1]) / (f[j + 1] - f[i + 1]) * (f[j] - f[i])); }
    out.push(xs.sort((a, c) => a - c));
  }
  return { b, out };
}
function makeGeo(s, id) { // деталь, вписанная в куб со стороной 1
  const b = bbox(s), k = 1 / Math.max(b.w, b.h);
  if (id === 'inj' || id === 'pistons' || id === 'valves' || id === 'plugs') { // симметричный рисунок вытачиваем как на токарном станке
    const n = 44, r = rows(s, n); let bad = 0; for (const x of r.out) if (x.length !== 2 || Math.abs((x[0] + x[1]) / 2 - b.cx) > b.w * .1) bad++;
    if (bad < n * .12) {
      const H = b.h * k, pts = [new THREE.Vector2(.0001, -H / 2)];
      for (let i = n - 1; i >= 0; i--) { const x = r.out[i]; if (x.length > 1) pts.push(new THREE.Vector2(Math.max(.008, (x[x.length - 1] - x[0]) / 2 * k), H / 2 - (i + .5) / n * H)); }
      pts.push(new THREE.Vector2(.0001, H / 2)); return new THREE.LatheGeometry(pts, 20);
    }
  }
  const depth = { crank: .16, rods: .14, turbo: .4, clutch: .22, diff: .34, brakes: .09, radiator: .1, pistons: .5, valves: .16, plugs: .2, cam: .1, intake: .2, exhaust: .16, blower: .5, filter: .3, cooler: .16, flywheel: .1, gen: .4, pump: .35 }[id] || .2, bv = Math.min(.03, depth / 4);
  const g = new THREE.ExtrudeGeometry(shapes(s, (p) => new THREE.Vector2((p[0] - b.cx) * k, (b.cy - p[1]) * k)), { depth: depth - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2 });
  return g.translate(0, 0, bv - depth / 2);
}
// где в блоке произвольной формы поместятся цилиндры
function layout(s) {
  const b = bbox(s), kx = BAY.w / 1e5, kz = BAY.l / 1e5, W = b.w * kx, L = b.h * kz, along = L >= W, len = along ? L : W, n = Math.max(1, Math.min(8, Math.round(len / .16)));
  const cyl = []; let wMax = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n; let best = [0, 0];
    for (const p of s.polys) {
      const xs = [], c = along ? b.y0 + t * b.h : b.x0 + t * b.w, A = along ? 1 : 0, B = 1 - A;
      for (const f of [p.o, ...p.h]) for (let q = 0; q < f.length; q += 2) { const j = (q + 2) % f.length; if ((f[q + A] > c) !== (f[j + A] > c)) xs.push(f[q + B] + (c - f[q + A]) / (f[j + A] - f[q + A]) * (f[j + B] - f[q + B])); }
      xs.sort((a, d) => a - d); for (let q = 0; q + 1 < xs.length; q += 2) if (xs[q + 1] - xs[q] > best[1] - best[0]) best = [xs[q], xs[q + 1]];
    }
    const k = along ? kx : kz, w = (best[1] - best[0]) * k; if (w < .035) continue; wMax = Math.max(wMax, w);
    const mid = ((best[0] + best[1]) / 2 - (along ? b.cx : b.cy)) * k, pos = (t - .5) * len, two = w > .42, sz = Math.min(len / n * .78, two ? w * .3 : w * .62, .15);
    for (const o of two ? [-w * .22, w * .22] : [0]) cyl.push(along ? { x: -(mid + o), z: -pos, s: sz, i } : { x: -pos, z: -(mid + o), s: sz, i });
  }
  return { cyl, along, len, w: Math.max(wMax, .05), W, L };
}
function buildEngine(parts, lv) {
  const g = new THREE.Group(), A = {}, ups = []; if (!parts.block) { g.userData = { A, tick() {}, explode() {} }; return g; }
  const lay = layout(parts.block), H = .19, ax = new THREE.Vector3(lay.along ? 0 : 1, 0, lay.along ? 1 : 0), cr = new THREE.Vector3(lay.along ? 1 : 0, 0, lay.along ? 0 : 1);
  const reg = (id, o, ex) => { o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); const h = new THREE.Group(); h.add(o); h.userData.ex = ex; A[id] = h; g.add(h); return h; };
  const ry = lay.along ? Math.PI / 2 : 0, one = (id, size) => { const m = new THREE.Mesh(geo(parts[id], id), mat(id, lv[id] || 0)); m.scale.setScalar(size); return m; };
  const bl = new THREE.Group(); bl.add(new THREE.Mesh(flat(parts.block, H), mat('block', lv.block || 0)));
  const dark = new THREE.MeshPhongMaterial({ color: 0x1a1d2b }), ring = new THREE.InstancedMesh(new THREE.CylinderGeometry(.56, .56, .012, 20), dark, Math.max(1, lay.cyl.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  lay.cyl.forEach((c, i) => ring.setMatrixAt(i, M.compose(P.set(c.x, H + .003, c.z), Q.identity(), S.set(c.s, 1, c.s)))); bl.add(ring); reg('block', bl, [0, 0, 0]);
  if (parts.crank) { const m = one('crank', lay.len * 1.02); m.scale.y = Math.min(m.scale.y, .3); m.scale.z = Math.min(m.scale.z, .4); const s = new THREE.Group(); s.add(m); s.rotation.y = ry; s.position.y = .06; reg('crank', s, [0, -.3, 0]); ups.push((t) => { m.rotation.x = t; }); }
  const many = (id, fn, ex) => {
    if (!parts[id] || !lay.cyl.length) return; const im = new THREE.InstancedMesh(geo(parts[id], id), mat(id, lv[id] || 0), lay.cyl.length); im.frustumCulled = false; reg(id, im, ex);
    ups.push((t) => { lay.cyl.forEach((c, i) => { fn(c, Math.sin(t + c.i * 1.7 + (i % 2 && lay.cyl.length > 8 ? 1 : 0))); im.setMatrixAt(i, M.compose(P, Q, S)); }); im.instanceMatrix.needsUpdate = true; });
  };
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry + Math.PI / 2), e = new THREE.Euler();
  many('rods', (c, k) => { P.set(c.x, .1 + k * .02, c.z); Q.copy(yaw); S.setScalar(Math.max(.1, c.s * 1.2)); }, [0, .2, 0]);
  many('pistons', (c, k) => { P.set(c.x, H + .015 + k * .035, c.z); Q.identity(); S.setScalar(c.s * .98); }, [0, .38, 0]);
  many('valves', (c, k) => { P.copy(cr).multiplyScalar(c.s * .72).add(S.set(c.x, H + .055 - k * .015, c.z)); Q.setFromEuler(e.set(lay.along ? 0 : .22, 0, lay.along ? -.22 : 0)); S.setScalar(Math.max(.07, c.s * .9)); }, [0, .58, 0]);
  many('plugs', (c) => { P.copy(cr).multiplyScalar(-c.s * .72).add(S.set(c.x, H + .06, c.z)); Q.setFromEuler(e.set(lay.along ? 0 : -.22, 0, lay.along ? .22 : 0)); S.setScalar(Math.max(.08, c.s)); }, [0, .78, 0]);
  if (parts.turbo) { const sz = Math.max(.13, Math.min(.21, lay.w * .9)), s = new THREE.Group(), m = one('turbo', sz); s.add(m); const pipe = new THREE.Mesh(new THREE.CylinderGeometry(sz * .14, sz * .18, .12, 10), dark); pipe.position.y = -.09; s.add(pipe);
    const fan = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(sz * .3, sz * .05, sz * .12), new THREE.MeshPhongMaterial({ color: 0xffffff })); b.rotation.z = i * 1.047; fan.add(b); } fan.position.z = sz * .16; s.add(fan); s.rotation.y = lay.along ? 0 : Math.PI / 2;
    s.position.copy(ax).multiplyScalar(lay.len / 2 - sz * .25).setY(H + .13); reg('turbo', s, [0, .98, 0]); ups.push((t) => { fan.rotation.z = -t * 1.7; }); }
  if (parts.clutch) { const m = one('clutch', Math.max(.1, Math.min(.18, lay.w * .9))), s = new THREE.Group(); s.add(m); s.rotation.y = lay.along ? 0 : Math.PI / 2; s.position.copy(ax).multiplyScalar(-lay.len / 2).setY(.1); reg('clutch', s, [-ax.x * .3, 0, -ax.z * .3]); ups.push((t) => { m.rotation.z = t; }); }
  // тюнинг
  const put = (id, size, pos, turn, ex, spin) => { if (!parts[id]) return; const m = one(id, size), s = new THREE.Group(); s.add(m); s.rotation.y = turn; s.position.copy(pos); reg(id, s, ex); if (spin) ups.push((t) => { m.rotation[spin[0]] = t * spin[1]; }); };
  const at = (a, c, y) => new THREE.Vector3().copy(ax).multiplyScalar(a).addScaledVector(cr, c).setY(y), end = lay.along ? 0 : Math.PI / 2, cs = lay.cyl.length ? lay.cyl[0].s : .1, sd = Math.min(lay.w, .5), hl = lay.len / 2;
  const side = (k, u) => [cr.x * k, u, cr.z * k], endv = (k, u) => [ax.x * k, u, ax.z * k];
  put('cam', lay.len * .96, at(0, cs * .72, H + .125), ry, [0, .68, 0], ['x', .5]);
  many('inj', (c) => { P.copy(cr).multiplyScalar(-c.s * 1.05).add(S.set(c.x, H + .035, c.z)); Q.setFromEuler(e.set(lay.along ? 0 : -.5, 0, lay.along ? .5 : 0)); S.setScalar(Math.max(.07, c.s * .8)); }, side(-.3, .55));
  put('intake', lay.len * .74, at(0, -sd * .42, H + .07), ry, side(-.4, .35)); put('exhaust', lay.len * .78, at(0, sd * .46, .1), ry, side(.4, .1));
  put('blower', Math.min(.24, lay.len * .42), at(-hl * .12, 0, H + .15), end, [0, 1.15, 0]); put('filter', Math.min(.17, Math.max(.1, lay.w * .7)), at(-hl * .62, 0, H + .14), 0, [0, 1.0, 0]); if (A.filter) A.filter.children[0].rotation.x = Math.PI / 2;
  put('cooler', Math.min(.34, Math.max(.14, lay.w * .95)), at(hl, 0, .1), end, endv(.35, 0)); put('flywheel', Math.min(.2, Math.max(.12, lay.w)), at(-hl * 1.05, 0, .11), end, endv(-.5, 0), ['z', 1]);
  put('gen', .11, at(hl * .96, sd * .36, .15), end, endv(.55, .12), ['z', 1.4]); put('pump', .1, at(hl * .96, -sd * .36, .05), end, endv(.55, -.12), ['z', -1.2]);
  g.userData = { A, lay, tick(t) { for (const u of ups) u(t); }, explode(k) { for (const id in A) { const x = A[id].userData.ex; A[id].position.set(x[0] * k, x[1] * k, x[2] * k); } } };
  g.userData.tick(0); return g;
}
function buildBattery(s, lv) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(flat(s, .2), mat('battery', lv))); const l = layout(s), d = Math.min(l.len * .3, .1), r = Math.min(.018, l.w * .2);
  [['#ff4338', 1], ['#3c7bff', -1]].forEach(([c, k]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .05, 10), new THREE.MeshPhongMaterial({ color: c })); m.position.set(l.along ? 0 : k * d, .21, l.along ? k * d : 0); g.add(m); });
  const m = new THREE.Mesh(new THREE.BoxGeometry(l.along ? l.w * .5 : l.len * .5, .004, l.along ? l.len * .3 : l.w * .3), new THREE.MeshPhongMaterial({ color: 0xffd23a })); m.position.y = .2; g.add(m); return g;
}
// ---- укладка под капот: проверка по точной форме ----
const FC = document.createElement('canvas'), FX = FC.getContext('2d', { willReadFrequently: true }); FC.width = 84; FC.height = 70; // клетка 2 см, поля 11
function footprint(ctx, s, pos, cell) { // pos: x,z в см от центра отсека, r — радианы
  const b = bbox(s), c = Math.cos(pos.r), q = Math.sin(pos.r); ctx.beginPath();
  for (const p of s.polys) for (const f of [p.o, ...p.h]) { for (let i = 0; i < f.length; i += 2) { const x = (f[i] - b.cx) * BAY.w / 1000, y = (f[i + 1] - b.cy) * BAY.l / 1000; ctx[i ? 'lineTo' : 'moveTo']((pos.x + x * c - y * q) / cell, (pos.y + x * q + y * c) / cell); } ctx.closePath(); }
}
function fits(s, pos, others) {
  const draw = (sh, ps) => { FX.setTransform(1, 0, 0, 1, 0, 0); FX.clearRect(0, 0, 84, 70); FX.translate(42, 35); footprint(FX, sh, ps, 2); FX.fillStyle = '#000'; FX.fill(); return FX.getImageData(0, 0, 84, 70).data; };
  const m = draw(s, pos).slice(), hw = BAY.w / 4, hl = BAY.l / 4; let out = 0;
  for (let y = 0; y < 70; y++) for (let x = 0; x < 84; x++) if (m[(y * 84 + x) * 4 + 3] > 160 && (Math.abs(x + .5 - 42) > hw + .3 || Math.abs(y + .5 - 35) > hl + .3)) out++;
  const b = bbox(s); if (out > 2 || Math.abs(pos.x) > 70 || Math.abs(pos.y) > 55 || !b.w) return false;
  for (const o of others) { const d = draw(o.s, o.pos); let hit = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 160 && m[i] > 160) hit++; if (hit > 3) return false; }
  return true;
}
// ищет свободное место: маска формы двигается по клеткам занятости. pack: плотно от левого края
function findPlace(s, others, pack) {
  const W = 84, H = 70, hw = BAY.w / 4, hl = BAY.l / 4, busy = new Uint8Array(W * H), mask = (sh, ps) => { FX.setTransform(1, 0, 0, 1, 0, 0); FX.clearRect(0, 0, W, H); FX.translate(42, 35); footprint(FX, sh, ps, 2); FX.fillStyle = '#000'; FX.fill(); return FX.getImageData(0, 0, W, H).data; };
  for (const o of others) { const d = mask(o.s, o.pos); for (let i = 0; i < busy.length; i++) if (d[i * 4 + 3] > 160) busy[i] = 1; }
  for (const r of [0, Math.PI / 2]) {
    const d = mask(s, { x: 0, y: 0, r }), px = [], c = []; for (let i = 0; i < W * H; i++) if (d[i * 4 + 3] > 160) px.push([i % W, Math.floor(i / W)]); if (!px.length) return null;
    for (let y = -22; y <= 22; y++) for (let x = -30; x <= 30; x++) c.push([pack ? x * 3 + Math.abs(y) * .1 : Math.abs(x) + Math.abs(y) * .5, x, y]); c.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of c) {
      let out = 0, hit = 0; for (const p of px) { const a = p[0] + x, b = p[1] + y; if (Math.abs(a + .5 - 42) > hw + .3 || Math.abs(b + .5 - 35) > hl + .3) { if (++out > 2) break; } else if (busy[b * W + a] && ++hit > 3) break; }
      if (out > 2 || hit > 3) continue; const p = { x: x * 2, y: y * 2, r }; if (fits(s, p, others)) return p;
    }
  }
  return null;
}
