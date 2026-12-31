{
const $ = (i) => document.getElementById(i), root = $('root'), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), short = (n) => { for (const [k, t] of [[1e15, ' квдрлн'], [1e12, ' трлн'], [1e9, ' млрд'], [1e6, ' млн']]) if (n >= k * (k > 1e6 ? 1 : 10)) return (+(n / k).toFixed(n / k < 100 ? 2 : 0)).toString().replace('.', ',') + t; return num(n); }, num = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ' '), fmt = (n) => { if (!Number.isFinite(n)) return '∞ ₴'; let t = '', m = n; if (n >= 1e15) { const e = Math.floor(Math.log10(n)); m = null; t = (n / 10 ** e).toFixed(1).replace('.', ',') + '×10^' + e; } return (m === null ? t : Math.round(m).toString().replace(/\B(?=(\d{3})+$)/g, ' ')) + ' ₴'; }, cash = () => save.inf ? '∞ ₴' : fmt(save.money);
const CARP = ['battery', 'diff', 'brakes', 'radiator'], ALL = [...ENGINE, ...CARP], nameOf = (id) => PARTS.find((p) => p.id === id).name;

// ---------- сохранение: телефон + облако ----------
const KEY = 'draw-engine-save-1';
const fresh = () => ({ v: 1, rev: 0, money: 600, lv: {}, engines: [{ parts: {}, pos: null }], car: {}, bat: null, color: '#ff3b30', hoodOff: false, cam: 0, auto: true, snd: true, intro: 0, rank: 0, wing: 'none', inf: false });
let save = fresh(), dirty = false, cloud = null, cloudReady = false, cloudBusy = false;
const readLocal = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } };
function persist(now) { save.rev++; dirty = true; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } if (now) push(); }
async function push() { if (!cloud || !cloudReady || cloudBusy || !dirty) return; cloudBusy = true; dirty = false; try { await cloud.set({ rev: save.rev, json: JSON.stringify(save) }); } catch (e) { dirty = true; } cloudBusy = false; }
async function connect() {
  try {
    const db = await window.claude?.use('db'), user = await window.claude?.use('user'); if (!db || !user) return;
    const id = await user.id(); if (!id) return; cloud = db.doc('data/users/' + id + '/garage'); const s = await cloud.get();
    if (s.metadata?.fromCache && !s.exists) return;
    if (s.exists) { const d = JSON.parse(s.data().json); if (d.v === 1 && d.rev > save.rev && mode !== 'drive') { save = { ...fresh(), ...d }; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } if (car) { refresh(); tab(curTab); } } else if (d.rev >= save.rev && d.rev !== save.rev) return; }
    cloudReady = true;
  } catch (e) { }
}
setInterval(push, 15000); addEventListener('visibilitychange', () => { if (document.hidden) { persist(true); keys = {}; for (const k of Object.keys(held)) held[k] = 0; sound(true); } });

// ---------- экран: игра всегда горизонтальная ----------
let W = 0, HH = 0, turned = false, quality = Math.min(devicePixelRatio || 1, 1.75);
const gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.outputEncoding = THREE.sRGBEncoding;
// Размер берём у невидимой рамки во весь экран: при повороте айфон присылает событие раньше, чем меняет innerWidth, и кнопки уезжали за край
const box0 = document.createElement('div'); box0.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'; document.body.append(box0);
const area = () => [box0.clientWidth || innerWidth, box0.clientHeight || innerHeight]; let sw = 0, sh = 0;
function fitScreen() { // проверка идёт постоянно, поэтому поздний или пропавший сигнал о повороте не страшен
  const [w, h] = area(), typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName); if (w !== sw || h !== sh) { dropAll(); resize(); }
  if (!typing) { if (scrollX || scrollY) scrollTo(0, 0); for (const e of [document.body, root]) if (e.scrollTop || e.scrollLeft) e.scrollTop = e.scrollLeft = 0; }
}
function resize() {
  const [w, h] = area(); sw = w; sh = h; turned = h > w * 1.05; W = turned ? h : w; HH = turned ? w : h;
  root.style.width = W + 'px'; root.style.height = HH + 'px'; root.style.transform = turned ? `translateX(${w}px) rotate(90deg)` : '';
  gl.setPixelRatio(quality); gl.setSize(W, HH, false); cam.aspect = W / HH; cam.updateProjectionMatrix(); if (!$('draw').hidden) sizeDraw(); if (mode === 'garage') { view(); if (curTab === 'bay') drawBay(); }
}
const local = (e) => turned ? [e.clientY, sw - e.clientX] : [e.clientX, e.clientY];
const within = (e, el) => { let [x, y] = local(e), o = el; while (o && o !== root) { x -= o.offsetLeft - o.scrollLeft; y -= o.offsetTop - o.scrollTop; o = o.offsetParent; } return [x + el.scrollLeft * 0, y]; };

