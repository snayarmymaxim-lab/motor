// Модель машины: кузов, салон, открытый моторный отсек, колёса.
function buildCar() {
  const root = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(); root.add(pivot); pivot.position.set(0, -.6, -1.28); pivot.add(body); body.position.set(0, .6, 1.28);
  const paint = new THREE.MeshPhongMaterial({ color: '#ff3b30', specular: 0xffffff, shininess: 90 }), dark = new THREE.MeshPhongMaterial({ color: 0x1b1f30, specular: 0x333333 }), black = new THREE.MeshLambertMaterial({ color: 0x0e101a }),
    chrome = new THREE.MeshPhongMaterial({ color: 0xdfe6f0, specular: 0xffffff, shininess: 120 }), glass = new THREE.MeshPhongMaterial({ color: 0x2c5c86, specular: 0xffffff, shininess: 140, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false }),
    white = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff }), seat = new THREE.MeshLambertMaterial({ color: 0x3a2f55 });
  const put = (g, m, x = 0, y = 0, z = 0, p = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const box = (w, h, l, m, x, y, z, p) => put(new THREE.BoxGeometry(w, h, l), m, x, y, z, p);
  const side = (fn, w, bv, m, x, p) => { const s = new THREE.Shape(); fn(s); const g = new THREE.ExtrudeGeometry(s, { depth: w - bv * 2, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 3, curveSegments: 14 }); g.translate(0, 0, bv - w / 2).rotateY(-Math.PI / 2); return put(g, m, x, 0, 0, p); };
  const beam = (a, b, r, m, p = body) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = put(new THREE.BoxGeometry(r, r * .8, A.distanceTo(B) + r), m, 0, 0, 0, p); o.position.copy(A).add(B).multiplyScalar(.5); o.lookAt(B.clone().sub(A).add(o.position)); return o; };
  // боковины с колёсными арками
  const flank = (s) => { const a = .24, dx = .44 * Math.cos(a); s.moveTo(-2.02, -.32); s.lineTo(-1.28 - dx, -.38); s.absarc(-1.28, -.28, .44, Math.PI + a, -a, true); s.lineTo(1.3 - dx, -.38); s.absarc(1.3, -.28, .44, Math.PI + a, -a, true); s.lineTo(1.98, -.36); s.quadraticCurveTo(2.13, -.3, 2.12, -.05); s.quadraticCurveTo(2.1, .1, 1.94, .13); s.quadraticCurveTo(1.35, .27, .72, .25); s.lineTo(-1.05, .27); s.quadraticCurveTo(-1.5, .36, -2.0, .33); s.quadraticCurveTo(-2.12, .28, -2.1, .05); s.closePath(); };
  for (const k of [1, -1]) {
    side(flank, .26, .05, paint, k * .77);
    box(.05, .09, 1.55, dark, k * .86, -.38, .01); box(.02, .035, 2.5, white, k * .905, -.02, -.1); // порог и полоса
    box(.03, .03, .16, chrome, k * .905, .16, -.45); box(.16, .1, .1, paint, k * .92, .33, .52); box(.12, .07, .02, chrome, k * .92, .33, .465);
    put(new THREE.CylinderGeometry(.13, .13, .06, 20).rotateX(Math.PI / 2), chrome, k * .66, -.02, 2.08); lampF.push(put(new THREE.CylinderGeometry(.1, .1, .08, 20).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xfff6cf, emissive: 0xffe9a0, emissiveIntensity: .6 }), k * .66, -.02, 2.09));
    const t = box(.36, .11, .05, new THREE.MeshLambertMaterial({ color: 0xb3121a, emissive: 0xff1020, emissiveIntensity: .25 }), k * .6, .17, -2.09); lampR.push(t);
    put(new THREE.CylinderGeometry(.05, .05, .2, 14).rotateX(Math.PI / 2), chrome, k * .5, -.34, -2.1);
  }
  // нос, корма, днище, салон
  side((s) => { s.moveTo(1.84, -.36); s.lineTo(1.98, -.36); s.quadraticCurveTo(2.14, -.3, 2.13, -.06); s.quadraticCurveTo(2.1, .1, 1.95, .12); s.lineTo(1.84, .1); s.closePath(); }, 1.34, .03, paint, 0);
  box(.96, .17, .05, black, 0, -.02, 2.11); for (let i = -4; i <= 4; i++) box(.02, .15, .03, chrome, i * .11, -.02, 2.135); box(1.1, .1, .05, black, 0, -.25, 2.1);
  side((s) => { s.moveTo(-1.02, -.1); s.lineTo(-1.02, .26); s.quadraticCurveTo(-1.5, .355, -2.0, .32); s.quadraticCurveTo(-2.1, .27, -2.09, .05); s.lineTo(-2.0, -.3); s.lineTo(-1.8, -.3); s.lineTo(-1.7, -.1); s.closePath(); }, 1.36, .03, paint, 0);
  box(1.34, .05, 2.5, black, 0, -.33, -.4); box(1.3, .04, 1.12, black, 0, -.32, 1.3); box(1.32, .56, .05, black, 0, -.05, .76); box(.5, .09, .02, white, 0, -.02, -2.115); box(.9, .12, .03, black, 0, -.27, -2.08);
  // спойлер
  const small = new THREE.Group(), large = new THREE.Group(); body.add(small, large);
  side((s) => { s.moveTo(-2.16, .62); s.lineTo(-1.82, .56); s.lineTo(-1.82, .59); s.lineTo(-2.16, .67); s.closePath(); }, 1.62, .008, paint, 0, small); for (const k of [1, -1]) { box(.04, .28, .14, dark, k * .5, .45, -1.95, small); box(.03, .16, .4, dark, k * .82, .6, -1.99, small); }
  side((s) => { s.moveTo(-2.42, 1.16); s.quadraticCurveTo(-2.1, 1.0, -1.78, 1.03); s.lineTo(-1.78, 1.07); s.quadraticCurveTo(-2.1, 1.05, -2.42, 1.22); s.closePath(); }, 2.0, .008, paint, 0, large);
  side((s) => { s.moveTo(-2.56, 1.34); s.lineTo(-2.36, 1.23); s.lineTo(-2.35, 1.26); s.lineTo(-2.54, 1.39); s.closePath(); }, 2.0, .006, dark, 0, large);
  for (const k of [1, -1]) { side((s) => { s.moveTo(-2.6, .96); s.lineTo(-1.72, .92); s.lineTo(-1.72, 1.14); s.lineTo(-2.3, 1.42); s.lineTo(-2.6, 1.42); s.closePath(); }, .035, 0, dark, k * 1.01, large); side((s) => { s.moveTo(-2.02, .28); s.lineTo(-1.72, .28); s.lineTo(-1.94, 1.06); s.lineTo(-2.14, 1.06); s.closePath(); }, .05, 0, dark, k * .52, large); box(.03, .06, .5, white, k * 1.035, 1.04, -2.1, large); }
  // капот
  const hood = new THREE.Group(); hood.position.set(0, .235, .74); body.add(hood);
  const hs = side((s) => { s.moveTo(0, .0); s.quadraticCurveTo(.7, .02, 1.2, -.11); s.lineTo(1.2, -.15); s.quadraticCurveTo(.7, -.02, 0, -.04); s.closePath(); }, 1.32, .008, paint, 0, hood); hs.position.y = .02;
  for (const k of [1, -1]) { const b = side((s) => { s.moveTo(.02, .004); s.quadraticCurveTo(.7, .024, 1.19, -.106); s.lineTo(1.19, -.1); s.quadraticCurveTo(.7, .032, .02, .012); s.closePath(); }, .16, 0, white, k * .17, hood); b.position.y = .022; }
  side((s) => { s.moveTo(.3, .0); s.lineTo(.42, .085); s.quadraticCurveTo(.7, .085, .86, -.03); s.closePath(); }, .4, .015, dark, 0, hood).position.y = .012;
  // крыша, стойки, стёкла
  const top = new THREE.Group(); body.add(top); const R = .6, B = .76, zf = .12, zr = -.72, zb = .74, zc = -1.42, yb = .25, yt = .7;
  const roof = side((s) => { s.moveTo(zf + .03, yt - .015); s.quadraticCurveTo(-.3, yt + .06, zr - .03, yt - .015); s.lineTo(zr, yt - .045); s.quadraticCurveTo(-.3, yt + .01, zf, yt - .045); s.closePath(); }, R * 2 + .08, .01, paint, 0, top); roof.castShadow = true;
  for (const k of [1, -1]) { beam([k * B, yb, zb], [k * R, yt - .02, zf], .055, paint, top); beam([k * B, yb, zc], [k * R, yt - .02, zr], .09, paint, top); beam([k * (B + .02), yb, -.5], [k * R, yt - .02, -.42], .05, dark, top); box(.14, .07, 2.2, paint, k * .74, .235, -.33); }
  const quad = (...p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([p[0], p[1], p[2], p[0], p[2], p[3]].flat(), 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, glass); top.add(m); return m; };
  const screens = [quad([B, yb, zb], [-B, yb, zb], [-R, yt, zf], [R, yt, zf]), quad([B, yb, zc], [R, yt, zr], [-R, yt, zr], [-B, yb, zc]), quad([B, yb, zb], [R, yt, zf], [R, yt, zr], [B, yb, zc]), quad([-B, yb, zb], [-B, yb, zc], [-R, yt, zr], [-R, yt, zf])];
  // салон
  side((s) => { s.moveTo(.76, .24); s.lineTo(.5, .27); s.quadraticCurveTo(.36, .26, .38, .12); s.lineTo(.45, -.1); s.lineTo(.76, -.1); s.closePath(); }, 1.3, .015, dark, 0);
  side((s) => { s.moveTo(.47, .24); s.quadraticCurveTo(.4, .345, .34, .33); s.lineTo(.36, .2); s.lineTo(.5, .2); s.closePath(); }, .44, .01, dark, .33);
  for (const k of [1, -1]) { box(.46, .13, .5, seat, k * .33, -.18, -.22); const b = box(.46, .56, .12, seat, k * .33, .06, -.52); b.rotation.x = -.16; box(.26, .14, .09, seat, k * .33, .39, -.58); }
  box(1.3, .3, .1, seat, 0, .05, -.95);
  const sw = new THREE.Group(); sw.position.set(.33, .215, .24); sw.rotation.x = -.38; const swi = new THREE.Group(); sw.add(swi); body.add(sw);
  put(new THREE.TorusGeometry(.155, .017, 8, 28), black, 0, 0, 0, swi); box(.29, .03, .02, dark, 0, 0, 0, swi); box(.03, .15, .02, dark, 0, -.07, 0, swi); put(new THREE.CylinderGeometry(.04, .04, .03, 14).rotateX(Math.PI / 2), paint, 0, 0, 0, swi);
  // колёса
  const tire = new THREE.MeshLambertMaterial({ color: 0x15161f }), rim = new THREE.MeshPhongMaterial({ color: 0xffd23a, specular: 0xffffff, shininess: 90 }), wheels = [];
  const tg = new THREE.TorusGeometry(.245, .1, 12, 28).rotateY(Math.PI / 2).scale(1.15, 1, 1), rg = new THREE.TorusGeometry(.2, .022, 8, 28).rotateY(Math.PI / 2);
  WHEELS.forEach((w, i) => {
    const h = new THREE.Group(), st = new THREE.Group(), sp = new THREE.Group(); h.add(st); st.add(sp); root.add(h); h.position.set(w[0] + Math.sign(w[0]) * .01, -.28, w[2]); const k = Math.sign(w[0]);
    put(tg, tire, 0, 0, 0, sp); put(rg, rim, k * .085, 0, 0, sp); put(new THREE.CylinderGeometry(.045, .045, .05, 12).rotateZ(Math.PI / 2), chrome, k * .09, 0, 0, sp);
    for (let j = 0; j < 5; j++) { const b = box(.03, .19, .045, rim, k * .08, 0, 0, sp); b.geometry.translate(0, .11, 0); b.rotation.x = j * 1.2566; }
    const br = new THREE.Group(); sp.add(br); br.position.x = k * .03; wheels.push({ h, st, sp, br, x: h.position.x, z: w[2], front: i < 2 });
  });
  const bay = new THREE.Group(); bay.position.set(0, -.295, 1.295); body.add(bay);
  const under = new THREE.Group(); under.position.set(0, -.28, -1.28); body.add(under); const nose = new THREE.Group(); nose.position.set(0, -.08, 1.8); body.add(nose);
  root.traverse((o) => { if (o.isMesh && o.material !== glass) o.receiveShadow = false; });
  const lf = lampF.splice(0), lr = lampR.splice(0);
  return { small, large, root, body, pivot, paint, hood, top, screens, sw: swi, wheels, bay, under, nose, lf, lr, glass };
}
const lampF = [], lampR = [];
// лёгкая модель соперника: весь кузов в одном куске
let botG = null;
function buildBot(color) {
  if (!botG) {
    const c = buildCar(), paint = []; c.large.removeFromParent(); const rest = [], wh = [[], []]; c.root.updateMatrixWorld(true); const skip = new Set();
    c.wheels.forEach((w, i) => { const inv = w.h.matrixWorld.clone().invert(); w.h.traverse((o) => { skip.add(o); if (o.isMesh && i < 2) wh[i].push([o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), o.material.color]); }); });
    c.root.traverse((o) => { if (!o.isMesh || skip.has(o)) return; (o.material === c.paint ? paint : rest).push([o.geometry.clone().applyMatrix4(o.matrixWorld), o.material === c.paint ? '#ffffff' : o.material.color]); });
    botG = { paint: World.merge(paint), rest: World.merge(rest), wh: wh.map((l) => World.merge(l)), at: c.wheels.map((w) => [w.x, w.z]), m: new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
  }
  const root = new THREE.Group(), body = new THREE.Group(), pm = new THREE.MeshPhongMaterial({ color, specular: 0xffffff, shininess: 90 }); root.add(body);
  for (const [g, m] of [[botG.paint, pm], [botG.rest, botG.m]]) { const o = new THREE.Mesh(g, m); o.castShadow = true; body.add(o); }
  const wheels = botG.at.map(([x, z], i) => { const o = new THREE.Mesh(botG.wh[i % 2], botG.m); o.position.set(x, -.28, z); root.add(o); return o; }), flame = buildFlame(); body.add(flame);
  return { root, body, wheels, flame };
}
// k: 1 спойлер поднят, 0 спрятан в багажник
function poseWing(car, type, k) {
  car.large.visible = type === 'big'; car.small.visible = type === 'small' && k > .02; const h = 1 - k; car.small.position.set(0, -.4 * h, -1.95 * .3 * h + .06 * h); car.small.scale.set(1 - .06 * h, 1, 1 - .3 * h);
}
// огонь из выхлопа при нитро
function buildFlame() {
  const g = new THREE.Group(), l = [['#ff5a14', 1, .85], ['#ffd23a', .62, .95], ['#eaf7ff', .32, 1]].map(([c, k, o]) => [new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }), k]);
  for (const x of [-.5, .5]) { const p = new THREE.Group(); p.position.set(x, -.34, -2.2); for (const [m, k] of l) p.add(new THREE.Mesh(new THREE.ConeGeometry(.17 * (.4 + k * .6), 1.7 * k, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.85 * k), m)); g.add(p); }
  g.visible = false; g.userData.tick = (t) => g.children.forEach((p, i) => p.scale.set(1 + Math.sin(t * 61 + i) * .18, 1 + Math.cos(t * 53 + i) * .18, 1 + Math.sin(t * 47 + i * 2) * .3)); return g;
}
// ставит нарисованные детали в машину
function dress(car, save) {
  const wipe = (g) => { while (g.children.length) { const o = g.children[0]; g.remove(o); o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); if (m.dispose) m.dispose(); } }); } };
  wipe(car.bay); wipe(car.under); wipe(car.nose); car.engines = [];
  save.engines.forEach((e) => { if (!e.pos) return; const g = buildEngine(e.parts, save.lv); g.position.set(-e.pos.x / 100, 0, -e.pos.y / 100); g.rotation.y = -e.pos.r; g.traverse((m) => { m.castShadow = false; }); car.bay.add(g); car.engines.push(g); });
  if (save.car.battery && save.bat) { const g = buildBattery(save.car.battery, save.lv.battery || 0); g.position.set(-save.bat.x / 100, 0, -save.bat.y / 100); g.rotation.y = -save.bat.r; car.bay.add(g); }
  const one = (id, size, p) => { const m = new THREE.Mesh(geo(save.car[id], id), mat(id, save.lv[id] || 0)); m.scale.setScalar(size); p.add(m); return m; };
  if (save.car.diff) one('diff', 1.15, car.under); if (save.car.radiator) one('radiator', .95, car.nose).scale.y = Math.min(.95, .36 / (bbox(save.car.radiator).h / Math.max(bbox(save.car.radiator).w, bbox(save.car.radiator).h)));
  for (const w of car.wheels) { wipe(w.br); if (save.car.brakes) one('brakes', .36, w.br).rotation.y = Math.PI / 2; }
  car.paint.color.set(save.color); car.paint.emissive.set(0);
}