// ---------- сцены ----------
THREE.ColorManagement.legacyMode = false; // цвета из палитры без выцветания
const cam = new THREE.PerspectiveCamera(62, 2, .08, 1500), out = new THREE.Scene(), gar = new THREE.Scene();
const HORIZON = '#bfeaff'; out.fog = new THREE.Fog(HORIZON, 190, 520); out.background = new THREE.Color(HORIZON);
const hemi = new THREE.HemisphereLight(0xdff4ff, 0xa9c08a, .62), sun = new THREE.DirectionalLight(0xfff1cf, 1.15); out.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 190 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .05;
const sky = new THREE.Group(); out.add(sky);
{ // небо, солнце, облака
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;void main(){float h=p.y;vec3 c=mix(vec3(.75,.918,1.),vec3(.34,.74,.98),smoothstep(.0,.28,h));c=mix(c,vec3(.10,.46,.90),smoothstep(.2,.9,h));vec3 s=normalize(vec3(.55,.5,.45));float d=dot(p,s);c=mix(c,vec3(1.,.95,.7),smoothstep(.93,1.,d)*.55);c=mix(c,vec3(1.,.97,.78),smoothstep(.9945,.9955,d));gl_FragColor=vec4(c,1.);}` })); dome.renderOrder = -2; sky.add(dome);
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: .93 }), cg = new THREE.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 13; i++) { const g = new THREE.Group(), a = i * .4833 + World.hash(i, 1) * .3, r = 560 + World.hash(i, 2) * 200; for (let j = 0; j < 5; j++) { const m = new THREE.Mesh(cg, cm), s = 26 - Math.abs(j - 2) * 7; m.position.set((j - 2) * 24, s * .25, 0); m.scale.set(s * 1.25, s * .62, s * .7); g.add(m); } g.position.set(Math.sin(a) * r, 130 + World.hash(i, 3) * 170, Math.cos(a) * r); g.rotation.y = a; sky.add(g); }
}
{ // гараж
  gar.background = new THREE.Color('#ffcf5c'); gar.add(new THREE.HemisphereLight(0xffffff, 0xc98a5a, .75)); const l = new THREE.DirectionalLight(0xfff3df, .85); l.position.set(3, 7, 4); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 18 }); l.shadow.bias = -.001; l.shadow.normalBias = .03; gar.add(l);
  const L = (c) => new THREE.MeshLambertMaterial({ color: c }), b = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; gar.add(m); return m; };
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const x = fc.getContext('2d'); x.fillStyle = '#5b678f'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#54608a'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64); const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(12, 12); ft.encoding = THREE.sRGBEncoding;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: ft })); f.receiveShadow = true; gar.add(f);
  b(24, 7, .3, '#ffc33d', 0, 3.5, -7); b(24, 7, .3, '#ffc33d', 0, 3.5, 9); b(.3, 7, 24, '#ffb02e', -8, 3.5, 0); b(.3, 7, 24, '#ffb02e', 8, 3.5, 0);
  for (const z of [-6.8, 8.8]) b(24, 1.1, .1, '#e8412f', 0, .55, z); for (const q of [-7.8, 7.8]) b(.1, 1.1, 24, '#e8412f', q, .55, 0);
  for (let i = 0; i < 6; i++) b(5, .7, .12, i % 2 ? '#dfe8f5' : '#cbd8ec', 0, .5 + i * .72, -6.75); // ворота
  for (const [q, z, r] of [[-7.2, -3, 0], [-7.2, 3.6, 0], [7.2, 2, 0]]) { b(1, 1.9, 1.6, '#2e6bff', q, .95, z); for (let i = 0; i < 4; i++) b(1.06, .05, 1.4, '#ffd23a', q, .35 + i * .42, z); b(1.1, .1, 1.7, '#1a2350', q, 1.95, z); }
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.32, .14, 10, 22).rotateX(Math.PI / 2), L(0x1b1c28)); t.position.set(5.9, .15 + i * .28, -5.6); t.castShadow = true; gar.add(t); }
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 1, 16), L(['#ff4636', '#1fae5b', '#39b5f2'][i])); c.position.set(-5.8 + i * .85, .5, -6); c.castShadow = true; gar.add(c); }
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.85, .12, 48), L('#ffffff')); pad.position.y = .06; pad.receiveShadow = true; gar.add(pad); const p2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, .13, 48), L('#39b5f2')); p2.position.y = .062; p2.receiveShadow = true; gar.add(p2);
}
// стенд для сборки мотора
const stand = new THREE.Group(); stand.position.set(-4.4, 0, 4.6); gar.add(stand);
{ const m = new THREE.MeshLambertMaterial({ color: 0x1a2350 }), a = new THREE.Mesh(new THREE.CylinderGeometry(.62, .72, .75, 28), m); a.position.y = .375; const c = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .06, 28), new THREE.MeshLambertMaterial({ color: 0xff4636 })); c.position.y = .78; a.castShadow = c.castShadow = c.receiveShadow = true; stand.add(a, c); }
const show = new THREE.Group(); show.position.y = .85; stand.add(show);

// ---------- состояние ----------
let mode = 'load', curTab = 'build', car, phys = new Car(), stats, eng = 0, sel = null, keys = {}, held = { gas: 0, brake: 0, hand: 0 }, stick = [0, 0], explode = 1, explodeT = 1, engT = 0, orbit = 0, orbitV = .5, cp = new THREE.Vector3(), ct = new THREE.Vector3(), gp = new THREE.Vector3(3, 2, 5), gt = new THREE.Vector3(), trip = 0;
const full = (e) => ENGINE.every((p) => e.parts[p]), mounted = () => save.engines.filter((e) => e.pos && full(e)), have = () => EXTRA.filter((id) => mounted().some((e) => e.parts[id])), MAXE = 10;
let toastT; const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 2600); };
const el = (tag, cls, txt, fn) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; if (fn) e.onclick = fn; return e; };
function modal(t, p, btns) { $('code')?.remove(); $('mt').textContent = t; $('mp').textContent = p; $('mb').replaceChildren(...btns.map(([l, f, c]) => el('button', c, l, () => { $('modal').hidden = true; f && f(); }))); $('modal').hidden = false; }
let ride; // то, что работает в обычной езде: уровни не выше RIDE
function restat() { const n = mounted().length || 1, h = have(), lv = {}; for (const k in save.lv) lv[k] = Math.min(RIDE, save.lv[k]); stats = calcStats(save.lv, n, h); ride = calcStats(lv, n, h); phys.stats = realStats(ride, stats); $('gmoney').textContent = cash(); }
function refresh() { restat(); dress(car, save); poseWing(car, save.wing, 1); refreshStand(); }
function refreshStand() {
  while (show.children.length) { const o = show.children[0]; show.remove(o); o.traverse((m) => m.isMesh && m.geometry.dispose()); }
  const e = save.engines[eng]; stand.userData.e = null; const s = sel || nextStep(e);
  if (CARP.includes(s)) { if (save.car[s]) { let m; if (s === 'battery') m = buildBattery(save.car[s], save.lv[s] || 0); else { m = new THREE.Mesh(geo(save.car[s], s), mat(s, save.lv[s] || 0)); m.position.y = .45; m.scale.setScalar(.9); } show.add(m); } }
  if (!show.children.length) { const g = buildEngine(e.parts, save.lv); show.add(g); stand.userData.e = g; }
}
const nextStep = (e) => ENGINE.find((p) => !e.parts[p]) || CARP.find((p) => !save.car[p]) || null;

// ---------- гараж ----------
function view() {
  const V = { build: [[-4.4 + 1.25, 2.15, 4.6 + 1.7], [-4.4, 1.2, 4.6]], bay: [[1.9, 2.75, 4.0], [0, .7, 1.1]], up: [[5.0, 2.2, 5.6], [0, .45, 0]], paint: [[5.2, 1.9, 5.2], [0, .45, 0]], more: [[5.2, 1.9, 5.2], [0, .45, 0]] }[curTab];
  gp.set(...V[0]); gt.set(...V[1]); const pw = $('panel').offsetWidth / W; cam.setViewOffset(W, HH, W * pw / 2, curTab === 'build' ? -HH * .04 : HH * -.03, W, HH);
}
function enterGarage() { mode = 'garage'; $('hud').hidden = true; $('garage').hidden = false; $('toast').classList.add('g'); gar.add(car.root); car.root.position.set(0, .74, 0); car.root.rotation.set(0, 0, 0); car.pivot.rotation.set(0, 0, 0); car.wheels.forEach((w) => { w.h.position.y = -.28; w.st.rotation.y = 0; }); for (const s of car.screens) s.visible = true; cam.up.set(0, 1, 0); refresh(); tab(curTab); cp.copy(gp); ct.copy(gt); car.flame.visible = false; persist(true); }
function tab(t) {
  curTab = t; for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === t); const P = $('panel'); P.replaceChildren(); P.scrollTop = 0; ({ build: pBuild, bay: pBay, up: pUp, paint: pPaint, more: pMore })[t](P); orbit = 0; view(); $('gmoney').textContent = cash();
}
function pBuild(P) {
  const e = save.engines[eng], next = nextStep(e); if (sel && !(e.parts[sel] || save.car[sel] || (EXTRA.includes(sel) && full(e)))) sel = null; const s = sel || next;
  const ch = el('div', 'chips'); save.engines.forEach((x, i) => ch.append(el('button', i === eng ? 'on' : '', 'Мотор ' + (i + 1) + (full(x) ? '' : ' (не собран)'), () => { eng = i; sel = null; refreshStand(); tab('build'); })));
  if (save.engines.every(full) && save.engines.length < MAXE) ch.append(el('button', '', 'Новый мотор', () => { save.engines.push({ parts: {}, pos: null }); eng = save.engines.length - 1; sel = null; persist(); refreshStand(); tab('build'); })); if (ch.children.length > 1) P.append(ch);
  const g = el('div', 'steps'); let done = 0;
  ALL.forEach((id) => { const ok = e.parts[id] || save.car[id]; if (ok) done++; const b = el('button', (ok ? 'ok' : id === next ? 'cur' : '') + (id === s ? ' sel' : ''), nameOf(id), () => { sel = id; refreshStand(); tab('build'); }); b.disabled = !ok && id !== next; g.append(b); });
  const c = el('div', 'card');
  if (s) {
    const i = ALL.indexOf(s), ok = e.parts[s] || save.car[s]; c.append(el('h2', '', i < 0 ? 'Тюнинг: ' + nameOf(s).toLowerCase() : 'Шаг ' + (i + 1) + ' из ' + ALL.length + ': ' + nameOf(s).toLowerCase()), el('p', '', INFO[s][1] + (ok ? ' Материал: ' + tier(save.lv[s] || 0).name + '.' : '')));
    const r = el('div', 'row'); r.append(el('button', 'main', ok ? 'Перерисовать' : 'Нарисовать', () => openDraw(s))); if (!ok) r.append(el('button', '', 'Взять образец', () => install(s, trace(SAMPLE[s], s)))); c.append(r);
  } else c.append(el('h2', '', 'Мотор собран'), el('p', '', e.pos ? 'Стоит под капотом. Любую деталь можно перерисовать: нажми на неё.' : 'Он пока на складе. Открой вкладку «Капот» и найди ему место.'));
  P.append(c, g);
  if (full(e)) { // тюнинг по желанию
    const x = el('div', 'steps'); EXTRA.forEach((id) => x.append(el('button', (e.parts[id] ? 'ok' : 'plus') + (id === s ? ' sel' : ''), (e.parts[id] ? '' : '+ ') + nameOf(id), () => { sel = id; refreshStand(); tab('build'); }))); P.append(el('h2', '', 'Тюнинг'), el('p', '', 'По желанию. Каждая поставленная деталь сразу усиливает машину, и её тоже можно прокачивать.'), x);
  }
  const r2 = el('div', 'row');
  if (Object.keys(e.parts).length > 1) r2.append(el('button', '', explodeT ? 'Показать собранным' : 'Разобрать на виду', () => { explodeT = explodeT ? 0 : 1; tab('build'); }));
  if (done < ALL.length) r2.append(el('button', '', 'Собрать остальное по образцу', () => { for (const id of ALL) if (!e.parts[id] && !save.car[id]) put(id, trace(SAMPLE[id], id)); sel = null; explodeT = 0; finish(e); }));
  if (full(e) && EXTRA.some((id) => !e.parts[id])) r2.append(el('button', '', 'Весь тюнинг по образцу', () => { for (const id of EXTRA) if (!e.parts[id]) put(id, trace(SAMPLE[id], id)); sel = null; explodeT = 0; explode = 1.4; persist(true); refresh(); tab('build'); toast('Тюнинг установлен'); }));
  if (full(e) && save.engines.length < MAXE) r2.append(el('button', '', 'Сделать копию мотора', () => { copies(e, 1); tab('build'); }));
  if (save.engines.length > 1 || Object.keys(e.parts).length) r2.append(el('button', '', 'Удалить мотор', () => dropEngine(e, 'build')));
  if (r2.children.length) P.append(r2);
}
// удаление насовсем: последний мотор заменяется пустой заготовкой
function dropEngine(e, back) { modal('Удалить мотор ' + (save.engines.indexOf(e) + 1) + ' насовсем?', 'Рисунки его деталей пропадут. Уровни прокачки останутся, для нового мотора они тоже работают.', [['Удалить', () => { save.engines = save.engines.filter((x) => x !== e); if (!save.engines.length) save.engines.push({ parts: {}, pos: null }); eng = 0; pick = 0; sel = null; explodeT = 1; persist(true); refresh(); tab(back); toast('Мотор удалён'); }], ['Оставить', null, 'main']]); }
function dropBattery() { modal('Удалить аккумулятор насовсем?', 'Рисунок пропадёт, а уровень прокачки останется. Без аккумулятора машина не поедет, новый можно нарисовать на вкладке «Сборка».', [['Удалить', () => { delete save.car.battery; save.bat = null; pick = 0; sel = null; persist(true); refresh(); tab('bay'); toast('Аккумулятор удалён'); }], ['Оставить', null, 'main']]); }
function put(id, sh) { if (CARP.includes(id)) save.car[id] = sh; else save.engines[eng].parts[id] = sh; }
const others = (skip) => { const o = save.engines.filter((e) => e.pos && e !== skip).map((e) => ({ s: e.parts.block, pos: e.pos })); if (save.bat && skip !== 'bat' && save.car.battery) o.push({ s: save.car.battery, pos: save.bat }); return o; };
function finish(e) { // ставим готовое под капот, если помещается
  let msg = '';
  if (full(e)) { if (!(e.pos && fits(e.parts.block, e.pos, others(e)))) { e.pos = null; e.pos = findPlace(e.parts.block, others(e)); msg = e.pos ? 'Мотор готов и стоит под капотом' : 'Мотор готов, но не влезает: освободи место под капотом'; } }
  if (save.car.battery && !(save.bat && fits(save.car.battery, save.bat, others('bat')))) { save.bat = null; save.bat = findPlace(save.car.battery, others('bat')); if (!save.bat) msg = 'Аккумулятору не хватило места под капотом'; }
  persist(true); refresh(); tab(curTab); if (msg) toast(msg);
}
function install(id, sh) { if (!sh) return; put(id, sh); const e = save.engines[eng]; sel = null; explodeT = full(e) && !CARP.includes(id) ? 0 : 1; if (id === 'block' && e.pos && !fits(sh, e.pos, others(e))) e.pos = null; if (id === 'battery') save.bat = null; explode = 1.6; blip(700); finish(e); if (!$('toast').classList.contains('show')) toast(nameOf(id) + ': готово'); }

// копии мотора: ищем место, а если тесно, пробуем сдвинуть всё плотнее
function copies(src, max) {
  let n = 0, moved = false; const bat = save.car.battery;
  while (n < max && save.engines.length < MAXE) {
    const e = { parts: { ...src.parts }, pos: null }; e.pos = findPlace(e.parts.block, others(null));
    if (!e.pos) {
      const all = [...save.engines.filter((q) => q.pos), e], done = []; let ok = true;
      for (const q of all) { const p = findPlace(q.parts.block, done, true); if (!p) { ok = false; break; } done.push({ s: q.parts.block, pos: p, q }); }
      const b = ok && bat ? findPlace(bat, done, true) : null; if (!ok || (bat && !b)) break;
      for (const d of done) d.q.pos = d.pos; if (bat) save.bat = b; moved = true;
    }
    save.engines.push(e); n++;
  }
  if (n) { persist(true); refresh(); blip(700); }
  toast(!n ? (save.engines.length >= MAXE ? 'Больше ' + MAXE + ' моторов нельзя' : 'Ещё один такой мотор под капот не влезет') : 'Добавлено моторов: ' + n + (moved ? '. Остальные сдвинул плотнее' : '')); return n;
}

// капот: раскладка моторов
let bay = null, pick = 0;
function pBay(P) {
  const items = () => [...save.engines.map((e, i) => full(e) && { e, n: 'Мотор ' + (i + 1), s: e.parts.block, get pos() { return e.pos; }, set pos(p) { e.pos = p; } }), save.car.battery && { e: 'bat', n: 'Аккумулятор', s: save.car.battery, get pos() { return save.bat; }, set pos(p) { save.bat = p; } }].filter(Boolean);
  const c = el('canvas'); c.id = 'bay'; bay = { c, items }; const it = items(); pick = Math.min(pick, Math.max(0, it.length - 1)); const cur = it[pick];
  if (!it.length) { P.append(el('h2', '', 'Капот пока пуст'), el('p', '', 'Собери мотор на вкладке «Сборка», и здесь можно будет выбрать ему место.')); return; }
  const ch = el('div', 'chips'); it.forEach((x, i) => ch.append(el('button', i === pick ? 'on' : '', x.n + (x.pos ? '' : ' (склад)'), () => { pick = i; if (!x.pos) { x.pos = findPlace(x.s, others(x.e)); if (x.pos) { persist(true); refresh(); } else toast(x.n + ' не влезает. Подвинь или сними другое'); } tab('bay'); }))); P.append(ch, c);
  const turn = (a) => { if (!cur.pos) return; for (const f of [1, 2, 3, 4, 5, 6]) { const p = { ...cur.pos, r: cur.pos.r + a * f }; if (fits(cur.s, p, others(cur.e))) { cur.pos = p; persist(); refresh(); drawBay(); return; } } toast('Повернуть не хватает места'); };
  const r = el('div', 'row'); r.append(el('button', '', cur.pos ? 'Снять на склад' : 'Поставить', () => { if (cur.pos) cur.pos = null; else { cur.pos = findPlace(cur.s, others(cur.e)); if (!cur.pos) toast('Не влезает: места под капотом мало'); } persist(true); refresh(); tab('bay'); }), el('button', '', 'Удалить', () => cur.e === 'bat' ? dropBattery() : dropEngine(cur.e, 'bay')), el('button', '', 'Повернуть', () => turn(Math.PI / 12))); P.append(r);
  const r4 = el('div', 'row'); if (it.some((x) => x.pos)) r4.append(el('button', '', 'Снять всё на склад', () => { for (const x of it) x.pos = null; persist(true); refresh(); tab('bay'); toast('Под капотом пусто. Нажми на мотор, чтобы вернуть его'); })); r4.append(el('button', save.hoodOff ? 'on' : '', save.hoodOff ? 'Капот снят' : 'Снять капот', () => { save.hoodOff = !save.hoodOff; persist(true); tab('bay'); }));
  const src = cur.e === 'bat' ? save.engines.find(full) : cur.e; if (src) { const r3 = el('div', 'row'); r3.append(el('button', '', 'Ещё один такой мотор', () => { copies(src, 1); tab('bay'); }), el('button', 'main', 'Забить весь капот', () => { copies(src, MAXE); tab('bay'); })); P.append(r3); }
  P.append(r4);
  let drag = null; c.onpointerdown = (e) => { const [x, y] = bayPt(e), its = items(); drag = null; its.forEach((q, i) => { if (!q.pos) return; const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); footprint(g, q.s, q.pos, 1); const b = bbox(q.s), near = Math.hypot(q.pos.x - x, q.pos.y - y) < Math.max(9, Math.min(b.w * .06, b.h * .05)); if (g.isPointInPath(x, y) || near) { drag = { q, i, dx: q.pos.x - x, dy: q.pos.y - y, old: q.pos }; } g.restore(); }); if (drag) { c.setPointerCapture(e.pointerId); if (drag.i !== pick) { pick = drag.i; [...ch.children].forEach((b, i) => b.classList.toggle('on', i === pick)); } } drawBay(); };
  c.onpointermove = (e) => { if (!drag) return; const [x, y] = bayPt(e); drag.q.pos = { x: Math.round(x + drag.dx), y: Math.round(y + drag.dy), r: drag.old.r }; bay.bad = !fits(drag.q.s, drag.q.pos, others(drag.q.e)); if (!bay.bad) drag.ok = drag.q.pos; drawBay(); };
  c.onpointerup = c.onpointercancel = () => { if (!drag) return; const moved = drag.i !== pick; if (bay.bad) { drag.q.pos = drag.ok || drag.old; toast('Там не помещается, вернул на ближайшее место'); } bay.bad = false; drag = null; persist(); refresh(); tab('bay'); };
  requestAnimationFrame(drawBay);
}
const bayK = () => { const c = bay.c, w = c.clientWidth, h = c.clientHeight; return [w, h, Math.min((w - 16) / BAY.w, (h - 24) / BAY.l)]; };
const bayPt = (e) => { const [x, y] = within(e, bay.c), [w, h, k] = bayK(); return [(x - w / 2) / k, (y - h / 2 - 5) / k]; };
function drawBay() {
  if (!bay || !bay.c.isConnected) return; const c = bay.c, [w, h, k] = bayK(); if (!w) return; c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.scale(2, 2); g.translate(w / 2, h / 2 + 5);
  g.fillStyle = '#fff'; g.font = '700 13px Rubik,system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('Нос машины', 0, -BAY.l * k / 2 - 5); g.scale(k, k);
  g.fillStyle = '#1b2040'; g.fillRect(-BAY.w / 2, -BAY.l / 2, BAY.w, BAY.l); g.strokeStyle = '#ffffff22'; g.lineWidth = .4; g.beginPath(); for (let x = -60; x <= 60; x += 10) { g.moveTo(x, -BAY.l / 2); g.lineTo(x, BAY.l / 2); } for (let y = -40; y <= 40; y += 10) { g.moveTo(-BAY.w / 2, y); g.lineTo(BAY.w / 2, y); } g.stroke();
  bay.items().forEach((q, i) => { if (!q.pos) return; footprint(g, q.s, q.pos, 1); g.fillStyle = bay.bad && i === pick ? '#ff4636' : q.e === 'bat' ? '#39b5f2' : tier(save.lv.block || 0).color; g.fill('evenodd'); g.lineWidth = i === pick ? 1.8 : .8; g.strokeStyle = i === pick ? '#ffc821' : '#fff'; g.stroke(); g.fillStyle = '#1a2350'; g.font = '900 8px Rubik,system-ui,sans-serif'; g.fillText(q.e === 'bat' ? 'АКБ' : q.n.slice(6), q.pos.x, q.pos.y + 3); });
}
// покупка уровней: сначала самые дешёвые. all: пока хватает денег, иначе по k уровней каждой детали. С бесконечными деньгами ничего не списывается
function buy(list, all, k = 1) {
  list = list.filter((p) => (save.lv[p.id] || 0) < MAXL); if (!list.length) { toast('Уже максимальный уровень: ' + short(MAXL)); return; } if (save.inf) all = false;
  let n = 0, spent = 0, fresh1 = false;
  if (save.inf) for (const p of list) { const l = save.lv[p.id] || 0, to = Math.min(MAXL, l + k); if (tier(to).name !== tier(l).name) fresh1 = true; save.lv[p.id] = to; n += to - l; }
  const take = (p) => { const l = save.lv[p.id] || 0, c = price(l); if (l >= MAXL || c > save.money) return false; save.money -= c; spent += c; save.lv[p.id] = l + 1; if (tier(l + 1).name !== tier(l).name) fresh1 = true; n++; return true; }, by = (a, b) => (save.lv[a.id] || 0) - (save.lv[b.id] || 0);
  if (save.inf); else if (all) while (n < 3000 && take([...list].sort(by)[0])); else for (const p of [...list].sort(by)) { let i = 0; while (i < k && take(p)) i++; if (!i) break; }
  if (!n) { toast('Не хватает денег. Заработай на трюках и гонках'); return; }
  persist(); blip(500 + Math.min(n, 90) * 8); if (fresh1) refresh(); else restat(); const P = $('panel'), top = P.scrollTop; tab('up'); P.scrollTop = top; if (list.length > 1) toast('Улучшений: ' + short(n) + (save.inf ? '' : ', потрачено ' + fmt(spent))); else if (fresh1) toast('Новый материал: ' + tier(save.lv[list[0].id]).name);
}
function pUp(P) {
  const s = ride, over = stats.vmax > ride.vmax || stats.acc > ride.acc, st = el('div', 'card stats'), hv = have(), list = PARTS.filter((p) => !p.x || hv.includes(p.id)), fast = list.filter((p) => p.acc || p.v), open = fast.filter((p) => (save.lv[p.id] || 0) < MAXL), sum = open.reduce((a, p) => a + price(save.lv[p.id] || 0), 0);
  [['Скорость', num(Math.min(over ? VCAP : 1e99, s.vmax) * 3.6) + ' км/ч'], ['Ускорение', num(s.acc / 5.5 * 100) + '%'], ...(over ? [['На трассе', short(stats.vmax * 3.6) + ' км/ч'], ['На трассе', short(stats.acc / 5.5 * 100) + '%']] : []), ['Тормоза', num(s.brake / 11 * 100) + '%'], ['До перегрева', num(12 * s.cool) + ' с'], ['Доход', '×' + (income(save.lv) < 1000 ? income(save.lv).toFixed(2) : short(income(save.lv)))], ['Моторов', mounted().length]].forEach(([a, b]) => { const q = el('span', '', a); q.append(el('b', '', b)); st.append(q); });
  const r = el('div', 'row two'), b1 = el('button', 'main', 'Всё для скорости +1', () => buy(fast)), b2 = el('button', '', 'На все деньги', () => buy(fast, true)); b1.append(el('small', '', !open.length ? 'максимум' : save.inf ? 'бесплатно' : fmt(sum))); b2.append(el('small', '', 'разгон и скорость'));
  if (save.inf) { const o = list.some((p) => (save.lv[p.id] || 0) < MAXL); r.classList.add('four'); for (const k of [1, 100, 10000, 1e6, 1e9, MAXL]) { const b = el('button', k === 1 ? 'main' : '', k === MAXL ? 'До максимума' : 'Все +' + (k < 1e6 ? num(k) : k < 1e9 ? '1 млн' : '1 млрд'), () => buy(list, false, k)); b.append(el('small', '', o ? 'бесплатно' : 'максимум')); r.append(b); } } else r.append(b1, b2);
  const g = el('div', 'ups'); list.forEach((p) => { const l = save.lv[p.id] || 0, c = price(l), top = l >= MAXL, b = el('button', !top && !save.inf && save.money < c ? 'no' : '', p.name, () => buy([p])); b.append(el('small', '', 'Ур. ' + short(l) + ', ' + tier(l).name), el('b', '', top ? 'Максимум' : save.inf ? 'Бесплатно' : fmt(c))); g.append(b); }); P.append(st); if (over) P.append(el('p', '', 'В обычной езде работают уровни до ' + num(RIDE) + '. Всё, что выше, раскрывается на трассе: в замере и в гонке.')); P.append(r, g);
  if (hv.length < EXTRA.length) P.append(el('p', '', 'Ещё ' + (EXTRA.length - hv.length) + ' деталей тюнинга можно поставить на вкладке «Сборка».'));
}
function pPaint(P) {
  const W = [['none', 'Без спойлера', 'Обычная езда: можно и боком, и сальто.'], ['small', 'Маленький', 'Держит дорогу как большой, но едет боком: газ и руль сразу срывают корму. На ходу убирается в багажник кнопкой «Спойлер», и машина едет как обычная.'], ['big', 'Большой', 'Машина приклеена к земле и поворачивает как по рельсам. Дрифта почти нет. С любым спойлером сальто только с трамплинов.']];
  const wr = el('div', 'row'); W.forEach(([k, n]) => wr.append(el('button', save.wing === k ? 'on' : '', n, () => { save.wing = k; wingK = 1; poseWing(car, k, 1); persist(); blip(600); tab('paint'); }))); P.append(el('h2', '', 'Спойлер'), wr, el('p', '', W.find((q) => q[0] === save.wing)[2]));
  P.append(el('h2', '', 'Цвет кузова')); const g = el('div', 'sw'); ['#ff3b30', '#ff8a1f', '#ffc821', '#2fc45f', '#12b5c9', '#2e6bff', '#8a4dff', '#ff5fa8', '#ffffff', '#c9d2e0', '#6b7489', '#23283d', '#7a1f2b', '#0f5c4a', '#b8ff3c', '#8a5a34'].forEach((c) => { const b = el('button', save.color === c ? 'on' : '', '', () => { save.color = c; car.paint.color.set(c); persist(); tab('paint'); }); b.style.background = c; b.setAttribute('aria-label', 'Цвет ' + c); g.append(b); }); P.append(g);
  P.append(el('p', '', 'Проведи пальцем по гаражу слева, чтобы повернуть машину.'));
}
// всё остальное: код, перенос, начать заново
function pMore(P) {
  P.append(el('h2', '', 'Секретный код')); const f = el('div', 'codes'), i = el('input'); i.type = 'text'; i.placeholder = 'Впиши код'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); i.setAttribute('autocorrect', 'off'); i.setAttribute('aria-label', 'Секретный код'); i.enterKeyHint = 'done';
  const go = () => { const t = i.value.trim(); i.blur(); scrollTo(0, 0); if (/^MOTOR1:/.test(t)) return load(t); if (t.toLowerCase() !== 'crocodill') { toast(t ? 'Такого кода нет' : 'Сначала впиши код'); return; } if (save.inf) { toast('Деньги и так бесконечные'); return; } save.inf = true; persist(true); blip(990); tab('more'); toast('Деньги теперь бесконечные, трать сколько хочешь'); };
  i.onkeydown = (e) => { if (e.key === 'Enter') go(); }; f.append(i, el('button', 'main', 'Ввести', go)); P.append(f);
  if (save.inf) P.append(el('p', '', 'Бесконечные деньги включены. Обычных при этом ' + fmt(save.money) + ', они не тратятся.'), el('button', '', 'Выключить бесконечные деньги', () => { save.inf = false; persist(true); tab('more'); toast('Деньги снова обычные'); }));
  P.append(el('h2', '', 'Сохранение'), el('p', '', 'Игра сохраняется сама. Кодом прогресс можно перенести в другое место.'), el('button', '', 'Перенести сохранение', transfer), el('h2', '', 'Новая игра'), el('p', '', 'Всё сначала: пустой гараж, 600 ₴, нулевые уровни.'), el('button', 'bad', 'Начать игру заново', () => modal('Начать игру заново?', 'Сотрётся всё: деньги, бесконечные деньги, уровни, моторы, рисунки, цвет, спойлер и победы в гонках. Вернуть будет нельзя.', [['Стереть всё', restart], ['Оставить', null, 'main']])));
}
function restart() {
  race.stop(); const r = save.rev; save = fresh(); save.rev = r; eng = pick = trip = nWait = 0; sel = null; explode = explodeT = 1; wingOut = true; wingK = 1; phys.hot = false; phys.heat = 0; phys.nitro = 0; phys.auto = save.auto; $('bSnd').classList.toggle('off', !save.snd); $('tricks').replaceChildren(); hudM();
  persist(true); refresh(); tab('build'); toast('Новая игра началась. Собери первый мотор');
}

// ---------- перенос сохранения между браузером и приложением ----------
function transfer() {
  modal('Перенести сохранение', 'Скопируй код здесь, открой игру в другом месте и вставь его там в это же поле.', [['Скопировать код', () => { setTimeout(() => copy(), 0); }, 'main'], ['Загрузить код', () => load(box.value)], ['Закрыть', null]]);
  const box = el('textarea'); box.id = 'code'; box.placeholder = 'Вставь код сюда'; box.setAttribute('aria-label', 'Код сохранения'); $('mp').after(box);
  const copy = async () => { const s = 'MOTOR1:' + JSON.stringify(save); let ok = false; try { await navigator.clipboard.writeText(s); ok = true; } catch (e) { const t = el('textarea'); t.value = s; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) { } t.remove(); } toast(ok ? 'Код скопирован' : 'Не удалось скопировать код'); };
}
const okShape = (s) => s && Array.isArray(s.polys) && s.polys.length && s.polys.every((p) => [p.o, ...p.h].every((f) => Array.isArray(f) && f.length > 5 && f.every(Number.isFinite)));
const okPos = (p) => p === null || p && [p.x, p.y, p.r].every(Number.isFinite);
function load(t) {
  let s = null; try { s = JSON.parse(t.trim().replace(/^MOTOR1:/, '')); if (!(s.v === 1 && Number.isFinite(s.money) && s.engines.length && s.engines.every((e) => okPos(e.pos) && Object.values(e.parts).every(okShape)) && Object.values(s.car).every(okShape) && okPos(s.bat) && Object.values(s.lv).every((n) => Number.isInteger(n) && n >= 0) && /^#[0-9a-f]{6}$/i.test(s.color))) s = null; else if (!['none', 'small', 'big'].includes(s.wing)) s.wing = 'none'; if (s) { s.inf = s.inf === true; for (const k in s.lv) s.lv[k] = Math.min(MAXL, s.lv[k]); } } catch (e) { s = null; }
  if (!s) { toast('Код не подошёл. Скопируй его целиком'); return; }
  modal('Загрузить это сохранение?', 'В нём ' + (s.inf ? 'бесконечные деньги' : fmt(s.money)) + ' и моторов: ' + s.engines.length + '. Текущий прогресс здесь заменится.', [['Загрузить', () => { const r = Math.max(save.rev, s.rev || 0); save = { ...fresh(), ...s, rev: r }; eng = 0; sel = null; persist(true); refresh(); tab('paint'); toast('Сохранение загружено'); }, 'main'], ['Отмена', null]]);
}

// ---------- рисование ----------
let D = null; const dc = $('dc');
function openDraw(id) { D = { id, ops: [], hole: 0, cur: null }; $('dt').textContent = nameOf(id) + ', вид ' + INFO[id][0]; $('dh').textContent = CMP[id] ? 'Обведи форму пальцем. Поле равно месту под капотом, верх поля смотрит на нос машины.' : 'Обведи форму пальцем. Контур замкнётся сам. Размер ни на что не влияет.'; $('draw').hidden = false; mode2(0); sizeDraw(); }
const mode2 = (h) => { D.hole = h; $('dAdd').classList.toggle('on', !h); $('dCut').classList.toggle('on', !!h); };
function sizeDraw() { const w = $('dwrap').clientWidth, h = $('dwrap').clientHeight, a = CMP[D.id] ? BAY.l / BAY.w : 1, s = Math.min(w, h / a); dc.style.width = s + 'px'; dc.style.height = s * a + 'px'; dc.width = s * 2; dc.height = s * a * 2; paintDraw(); }
const layer = document.createElement('canvas');
function paintDraw() {
  const g = dc.getContext('2d'), w = dc.width, h = dc.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#17346e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff1c'; g.lineWidth = 2; g.beginPath(); const st = CMP[D.id] ? w / 12.4 : w / 10; for (let x = st; x < w; x += st) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = st; y < h; y += st) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
  const path = (c, p, close) => { c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * w, q[1] * h)); if (close) c.closePath(); };
  g.setLineDash([12, 10]); g.strokeStyle = '#ffffff55'; g.lineWidth = 3; for (const o of SAMPLE[D.id]) { path(g, o.p, 1); g.stroke(); } g.setLineDash([]);
  layer.width = w; layer.height = h; const c = layer.getContext('2d'); c.lineJoin = c.lineCap = 'round'; c.lineWidth = w * .02; for (const o of D.ops) { c.globalCompositeOperation = o.hole ? 'destination-out' : 'source-over'; c.fillStyle = c.strokeStyle = '#ffc821'; path(c, o.p, 1); c.fill(); c.stroke(); } g.drawImage(layer, 0, 0);
  if (D.cur) { path(g, D.cur, 0); g.strokeStyle = D.hole ? '#ff4636' : '#fff'; g.lineWidth = 8; g.lineJoin = g.lineCap = 'round'; g.stroke(); }
  if (CMP[D.id]) { const s = D.ops.length && trace(D.ops, D.id); g.fillStyle = '#fff'; g.font = '700 30px Rubik,system-ui,sans-serif'; g.textAlign = 'left'; const z = s && cmSize(s); g.fillText(z ? z[0] + ' × ' + z[1] + ' см' : BAY.w + ' × ' + BAY.l + ' см', 16, h - 18); }
}
const dpt = (e) => { const [x, y] = within(e, dc); return [clamp(x / dc.clientWidth, .005, .995), clamp(y / dc.clientHeight, .005, .995)]; };
dc.onpointerdown = (e) => { dc.setPointerCapture(e.pointerId); D.cur = [dpt(e)]; }; dc.onpointermove = (e) => { if (!D || !D.cur) return; const p = dpt(e), l = D.cur[D.cur.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > .006) { D.cur.push(p); paintDraw(); } };
dc.onpointerup = dc.onpointercancel = () => { if (!D || !D.cur) return; if (D.cur.length > 1) D.ops.push({ p: D.cur, hole: D.hole }); D.cur = null; paintDraw(); };
$('dAdd').onclick = () => mode2(0); $('dCut').onclick = () => mode2(1); $('dUndo').onclick = () => { D.ops.pop(); paintDraw(); }; $('dClr').onclick = () => { D.ops = []; paintDraw(); }; $('dSmp').onclick = () => { D.ops = SAMPLE[D.id].map((o) => ({ ...o })); paintDraw(); }; $('dX').onclick = () => { $('draw').hidden = true; D = null; };
$('dOk').onclick = () => { const s = D.ops.length && trace(D.ops, D.id); if (!s) { toast('Сначала нарисуй контур детали'); return; } const id = D.id; if (id === 'battery' && !fits(s, { x: 0, y: 0, r: 0 }, [])) { toast('Такой аккумулятор не влезет под капот'); return; } $('draw').hidden = true; D = null; install(id, s); };

// ---------- выезд ----------
$('go').onclick = () => {
  const miss = CARP.filter((p) => !save.car[p]).map(nameOf); if (!save.engines.some(full)) { sel = null; tab('build'); toast('Сначала собери мотор целиком'); return; } if (miss.length) { sel = null; tab('build'); toast('Не хватает: ' + miss.join(', ').toLowerCase()); return; }
  if (!mounted().length) { tab('bay'); toast('Поставь мотор под капот'); return; } if (!save.bat) { tab('bay'); toast('Поставь аккумулятор'); return; } drive();
};
function drive() {
  sound(); $('garage').hidden = true; $('hud').hidden = false; $('toast').classList.remove('g', 'show'); mode = 'drive'; out.add(car.root);  phys.auto = save.auto; phys.stats = realStats(ride, stats); trip = 0; $('trip').textContent = ''; T.reset(); buildGauges(); camYaw = 0; car.hood.visible = !save.hoodOff; car.bay.visible = save.hoodOff; car.hood.rotation.x = 0; place(0, -12); hudM();
  $('bAuto').textContent = save.auto ? 'АКП' : 'МКП'; $('gears').hidden = save.auto; $('stick').hidden = false; wingOut = true; wingK = 1; $('bWing').hidden = save.wing !== 'small'; if (save.intro !== 4) { save.intro = 4; persist(); modal('Как играть', 'Слева руль, справа педали. Газ, руль и короткий ручник: машина уйдёт боком. Дальше держи газ и веди занос стиком, можно перекладывать из стороны в сторону.\nКнопка «Трасса» переносит на ровную прямую, там замер разгона и гонки с соперниками.\nВ воздухе тяни стик: в стороны крутит бочку, вверх и вниз сальто.\nДеньги дают за прыжки, перевороты, занос и сбитые предметы.\nНитро: 5 секунд, впятеро быстрее, потом 60 секунд перезарядки. С газа можно сдвинуть палец прямо на нитро, газ не отпустится.\nСпойлеры выбираются в гараже, вкладка «Вид»: они меняют всю езду. Со спойлером по кольцу можно ездить на любой скорости: наклони стик внутрь круга и держи.\nЕсли долго держать мотор в отсечке, он перегреется и заглохнет, пока сам не остынет. Детали при этом целы.', [['Поехали', null, 'main']]); }
}
$('bGarage').onclick = () => { race.stop(); T.bank(); if (trip) toast('За выезд заработано ' + fmt(trip)); enterGarage(); };
function place(x, z, a = 0) { dropAll(); phys.reset(x, z, a); T.reset(); R.off(); camYaw = a; for (let i = 0; i < 60 && World.update(x, z, 4) > 4; i++); cp.set(x - Math.sin(a) * 6, phys.p.y + 2, z - Math.cos(a) * 6); marks.clear(); atStrip(); }
const atStrip = () => { const s = World.stripDist(phys.p.x, phys.p.z) < 1; $('bTrack').textContent = s ? 'Кольцо' : 'Трасса'; return s; };
$('bTrack').onclick = () => { race.stop(); T.bank(); const h = phys.heat, hot = phys.hot; if (atStrip()) place(107, 0, Math.PI); else place(World.STRIP.x, World.STRIP.start - 3); phys.heat = h; phys.hot = hot; };
const nitro = () => { if (mode !== 'drive' || nWait > 0 || phys.hot || !$('modal').hidden || (race.on && race.t < 0)) return; phys.nitro = NITRO_T; nWait = NITRO_WAIT + NITRO_T; shake = .35; noise(1.3, 1900, .5); say('Нитро!'); };
const flipWing = () => { if (mode !== 'drive' || save.wing !== 'small') return; wingOut = !wingOut; noise(.25, 900, .25); say(wingOut ? 'Спойлер поднят: дрифт' : 'Спойлер убран'); }; $('bWing').onclick = flipWing;
// гонка по прямой против трёх соперников: их сила идёт от твоей машины и растёт с победами
const LANE = [-323, -329, -317, -311], PRIZE = { 402: 400, 1000: 700, 3000: 1500, 10000: 4000 }, NAMES = ['Гайка', 'Клапан', 'Шайба'];
const race = {
  on: false, t: 0, bots: [], gate: null,
  menu() { modal('Гонка', 'Три соперника, прямая трасса. На старте нитро у всех полное. Уровень соперников: ' + (save.rank + 1) + '.', [...Object.keys(PRIZE).map((d) => [(d < 1000 ? d + ' м' : d / 1000 + ' км') + ': ' + fmt(PRIZE[d] * income(save.lv)), () => this.start(+d)]), ['Не сейчас', null]]); },
  start(d) {
    T.bank(); this.stop(); place(LANE[0], -3); nWait = 0; $('bRace').hidden = true; this.on = true; this.d = d; this.end = d * REAL; this.t = -3.5; this.n = 9; const r = save.rank, top = Math.min(.995, .86 + .012 * r);
    phys.newRun({ v: {}, d: { goal: this.end + 3 } }, true); this.bots = ['#ffc821', '#2fc45f', '#8a4dff'].map((c, i) => { const b = new Bot(realStats(stats).raw, top - i * .05 + (Math.random() - .5) * .02, LANE[i + 1], Math.max(.1, 1.3 - r * .07) + Math.random() * .8 + i * .5), m = buildBot(c); out.add(m.root); return Object.assign(b, { m, name: NAMES[i] }); });
    const g = this.gate = new THREE.Group(), M = (c) => new THREE.MeshLambertMaterial({ color: c }); for (const x of [-15.5, 15.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.6, 8, .6), M('#ff4636')); p.position.set(x, 4, 0); g.add(p); }
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { const q = new THREE.Mesh(new THREE.BoxGeometry(1.94, .9, .3), M((i + j) % 2 ? '#ffffff' : '#1a2350')); q.position.set(-14.5 + i * 1.94, 7 + j * .9, 0); g.add(q); }
    const f = new THREE.Mesh(new THREE.PlaneGeometry(28, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); f.position.y = .03; g.add(f); g.position.set(World.STRIP.x, 0, this.end); out.add(g); this.pose(0);
  },
  stop() { for (const b of this.bots) out.remove(b.m.root); if (this.gate) { out.remove(this.gate); this.gate.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } this.bots = []; this.gate = null; this.on = false; $('count').textContent = ''; $('run').hidden = true; },
  pose(dt) { const P = phys.p.z, Z = P + phys.ahead; if (this.gate) { this.gate.position.z = P + this.end - Z; this.gate.visible = Math.abs(this.end - Z) < 4000; }
    for (const b of this.bots) { const rel = b.z - Z; b.m.root.visible = Math.abs(rel) < 3000; b.m.root.position.set(b.x, World.terrain(b.x, P).y + .62, P + rel); b.m.root.rotation.y = Math.atan2(b.vx, Math.max(b.v, 8)); b.m.body.rotation.x = -clamp(b.a * .004, -.03, .06); for (const w of b.m.wheels) w.rotation.x += b.v / .34 * dt; b.m.flame.visible = b.nitro; if (b.nitro) b.m.flame.userData.tick(last * .001 + b.lane); } },
  tick(dt) {
    if (!this.on) return; const t0 = this.t, c = $('count'); if (t0 < 0) this.t += dt; else this.t = phys.clock - this.c0;
    if (this.t < 0) { const k = Math.min(3, Math.ceil(-this.t)); if (k !== this.n) { this.n = k; c.textContent = k; blip(440); } return; }
    if (t0 < 0) { c.textContent = 'Старт!'; blip(880); this.t = 0; this.c0 = phys.clock; return; } if (this.t > .9) c.textContent = '';
    { const e = this.t - t0, n = Math.max(1, Math.ceil(e / (stats.acc > 1700 ? .0005 : .004))), h = e / n; for (const b of this.bots) for (let i = 0; i < n && e > 0; i++) { const z0 = b.z; b.v0 = b.v; b.step(h, t0 + i * h); if (!b.end && b.z >= this.end) { const u = b.v0, a = (b.v - u) / h, L = this.end - z0; b.end = t0 + i * h + Math.min(h, 2 * L / (u + Math.sqrt(Math.max(0, u * u + 2 * a * L)) + 1e-12)); } } }
    const Z = phys.p.z + phys.ahead, D = phys.real - phys.v.z;
    for (const b of this.bots) { const rz = phys.p.z + b.z - Z; if (Math.abs(b.z - Z) < 6 && Math.abs(b.x - phys.p.x) < 4) for (const k of [-1.2, 0, 1.2]) { const h = phys.hitRound(b.x, World.terrain(b.x, rz).y + .5, rz + k, .85); if (!h) continue; h.n.y *= .2; h.n.normalize(); const vn = -(phys.v.x - b.vx) * h.n.x - phys.v.y * h.n.y - (phys.v.z + (phys.ex ? D : 0) - b.v) * h.n.z; if (vn > 0) { const j = vn * .55; phys.v.addScaledVector(h.n, j); b.vx -= h.n.x * j; b.v = Math.max(0, b.v - h.n.z * j); if (vn > 2) thump(vn * .05); } phys.p.addScaledVector(h.n, h.pen * .5); b.x -= h.n.x * h.pen * .5; } }
    this.pose(dt); const z = phys.p.z, g = phys.run && phys.run.at.goal, fin = g ? g - this.c0 : 0, pos = 1 + this.bots.filter((b) => fin ? b.end && b.end < fin : b.end || b.z > Z).length;
    if (frames % 5 === 0) R.show([['Место', pos + ' из 4'], ['До финиша', Math.max(0, Math.round((this.end - Z) / REAL)) + ' м'], ['Скорость', short(phys.real * 3.6 / REAL) + ' км/ч'], ['Время', this.t]]);
    if (World.stripDist(phys.p.x, z) > 60) { this.stop(); toast('Гонка отменена: ты уехал с трассы'); return; }
    if (fin) this.t = fin; if (fin || this.bots.every((b) => b.end && this.t - b.end > 12)) this.finish(fin ? pos : 4);
  },
  finish(pos) {
    const base = PRIZE[this.d] * [1, .4, .15, 0][pos - 1], d = this.d, got = Math.round(base * income(save.lv) / 5) * 5, time = sec(this.t), win = this.bots.filter((b) => b.end).sort((a, b) => a.end - b.end).slice(0, pos - 1).map((b) => b.name); T.bank();
    if (pos === 1) save.rank++; else save.rank = Math.max(0, save.rank - 1); if (base) pay('Гонка, ' + pos + ' место', base); persist(true); keys = {}; dropAll();
    modal(pos === 1 ? 'Победа!' : 'Ты приехал ' + ['', '', 'вторым', 'третьим', 'четвёртым'][pos], (win.length ? 'Впереди: ' + win.join(', ') + '.\n' : '') + 'Время: ' + time + '. ' + (got ? 'Приз: ' + fmt(got) + '.' : 'Приза нет.') + (pos === 1 ? '\nВ следующей гонке соперники будут сильнее.' : '\nСоперники станут чуть слабее. Попробуй включить нитро раньше.'), [['Ещё раз', () => this.start(d), 'main'], ['Дальше', () => this.stop()]]);
  }
};
$('bRace').onclick = () => race.menu();
// замер разгона на трассе: стартует сам, когда трогаешься с места
const SPLIT = [100, 200, 300, 500, 1000, 2500, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12], sec = (t) => { if (t >= .1 || !t) return t.toFixed(2) + ' с'; for (const [k, n] of [[1e3, ' мс'], [1e6, ' мкс'], [1e9, ' нс'], [1e12, ' пс']]) if (t * k >= 1 || k === 1e12) return (+(t * k).toPrecision(2)).toString().replace('.', ',') + n; };
const R = {
  off() { this.on = this.arm = false; $('run').hidden = true; },
  tick(dt) {
    if (race.on) return; const v = phys.real * 3.6 / REAL; if (frames % 10 === 0) { $('bRace').hidden = v > 12; this.s = atStrip(); if (!this.s && this.on) this.off(); } if (!this.s) { phys.run = null; this.arm = false; return; }
    if (v < 1.5) { if (!this.arm || !phys.run) { this.arm = true; this.on = false; this.show([['Замер', 'жми газ']]); } if (!phys.in.gas && !phys.nitro || !phys.run) { const k = REAL / 3.6, m = {}; for (const s of SPLIT) m[s] = s * k; m.max = stats.vmax * REAL * .97; phys.newRun({ v: m, d: { d402: 402 * REAL, d1000: 1000 * REAL } }); } return; }
    if (this.arm) { this.arm = false; this.on = true; if (phys.run) phys.run.go = true; }
    const r = phys.run; if (!this.on || !r) return; const m = r.m, big = SPLIT.filter((k) => k > 100 && m[k]).slice(-2);
    if (frames % 6 === 0) this.show([['Время', r.t], ['0–100', m[100]], ...big.map((k) => ['0–' + short(k), m[k]]), ['402 м', m.d402], ['1 км', m.d1000], ['До максималки', m.max], ['Максимум', short(r.top * 3.6 / REAL) + ' км/ч']].filter((q) => q[1]));
  },
  show(r) { $('run').hidden = false; $('run').replaceChildren(...r.map(([a, b]) => { const p = el('p', '', a); p.append(el('b', '', typeof b === 'number' ? sec(b) : b)); return p; })); }
};
$('bCam').onclick = () => { save.cam = save.cam ? 0 : 1; persist(); }; $('bAuto').onclick = () => { save.auto = !save.auto; phys.auto = save.auto; $('bAuto').textContent = save.auto ? 'АКП' : 'МКП'; $('gears').hidden = save.auto; toast(save.auto ? 'Коробка-автомат' : 'Ручная коробка: переключай кнопками + и −'); persist(); };
$('bSnd').onclick = () => { save.snd = !save.snd; $('bSnd').classList.toggle('off', !save.snd); persist(); sound(); }; $('bFlip').onclick = () => { const a = Math.atan2(phys.Z.x, phys.Z.z), h = phys.heat, f = phys.hot; phys.reset(phys.p.x, phys.p.z, a); phys.heat = h; phys.hot = f; T.reset(); };
$('gears').onclick = (e) => { const g = +e.target.dataset.g; if (g) shiftG(g); }; const shiftG = (g) => { const n = clamp(phys.gear + g, 1, 6); if (n !== phys.gear) { phys.gear = n; phys.shift = .12; } };
$('tabs').onclick = (e) => { if (e.target.dataset.t) { sel = null; tab(e.target.dataset.t); refreshStand(); } };
// педали и нитро: каждый палец сам по себе, одним пальцем можно накрыть две кнопки или перекатиться с газа, не отпуская его
const PB = [...document.querySelectorAll('.pd'), $('bNitro')], fingers = new Map(), keyOf = (b) => b.dataset.k || 'nitro';
const press = () => { const on = new Set(); for (const f of fingers.values()) for (const k of f) on.add(k); for (const b of PB) { const k = keyOf(b), v = on.has(k); if (k !== 'nitro') held[k] = v ? 1 : 0; b.classList.toggle('dn', v); } };
function feel(e, was) { // какие кнопки под пальцем: точное попадание плюс соседние в пределах подушечки
  const x = e.clientX, y = e.clientY, hit = new Set(); let main = null;
  for (const b of PB) { const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)), k = keyOf(b); if (!d) main = k; if (d < (k === 'nitro' ? 13 : 0) || !d) hit.add(k); }
  if (!hit.size) return was; if (was && was.has('gas') && main !== 'brake') hit.add('gas'); if (main === 'brake') hit.delete('gas');
  if (hit.has('nitro') && !(was && was.has('nitro'))) nitro(); return hit;
}
for (const b of PB) b.addEventListener('pointerdown', (e) => { e.preventDefault(); sound(); fingers.set(e.pointerId, feel(e, null) || new Set([keyOf(b)])); press(); });
addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f) { fingers.set(e.pointerId, feel(e, f)); press(); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (fingers.delete(e.pointerId)) press(); });
// остальные кнопки: айфон не присылает им «клик», пока на экране другие пальцы, поэтому нажимаем сами
{ const down = new Map(), H = $('hud'), btn = (e) => { const b = e.target.closest && e.target.closest('button'); return b && !PB.includes(b) ? b : null; }; let mine = false;
  H.addEventListener('pointerdown', (e) => { const b = btn(e); if (b && e.pointerType !== 'mouse') down.set(e.pointerId, [b, e.clientX, e.clientY]); });
  addEventListener('pointerup', (e) => { const d = down.get(e.pointerId); down.delete(e.pointerId); if (!d || Math.hypot(e.clientX - d[1], e.clientY - d[2]) > 40) return; block = performance.now(); mine = true; d[0].click(); mine = false; });
  addEventListener('pointercancel', (e) => down.delete(e.pointerId)); let block = -1e4;
  addEventListener('click', (e) => { if (!mine && e.isTrusted && performance.now() - block < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
  H.addEventListener('touchend', (e) => { if (e.cancelable && e.target.closest('button')) e.preventDefault(); }, { passive: false }); }
let sid = null, so = [0, 0], orb = null;
$('gl').onpointerdown = (e) => { const [x, y] = local(e); if (mode === 'drive' && x < W * .5) { // новый палец всегда забирает джойстик себе, даже если прошлый «потерялся»
    sid = e.pointerId; $('gl').setPointerCapture(sid); const s = $('stick'), r = s.offsetWidth / 2; so = [clamp(x, r + 4, W * .5), clamp(y, r + 4, HH - r - 4)]; s.style.left = so[0] - r + 'px'; s.style.top = so[1] - r + 'px'; s.style.bottom = 'auto'; mv(x, y); sound(); } else if (mode === 'garage') { orb = x; $('gl').setPointerCapture(e.pointerId); } };
const mv = (x, y) => { const r = $('stick').offsetWidth / 2; stick = [clamp((x - so[0]) / r / .8, -1, 1), clamp((y - so[1]) / r / .8, -1, 1)]; $('stick').firstChild.style.transform = `translate(${stick[0] * r * .7}px,${stick[1] * r * .7}px)`; };
$('gl').onpointermove = (e) => { const [x, y] = local(e); if (e.pointerId === sid) mv(x, y); else if (orb !== null) { orbit -= (x - orb) * .009; orb = x; } };
const dropStick = () => { sid = null; stick = [0, 0]; const s = $('stick'); s.style.left = s.style.top = s.style.bottom = ''; s.firstChild.style.transform = ''; };
$('gl').onpointerup = $('gl').onpointercancel = $('gl').onlostpointercapture = (e) => { orb = null; if (e.pointerId === sid) dropStick(); };
// телефон не всегда сообщает, что палец убран: когда на экране нет касаний или игру свернули, отпускаем всё
const dropAll = () => { dropStick(); orb = null; fingers.clear(); press(); };
for (const t of ['touchend', 'touchcancel']) addEventListener(t, (e) => { if (!e.touches.length) dropAll(); }, { capture: true, passive: true });
for (const t of ['blur', 'pagehide', 'orientationchange']) addEventListener(t, dropAll); document.addEventListener('visibilitychange', dropAll);
addEventListener('keydown', (e) => { if (e.repeat) return; keys[e.code] = 1; if (mode !== 'drive') return; if (e.code === 'KeyC') $('bCam').click(); if (e.code === 'KeyR') $('bFlip').click(); if (e.code === 'KeyG') flipWing(); if (e.code === 'KeyN' || e.code === 'ShiftLeft') nitro(); if (e.code === 'KeyE') shiftG(1); if (e.code === 'KeyQ') shiftG(-1); }); addEventListener('keyup', (e) => { keys[e.code] = 0; }); addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- прокрутка панелей ----------
// Экран бывает повёрнут стилями, и родная прокрутка телефона путает направления, поэтому листаем сами
function scroller(p) {
  let id = null, y0 = 0, s0 = 0, drag = false, v = 0, lt = 0, ly = 0, raf = 0, block = 0, pos = 0;
  p.addEventListener('pointerdown', (e) => { cancelAnimationFrame(raf); if (e.target.closest('#bay,textarea,input')) return; if (Math.abs(v) > .15) block = performance.now(); id = e.pointerId; y0 = ly = local(e)[1]; s0 = p.scrollTop; drag = false; v = 0; lt = performance.now(); });
  addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const y = local(e)[1], n = performance.now(); if (!drag) { if (Math.abs(y - y0) < 7) return; drag = true; y0 = ly = y; s0 = p.scrollTop; } v = v * .5 + .5 * (ly - y) / Math.max(4, n - lt); lt = n; ly = y; p.scrollTop = s0 - (y - y0); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; if (!drag) return; const n = performance.now(); block = n; if (n - lt > 90) v = 0; pos = p.scrollTop; let q = n; const go = (t) => { const d = Math.min(40, Math.max(0, t - q)); q = t; pos += v * d; v *= Math.exp(-d * .0035); p.scrollTop = pos; if (Math.abs(v) > .03 && pos > 0 && pos < p.scrollHeight - p.clientHeight) raf = requestAnimationFrame(go); else v = 0; }; raf = requestAnimationFrame(go); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  p.addEventListener('click', (e) => { if (performance.now() - block < 300) { e.stopPropagation(); e.preventDefault(); } }, true);
}
scroller($('panel')); scroller(document.querySelector('#draw aside')); scroller($('modal').firstElementChild);

// ---------- деньги и трюки ----------
const say = (t, m) => { const p = el('p', '', t + ' '); if (m) p.append(el('b', '', '+' + fmt(m))); const b = $('tricks'); b.append(p); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => p.remove(), 1900); };
const pay = (t, m) => { m = Math.round(m * income(save.lv) / 5) * 5; if (m <= 0) return; save.money += m; trip += m; dirty = true; T.save = 1; say(t, m); hudM(); blip(880); };
const hudM = () => { $('money').textContent = cash(); $('trip').textContent = trip ? 'за выезд +' + fmt(trip) : ''; };
const T = {
  reset() { Object.assign(this, { t: 0, d: 0, pitch: 0, roll: 0, yaw: 0, x: 0, z: 0, y: 0, drift: 0, dt: 0, ramp: null, junk: 0, jt: 0, still: 0, save: 0 }); },
  bank() { if (this.drift > 20) pay('Занос', this.drift); this.drift = 0; if (this.junk) pay('Погром', this.junk); this.junk = 0; },
  tick(dt) {
    const c = phys, w = c.w, flying = c.grounded === 0;
    if (c.grounded < 2) {
      if (!this.t) { this.x = c.p.x; this.z = c.p.z; this.air = 0; this.pitch = this.roll = this.yaw = 0; this.ramp = c.rampT < .3 ? c.lastRamp : null; } this.t += dt; if (flying && !c.scrape) this.air += dt;
      this.pitch += w.dot(c.X) * dt; this.roll += w.dot(c.Z) * dt; this.yaw += flying ? w.dot(c.Y) * dt : 0;
      const F = 5.6; if (Math.abs(this.pitch) > F) { pay(this.air > .5 ? (this.pitch > 0 ? 'Сальто вперёд' : 'Сальто назад') : 'Кувырок', this.air > .5 ? 500 : 250); this.pitch -= Math.sign(this.pitch) * 6.283; } if (Math.abs(this.roll) > F) { pay(this.air > .5 ? 'Бочка' : 'Переворот', this.air > .5 ? 400 : 200); this.roll -= Math.sign(this.roll) * 6.283; } if (Math.abs(this.yaw) > F) { pay('Вертушка', 300); this.yaw -= Math.sign(this.yaw) * 6.283; }
      this.g = 0;
    } else if (this.t) { this.g += dt; if (this.g > .12) { const d = Math.hypot(c.p.x - this.x, c.p.z - this.z) / REAL; if (this.air > .55 && d > 6) pay((this.ramp ? 'Трамплин ' : 'Полёт ') + Math.round(d) + ' м', this.air * 70 + d * 3 + (this.ramp ? 120 : 0)); this.t = 0; } }
    const b = Math.abs(c.beta); if (c.grounded > 2 && b > .3 && b < 1.7 && c.speed > 7) { this.drift += c.speed / REAL * Math.min(1, b) * dt * 5; this.dt = 0; } else if (this.drift && !c.drift && (this.dt += dt) > .7) { if (this.drift > 20) pay('Занос', this.drift); this.drift = 0; }
    $('drift').textContent = this.drift > 20 ? 'Боком ' + Math.round(this.drift * income(save.lv)) : '';
    if (this.junk && (this.jt += dt) > .9) { pay('Погром', this.junk); this.junk = 0; }
    this.still = c.speed < 1.5 && (c.Y.y < .55 || c.grounded < 2) ? this.still + dt : 0; $('bFlip').hidden = this.still < 1.1;
  }
}; T.reset(); setInterval(() => { if (T.save) { T.save = 0; persist(); } }, 4000);

// ---------- предметы ----------
const KIND = [{ g: 'crate', r: .62, h: .5, m: .16 }, { g: 'cone', r: .4, h: .4, m: .04 }, { g: 'barrel', r: .55, h: .5, m: .2 }, { g: 'pin', r: .5, h: .9, m: .1 }], CAP = 60; let groups = new Map(), flyTrees = [];
function initProps() {
  const m = World.merge, C = THREE.CylinderGeometry, bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const G4 = [m([[bx(.9, .9, .9, 0, 0, 0), '#d98a3a'], ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [[bx(.14, 1, .14, a * .44, 0, b * .44), '#a85f22'], [bx(1, .14, .14, 0, a * .44, b * .44), '#a85f22'], [bx(.14, .14, 1, a * .44, b * .44, 0), '#a85f22']]))]),
    m([[new C(.05, .27, .75, 14).translate(0, .02, 0), '#ff6a1f'], [new C(.13, .19, .18, 14).translate(0, .06, 0), '#ffffff'], [bx(.68, .06, .68, 0, -.37, 0), '#e04a10']]),
    m([[new C(.36, .36, 1, 16), '#2e6bff'], [new C(.38, .38, .07, 16).translate(0, .2, 0), '#ffd23a'], [new C(.38, .38, .07, 16).translate(0, -.2, 0), '#ffd23a'], [new C(.38, .38, .05, 16).translate(0, .48, 0), '#1c47b5']]),
    m([[new THREE.LatheGeometry([[0, -.9], [.24, -.9], [.38, -.35], [.34, .05], [.16, .4], [.2, .68], [.12, .87], [0, .9]].map((p) => new THREE.Vector2(...p)), 16), '#ffffff'], [new C(.2, .22, .12, 16).translate(0, .32, 0), '#ff3b30']])];
  KIND.forEach((k, i) => { k.im = new THREE.InstancedMesh(G4[i], World.matV(), CAP); k.im.castShadow = true; k.im.frustumCulled = false; k.free = Array.from({ length: CAP }, (_, j) => j); for (let j = 0; j < CAP; j++) k.im.setMatrixAt(j, new THREE.Matrix4().makeScale(0, 0, 0)); out.add(k.im); });
}
const LAY = [[[-1.1, 0, 0], [0, 0, 0], [1.1, 0, 0], [-.55, 1, 0], [.55, 1, 0], [0, 2, 0], [2.2, 0, 0], [1.65, 1, 0], [1.1, 2, 0]], [[-3, 0, 0], [-1.5, 0, 1.5], [0, 0, 3], [1.5, 0, 4.5], [3, 0, 6]], [[-.9, 0, 0], [0, 0, 0], [.9, 0, 0], [-.45, 1, 0], [.45, 1, 0], [0, 2, 0]], [[0, 0, 0], [-.7, 0, 1.2], [.7, 0, 1.2], [-1.4, 0, 2.4], [0, 0, 2.4], [1.4, 0, 2.4], [-2.1, 0, 3.6], [-.7, 0, 3.6], [.7, 0, 3.6], [2.1, 0, 3.6]]];
const m4 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const setP = (o) => { KIND[o.k].im.setMatrixAt(o.i, m4.compose(o.p, o.q, ONE)); KIND[o.k].im.instanceMatrix.needsUpdate = true; };
function props(dt) {
  const near = World.groupsAt(phys.p.x, phys.p.z), keep = new Set(near.map((g) => g.key));
  for (const [k, g] of groups) if (!keep.has(k) && Math.hypot(g.x - phys.p.x, g.z - phys.p.z) > 230) { for (const o of g.list) { KIND[o.k].free.push(o.i); KIND[o.k].im.setMatrixAt(o.i, m4.makeScale(0, 0, 0)); KIND[o.k].im.instanceMatrix.needsUpdate = true; } groups.delete(k); }
  for (const g of near) { if (groups.has(g.key)) continue; const k = KIND[g.kind], L = LAY[g.kind]; if (k.free.length < L.length) continue; const s = Math.sin(g.a), c = Math.cos(g.a); groups.set(g.key, { x: g.x, z: g.z, list: L.map(([x, y, z]) => { const X = g.x + x * c + z * s, Z = g.z - x * s + z * c, o = { k: g.kind, i: k.free.pop(), p: new THREE.Vector3(X, World.terrain(X, Z).y + k.h + y * k.h * 2.01, Z), q: new THREE.Quaternion().setFromAxisAngle(v1.set(0, 1, 0), g.a), v: new THREE.Vector3(), w: new THREE.Vector3(), on: false, rest: 0 }; setP(o); return o; }) }); }
  for (const g of groups.values()) {
    if (Math.hypot(g.x - phys.p.x, g.z - phys.p.z) > 90 && !g.list.some((o) => o.on)) continue;
    for (const o of g.list) {
      const K = KIND[o.k];
      if (Math.abs(o.p.x - phys.p.x) < 4 && Math.abs(o.p.z - phys.p.z) < 4) { const h = phys.hitRound(o.p.x, o.p.y, o.p.z, K.r); if (h) {
        const vr = v1.crossVectors(phys.w, h.r).add(phys.v).sub(o.v), vn = -vr.dot(h.n); if (vn > 0) { if (!o.hit) { o.hit = 1; T.junk += 15; T.jt = 0; } for (const q of g.list) { q.on = true; q.rest = 0; } const j = vn * 1.15 / (1 + 1 / K.m); o.v.addScaledVector(h.n, -j / K.m); o.v.y += vn * .22; o.w.set((Math.random() - .5) * vn, (Math.random() - .5) * vn, (Math.random() - .5) * vn).multiplyScalar(.9); phys.v.addScaledVector(h.n, j); if (vn > 3) { thump(vn * .04); } } o.p.addScaledVector(h.n, -h.pen); } }
      if (!o.on) continue; o.v.y -= G * dt; o.p.addScaledVector(o.v, dt); const w = o.w.length(); if (w > .01) { q1.setFromAxisAngle(v1.copy(o.w).multiplyScalar(1 / w), w * dt); o.q.premultiply(q1); }
      // углы коробки против земли
      const gr = World.ground(o.p.x, o.p.z, o.p.y), up = v2.set(0, 1, 0).applyQuaternion(o.q); const hx = Math.min(K.h, .45) * (o.k === 1 ? .7 : 1), ext = Math.abs(up.y) * K.h + Math.sqrt(Math.max(0, 1 - up.y * up.y)) * hx, pen = gr.y + ext - o.p.y;
      if (pen > 0) { o.p.y += pen; if (o.v.y < 0) o.v.y *= -.35; if (Math.abs(o.v.y) < .8) o.v.y = 0; const f = Math.exp(-dt * 3.2); o.v.x *= f; o.v.z *= f; o.v.x += gr.nx * G * dt * .5; o.v.z += gr.nz * G * dt * .5; o.w.multiplyScalar(Math.exp(-dt * 4)); const tip = up.y > .8 || Math.abs(up.y) < .35 ? 0 : 1; if (tip) { v1.crossVectors(up, new THREE.Vector3(0, up.y > .6 ? 1 : 0, 0)); if (up.y <= .6) v1.set(up.z, 0, -up.x).multiplyScalar(up.y > 0 ? 1 : -1); o.w.addScaledVector(v1, dt * 14); } }
      for (const q of g.list) if (q !== o) { v1.copy(o.p).sub(q.p); const d = v1.length(), R = K.h * 1.9 * (o.k === 3 ? .42 : 1); if (d < R && d > .001) { v1.multiplyScalar(1 / d); const pen2 = (R - d) / 2; o.p.addScaledVector(v1, pen2); q.p.addScaledVector(v1, -pen2); const rv = v2.copy(o.v).sub(q.v).dot(v1); if (rv < 0) { o.v.addScaledVector(v1, -rv * .6); q.v.addScaledVector(v1, rv * .6); if (rv < -1) o.w.set(Math.random() - .5, 0, Math.random() - .5).multiplyScalar(-rv); } } }
      if (o.v.lengthSq() + o.w.lengthSq() * .2 < .05) { if ((o.rest += dt) > .6) { o.on = false; } } else o.rest = 0; setP(o);
    }
  }
  // деревья ломаются, камни стоят
  for (const s of World.solids(phys.p.x, phys.p.z)) {
    const tree = !!s.s, r = tree ? .32 * s.s : s.r * .92, h = phys.hitRound(s.x, tree ? clamp(phys.p.y, s.y, s.y + 2.5 * s.s) : s.y + s.r * .25, s.z, r); if (!h) continue;
    const vn = -v1.crossVectors(phys.w, h.r).add(phys.v).dot(h.n);
    if (tree && vn > 5) { const g = World.fell(s), m = new THREE.Mesh(g, World.matV()); m.castShadow = true; m.position.set(s.x, s.y, s.z); m.scale.setScalar(s.s); out.add(m); const a = new THREE.Vector3(-h.n.x, 0, -h.n.z).normalize(); flyTrees.push({ m, v: a.clone().multiplyScalar(vn * .45).setY(3), ax: new THREE.Vector3(a.z, 0, -a.x), w: 1.5 + vn * .09, a: 0, t: 0, y: s.a }); phys.v.multiplyScalar(.86); phys.impulse(v1.copy(h.n).multiplyScalar(.4), h.r); T.junk += 30; T.jt = 0; thump(.7); for (let i = 0; i < 12; i++) puff([s.x, s.y + 2 + Math.random() * 2, s.z], [(Math.random() - .5) * 7, Math.random() * 4, (Math.random() - .5) * 7], [.25, .72, .3], .25, .7, .2); }
    else { h.n.y *= tree ? 0 : .5; h.n.normalize(); phys.hit = Math.max(phys.hit, phys.contact(h.r.clone(), h.n.clone(), h.pen, .25, .3, .5)); }
  }
  flyTrees = flyTrees.filter((f) => { f.t += dt; f.v.y -= G * dt; f.m.position.addScaledVector(f.v, dt); const y = World.terrain(f.m.position.x, f.m.position.z).y + .25; if (f.m.position.y < y) { f.m.position.y = y; f.v.multiplyScalar(.9); f.v.y = Math.abs(f.v.y) * .2; } f.a = Math.min(1.5, f.a + f.w * dt); f.m.quaternion.setFromAxisAngle(f.ax, f.a); if (f.t > 6) { f.m.scale.multiplyScalar(.9); } if (f.t > 7) { out.remove(f.m); return false; } return true; });
}

// ---------- частицы и следы ----------
const PN = 420, pg = new THREE.BufferGeometry(), pa = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN) }, ps = Array.from({ length: PN }, () => ({ t: 1, l: 1, v: [0, 0, 0], p: [0, 0, 0] })); let pi = 0;
pg.setAttribute('position', new THREE.BufferAttribute(pa.p, 3)); pg.setAttribute('col', new THREE.BufferAttribute(pa.c, 4)); pg.setAttribute('size', new THREE.BufferAttribute(pa.s, 1));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 500 } }, vertexShader: 'attribute vec4 col;attribute float size;uniform float k;varying vec4 c;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(260.,size*k/max(.3,-m.z));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec4 c;void main(){vec2 u=gl_PointCoord-.5;float d=length(u);if(d>.5)discard;gl_FragColor=vec4(c.rgb*(1.-.22*smoothstep(-.1,.5,u.y)),c.a*(1.-smoothstep(.4,.5,d)));}' });
const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 3; out.add(pts);
function puff(p, v, c, s, l, grow = 1) { const o = ps[pi = (pi + 1) % PN]; o.p = Array.isArray(p) ? [...p] : [p.x, p.y, p.z]; o.v = v; o.c = c; o.s = s; o.l = l; o.t = 0; o.g = grow; o.f = 0; return o; }
function particles(dt) { ps.forEach((o, i) => { if (o.t >= o.l) { pa.s[i] = 0; pa.c[i * 4 + 3] = 0; return; } o.t += dt; const k = o.t / o.l; for (let j = 0; j < 3; j++) { o.p[j] += o.v[j] * dt; pa.p[i * 3 + j] = o.p[j]; pa.c[i * 4 + j] = o.f ? [1, .85 - k * .75, .25 * (1 - k * 2)][j] : o.c[j]; } o.v[0] *= 1 - dt * 1.5; o.v[2] *= 1 - dt * 1.5; pa.c[i * 4 + 3] = (o.f ? .95 : .7) * (1 - k * k); pa.s[i] = o.s * (1 + o.g * k) * (o.f ? 1 - k * .7 : 1); }); for (const a of ['position', 'col', 'size']) pg.attributes[a].needsUpdate = true; }
const eng3 = () => v1.set(0, .25, 1.3).applyQuaternion(phys.q).add(phys.p).toArray();
const marks = (() => { const N = 700, p = new Float32Array(N * 18), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0d0f1c, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 1; out.add(m); let n = 0; const last = {};
  return { clear() { p.fill(0); g.attributes.position.needsUpdate = true; for (const k in last) delete last[k]; }, add(k, w, on) { if (!on) { delete last[k]; return; } const x = w.x.x, y = w.x.y + .035, z = w.x.z, l = last[k]; const sx = phys.X.x * .1, sy = phys.X.y * .1, sz = phys.X.z * .1, a = [x - sx, y - sy, z - sz], b = [x + sx, y + sy, z + sz]; if (l) { const d = Math.hypot(x - l.x, z - l.z); if (d < .35) return; if (d < 5) { p.set([...l.a, ...l.b, ...b, ...l.a, ...b, ...a], n * 18); n = (n + 1) % N; g.attributes.position.needsUpdate = true; } } last[k] = { x, z, a, b }; } }; })();

// ---------- звук ----------
let A = null;
function sound(mute) { try { if (!A && !mute) { const c = new (window.AudioContext || window.webkitAudioContext)(), g = c.createGain(), f = c.createBiquadFilter(), o1 = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain(); f.type = 'lowpass'; o1.type = 'sawtooth'; o2.type = 'square'; g2.gain.value = .5; g.gain.value = 0; o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(c.destination); o1.start(); o2.start(); const len = c.sampleRate, buf = c.createBuffer(1, len, len), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = buf; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 950; nf.Q.value = 3; ng.gain.value = 0; n.connect(nf).connect(ng).connect(c.destination); n.start(); A = { c, g, f, o1, o2, ng, nf, buf }; } if (A) { if (mute || !save.snd) A.c.suspend(); else A.c.resume(); } } catch (e) { } }
const ready = () => A && save.snd && A.c.state === 'running';
function blip(f) { if (!ready()) return; const o = A.c.createOscillator(), g = A.c.createGain(), t = A.c.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + .09); g.gain.setValueAtTime(.11, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(A.c.destination); o.start(); o.stop(t + .22); }
function noise(l, f, v) { if (!ready()) return; const s = A.c.createBufferSource(), g = A.c.createGain(), b = A.c.createBiquadFilter(), t = A.c.currentTime; s.buffer = A.buf; b.type = 'lowpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(b).connect(g).connect(A.c.destination); s.start(); s.stop(t + l); }
let lastTh = 0; const thump = (k) => { const n = performance.now(); if (n - lastTh < 70) return; lastTh = n; noise(.28, 420, Math.min(.6, k)); };
function audio() { if (!ready()) return; const t = A.c.currentTime, r = phys.rpm, d = mode === 'drive' && $('modal').hidden; A.o1.frequency.setTargetAtTime(38 + r * 165, t, .025); A.o2.frequency.setTargetAtTime(19 + r * 82, t, .025); A.f.frequency.setTargetAtTime(260 + r * 1700 * (phys.in.gas ? 1 : .45), t, .04); A.g.gain.setTargetAtTime(d ? (phys.in.gas ? .085 : .045) * (phys.cut > .02 ? .25 : 1) : 0, t, .015); let s = 0; for (const w of phys.wh) s = Math.max(s, w.slip); A.ng.gain.setTargetAtTime(d ? Math.min(.13, s * .028) : 0, t, .05); }

// ---------- приборы ----------
let sMax = 200; const NS = (s) => s, pol = (c, r, a) => [c + r * Math.cos(a), c + r * Math.sin(a)], A0 = 2.45, A1 = 4.7 + 2.27;
function dial(id, S, max, step, lab, red) { const c = S / 2, R = c - 6; let h = `<circle cx="${c}" cy="${c}" r="${c - 2}" fill="#1a2350e0" stroke="#fff" stroke-width="3"/>`; const ang = (v) => A0 + (A1 - A0) * v / max; if (red) { const a = pol(c, R - 3, ang(red)), b = pol(c, R - 3, A1); h += `<path d="M${a}A${R - 3} ${R - 3} 0 0 1 ${b}" stroke="#ff4636" stroke-width="7" fill="none"/>`; } for (let v = 0; v <= max + .01; v += step / 2) { const big = Math.round(v / step * 2) % 2 === 0, a = ang(v), p = pol(c, R, a), q = pol(c, R - (big ? 9 : 5), a); h += `<path d="M${p}L${q}" stroke="#fff" stroke-width="${big ? 2.4 : 1.2}"/>`; if (big) { const t = pol(c, R - 17, a); h += `<text x="${t[0]}" y="${t[1] + 3}">${(+v.toFixed(1)).toString().replace('.', ',')}</text>`; } } h += `<g class="nd"><path d="M${c - 8} ${c - 2.4}L${c + R - 13} ${c}L${c - 8} ${c + 2.4}Z" fill="#ff4636"/></g><circle cx="${c}" cy="${c}" r="6" fill="#fff"/><text class="big" x="${c}" y="${c + (S > 130 ? 34 : 30)}" style="font-size:${S > 130 ? 25 : 22}px;font-weight:900">0</text><text x="${c}" y="${c + (S > 130 ? 47 : 42)}">${lab}</text>`; $(id).innerHTML = h; return { n: $(id).querySelector('.nd'), t: $(id).querySelector('.big'), set(v, s) { this.n.setAttribute('transform', `rotate(${ang(Math.min(v, max)) * 57.2958} ${c} ${c})`); if (this.o !== s) this.t.textContent = this.o = s; } }; }
let gS, gT, gU = 1, gFree = false; const onStrip = () => World.stripDist(phys.p.x, phys.p.z) < 1;
function buildGauges() { gFree = onStrip(); const T = stats.vmax * 3.6 * 1.25, all = gFree ? T : Math.min(VCAP * 3.6, T); gU = all >= 2e12 ? 1e12 : all >= 2e9 ? 1e9 : all >= 2e6 ? 1e6 : all >= 2e4 ? 1e3 : 1; const top = all / gU, st = [.2, .5, 1, 2, 5, 10, 20, 40, 50, 100, 200, 500, 1000, 2000].find((s) => top / s <= 9) || 5000; sMax = Math.ceil(top / st) * st; gS = dial('speedo', 140, sMax, st, gU === 1e12 ? 'трлн км/ч' : gU === 1e9 ? 'млрд км/ч' : gU === 1e6 ? 'млн км/ч' : gU === 1e3 ? 'тыс. км/ч' : 'км/ч'); gT = dial('tach', 120, 8, 1, 'об/мин ×1000', 7); }

// ---------- камера и кадр ----------
let camYaw = 0, nWait = 0, wingOut = true, wingK = 1, shake = 0, fov = 62, acc = 0, last = 0, slow = 0, frames = 0, smokeT = 0, bodyRoll = 0; const PH = 1 / 120;
function stepDrive(dt) {
  const I = phys.in, K = keys; let stop = !$('modal').hidden; I.steer = stop ? 0 : -clamp(stick[0] + (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), -1, 1); I.pitch = -clamp(stick[1], -1, 1); if (Math.abs(I.pitch) < .25) I.pitch = 0; if (K.KeyI) I.pitch = 1; if (K.KeyK) I.pitch = -1;
  if (Math.abs(I.steer) < .06) I.steer = 0; if (race.on && race.t < 0) stop = true; I.gas = !stop && (held.gas || K.ArrowUp || K.KeyW) ? 1 : 0; I.brake = !stop && (held.brake || K.ArrowDown || K.KeyS) ? 1 : 0; I.hand = !stop && (held.hand || K.Space) ? 1 : 0;
  World.setNear(phys.p.x, phys.p.z); phys.hit = 0; if ($('modal').hidden) { acc = Math.min(acc + dt, .06); while (acc >= PH) { phys.step(PH); acc -= PH; } props(dt); { T.tick(dt); R.tick(dt); race.tick(dt); } }
  if (phys.hit > 3) { thump(phys.hit * .05); shake = Math.min(.5, phys.hit * .03); for (let i = 0; i < Math.min(10, phys.hit); i++) puff([phys.p.x, phys.p.y - .3, phys.p.z], [(Math.random() - .5) * 7, Math.random() * 4, (Math.random() - .5) * 7], [1, .8, .3], .1, .4, 0); }
  // дым и следы
  smokeT += dt; const em = smokeT > .035; if (em) smokeT = 0;
  phys.wh.forEach((w, i) => { const road = World.roadDist(w.x.x, w.x.z) < 9 || Math.hypot(w.x.x, w.x.z) < World.PARK, sl = w.on && (w.slip > .8 || (i > 1 && I.gas && phys.speed < 5 && stats.acc > 4)); marks.add(i, w, sl && w.slip > .8 && i > 1 || (w.on && I.brake && !phys.reverse && phys.speed > 12)); if (em && i > 1 && w.on && (sl || (!road && phys.speed > 8))) puff([w.x.x, w.x.y + .15, w.x.z], [phys.v.x * .2 + Math.random() - .5, .7 + Math.random(), phys.v.z * .2 + Math.random() - .5], road ? [.95, .96, 1] : [.86, .72, .47], .5, .85, 2.6); });
  // перегрев: пар и немного огня, мотор остывает сам
  if (em && phys.heat > .6 || phys.hot && em) puff(eng3(), [phys.v.x * .7, 1.6, phys.v.z * .7], [.85, .87, .92], .22 + phys.heat * .2, .8, 1.6);
  if (phys.hot && em && phys.heat > .55) { const p = eng3(); p[0] += Math.random() - .5; puff(p, [phys.v.x * .75, 2 + Math.random() * 2, phys.v.z * .75], [1, .5, .1], .45, .5, .5).f = 1; }
  $('hot').hidden = !phys.hot; if (phys.hot) $('hotN').textContent = Math.ceil(phys.heat * 8 / Math.sqrt(phys.stats.cool)) + ' с';
  // спойлер выезжает и прячется прямо на ходу
  wingK = clamp(wingK + (wingOut ? dt : -dt) * 3.5, 0, 1); poseWing(car, save.wing, wingK); phys.wing = save.wing === 'small' && wingK < .5 ? 'none' : save.wing; $('bWing').classList.toggle('act', wingOut);
  // нитро
  if ($('modal').hidden) nWait = Math.max(0, nWait - dt); const on = phys.nitro > 0; if (!on && nWait > NITRO_WAIT) nWait = NITRO_WAIT; car.flame.visible = on;
  if (on) { car.flame.userData.tick(last * .001); if (em) for (const x of [-.5, .5]) { const p = v1.set(x, -.3, -3.4).applyQuaternion(phys.q).add(phys.p).toArray(); puff(p, [phys.v.x * .6 + Math.random() - .5, .6 + Math.random(), phys.v.z * .6 + Math.random() - .5], [1, .5, .1], .6, .4, .8).f = 1; } }
  if (frames % 4 === 0) { const b = $('bNitro'); b.classList.toggle('rdy', !nWait); b.classList.toggle('act', on); $('nTxt').textContent = on ? 'Нитро ' + Math.ceil(phys.nitro) : nWait ? Math.ceil(nWait) + ' с' : 'Нитро'; $('nBar').style.width = (on ? phys.nitro / NITRO_T : 1 - nWait / NITRO_WAIT) * 100 + '%'; }
  const fast = phys.speed > 95; World.update(phys.p.x, phys.p.z, fast ? 2 : frames % 2, fast);
}
function poseCar(dt) {
  const c = phys; car.root.position.copy(c.p); car.root.quaternion.copy(c.q); bodyRoll += (clamp(c.lat * .0035, -.07, .07) - bodyRoll) * Math.min(1, dt * 8); car.pivot.rotation.set(-c.squat, 0, bodyRoll); car.pivot.position.y = -.6 - Math.max(0, c.squat) * .35;
  const lift = Math.max(0, c.squat * 2.58 - .055);
  car.wheels.forEach((w, i) => { const q = c.wh[i]; w.h.position.y = -(q.t - .34) + (w.front ? lift : 0); w.st.rotation.y = w.front ? c.steer : 0; w.sp.rotation.x = q.spin; }); car.sw.rotation.z = -c.steer * 3.2; engT += dt * (6 + c.rpm * 45); if (save.hoodOff) for (const e of car.engines) e.userData.tick(engT);
  const br = c.in.brake && !c.reverse ? 1.6 : .25; for (const l of car.lr) l.material.emissiveIntensity = br;
}
function camera(dt) {
  const c = phys, first = save.cam; for (const s of car.screens) s.visible = !first; shake *= Math.exp(-dt * 7); const wantF = first ? 74 : 62 + clamp(c.speed * .28, 0, 22) + (c.nitro > 0 ? 18 : 0); fov += (wantF - fov) * Math.min(1, dt * 4); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  if (first) { car.root.updateMatrixWorld(true); cam.position.set(.33, .475, -.2); car.body.localToWorld(cam.position); v2.set(.31, .31, 3); car.body.localToWorld(v2); cam.up.copy(c.Y); cam.lookAt(v2); if (shake > .01) cam.rotateZ((Math.random() - .5) * shake * .12); cp.copy(cam.position); return; }
  cam.up.set(0, 1, 0); const h = Math.hypot(c.v.x, c.v.z), back = c.v.dot(c.Z) < -1 && c.Y.y > .5; let a = c.Y.y > .3 || h < 3 ? Math.atan2(c.Z.x, c.Z.z) : Math.atan2(c.v.x, c.v.z); if (h > 4 && !back) { const b = Math.atan2(c.v.x, c.v.z); a += Math.atan2(Math.sin(b - a), Math.cos(b - a)) * .55; } if (Math.abs(c.Z.y) < .9 || h > 3) camYaw += Math.atan2(Math.sin(a - camYaw), Math.cos(a - camYaw)) * Math.min(1, dt * (c.grounded ? 5 + (c.wing !== 'none' ? Math.abs(c.w.y) * 5 : 0) : 1.6));
  const D = 5.4 + clamp(c.speed * .022, 0, 1.6), tx = c.p.x - Math.sin(camYaw) * D, tz = c.p.z - Math.cos(camYaw) * D; let ty = c.p.y + 2.05; cp.y += (ty - cp.y) * Math.min(1, dt * 9); cp.y = Math.max(World.ground(tx, tz).y + .9, cp.y); cp.x = tx; cp.z = tz;
  cam.position.copy(cp); if (shake > .01) cam.position.add(v1.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(shake)); cam.lookAt(c.p.x + Math.sin(camYaw) * 2.2, c.p.y + .75, c.p.z + Math.cos(camYaw) * 2.2);
}
function hud() {
  if (onStrip() !== gFree && stats.vmax > VCAP * .7) buildGauges(); const kmh = phys.real * 3.6 / REAL, q = kmh / gU; gS.set(q, gU === 1 ? Math.round(q) : q.toFixed(q < 10 ? 2 : q < 100 ? 1 : 0).replace('.', ',')); const g = phys.reverse ? 'R' : phys.gear; gT.set(phys.rpm * 7.6, g); const t = $('temp').firstElementChild; t.style.height = phys.heat * 97 + '%'; t.style.background = phys.heat > .75 ? '#ff4636' : phys.heat > .45 ? '#ffc821' : '#39b5f2'; $('fireglow').style.opacity = phys.hot ? .45 + Math.sin(last * .008) * .2 : 0;
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (frames % 6 === 0) fitScreen(); const dt = clamp(raw || .016, .001, .05); frames++;
  if (raw < .2) { slow += (raw - slow) * .02; if (frames > 150 && slow > .026 && quality > .8) { quality = Math.max(.75, quality * .82); slow = .016; frames = 0; resize(); if (quality < 1) { gl.shadowMap.enabled = false; sun.castShadow = false; for (const s of [out, gar]) s.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } } }
  if (mode === 'drive') {
    cam.setViewOffset(W, HH, 0, HH * (save.cam ? .1 : .15), W, HH);
    stepDrive(dt); poseCar(dt); camera(dt); particles(dt); hud(); sky.position.set(cam.position.x, cam.position.y * .6, cam.position.z); const s = 2; sun.target.position.set(Math.round(phys.p.x / s) * s, phys.p.y, Math.round(phys.p.z / s) * s); sun.position.copy(sun.target.position).add(v1.set(55, 62, 45)); World.cull(cam.position, cam.getWorldDirection(v2)); pm.uniforms.k.value = HH * quality / (2 * Math.tan(cam.fov * .00873)); gl.render(out, cam);
  } else if (mode === 'garage') {
    if (!$('draw').hidden) return; engT += dt * 5; explode += (explodeT - explode) * Math.min(1, dt * 5); const e = stand.userData.e; if (e) { e.userData.explode(explode); e.userData.tick(engT); show.position.y = .85 + explode * (e.userData.A.crank ? .32 : .02); } show.rotation.y = curTab === 'build' ? orbit + now * .00025 : 0; for (const x of car.engines) x.userData.tick(engT);
    const op = curTab === 'bay'; car.hood.visible = !(op && save.hoodOff) && !(save.hoodOff && curTab !== 'bay'); car.bay.visible = op || save.hoodOff; car.hood.rotation.x += ((op ? -1.05 : 0) - car.hood.rotation.x) * Math.min(1, dt * 6); car.root.rotation.y = curTab === 'build' ? 0 : op ? orbit : orbit + Math.sin(now * .0003) * .25; car.sw.rotation.z = 0;
    const k = Math.min(1, dt * 5); cp.lerp(gp, k); ct.lerp(gt, k); if (cam.fov !== 42) { cam.fov = fov = 42; cam.updateProjectionMatrix(); } cam.position.copy(cp); cam.lookAt(ct); gl.render(gar, cam);
  }
  audio();
}

// ---------- запуск ----------
async function boot() {
  const step = async (t, p) => { $('loadt').textContent = t; $('loadb').style.width = p + '%'; await new Promise((r) => setTimeout(r, 30)); };
  const l = readLocal(); if (l) save = { ...fresh(), ...l }; resize(); for (const t of ['resize', 'orientationchange', 'pageshow']) addEventListener(t, fitScreen); if (window.visualViewport) visualViewport.addEventListener('resize', fitScreen); await step('Строю горы и дороги…', 30); World.init(out); initProps(); for (let i = 0; i < 8; i++) { World.update(0, 0, 6); await step('Строю горы и дороги…', 30 + i * 6); }
  await step('Открываю гараж…', 85); car = buildCar(); car.flame = buildFlame(); car.body.add(car.flame); const c = connect(); await Promise.race([c, new Promise((r) => setTimeout(r, l ? 2500 : 5000))]); $('bSnd').classList.toggle('off', !save.snd); explodeT = full(save.engines[0]) ? 0 : 1; enterGarage(); document.fonts?.ready.then(() => curTab === 'bay' && drawBay()); $('load').remove(); requestAnimationFrame(frame);
  if (!Object.keys(save.engines[0].parts).length) modal('Привет, механик!', 'Машина есть, мотора нет. Нарисуй 12 деталей пальцем, и они станут объёмными.\nЛюбую деталь можно взять готовой, если рисовать лень.', [['Собрать самому', null, 'main'], ['Готовый мотор, сразу кататься', () => { for (const id of ALL) put(id, trace(SAMPLE[id], id)); explodeT = 0; finish(save.engines[0]); }]]);
}
window.GAME = { held, race, nitro, copies, load, place, get car() { return car; }, gl, trace, fits, findPlace, get save() { return save; }, set save(s) { save = s; }, phys, refresh, tab, World, get quality() { return quality; }, drive };
if (!window.THREE) $('loadt').textContent = 'Не загрузилась 3D-библиотека. Проверь интернет и открой страницу снова.';
else boot().catch((e) => { const p = $('loadt'); if (p) p.textContent = 'Игра не запустилась: ' + e.message; console.error(e); });
}
