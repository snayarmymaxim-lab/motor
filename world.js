// Мир: бесконечный рельеф, дороги, горы-трамплины, деревья и сбиваемые предметы.
const World = (() => {
  const ROAD = 640, HALF = 8, CH = 160, N = 40, STEP = CH / N, CELL = 320, PARK = 120;
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (x, y, s = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s + 11, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const noise = (x, y, s = 0) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
    u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
    return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), u), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v) * 2 - 1;
  };
  const roadLine = (k, t) => k * ROAD + 55 * Math.sin(t / 210 + k * 1.3);
  // Прямая скоростная трасса рядом с кольцом: ровная, без препятствий и без конца в сторону +z
  const STRIP = { x: -320, z0: -120, half: 14, start: 0 };
  const stripDist = (x, z) => Math.hypot(Math.max(0, Math.abs(x - STRIP.x) - STRIP.half), Math.max(0, STRIP.z0 - z));
  const roadDist = (x, z) => Math.min(stripDist(x, z) + 8,
    Math.abs(x - roadLine(Math.round(x / ROAD), z)),
    Math.abs(z - roadLine(Math.round(z / ROAD), x)));

  // Гора-трамплин: пологий заезд с одной стороны и обрыв с другой
  const mesas = new Map();
  function mesa(x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i + ',' + j;
    let m = mesas.get(key);
    if (m === undefined) {
      const near = i >= -1 && i <= 0 && j >= -1 && j <= 0;
      m = near || hash(i, j, 5) < .62 ? {
        x: (i + .5) * CELL + (near ? 0 : (hash(i, j, 6) - .5) * 60), z: (j + .5) * CELL + (near ? 0 : (hash(i, j, 7) - .5) * 60),
        a: near ? Math.atan2(i + .5, j + .5) : hash(i, j, 8) * 6.283, h: 13 + hash(i, j, 9) * 12
      } : null;
      mesas.set(key, m);
    }
    return m;
  }
  function H(x, z) {
    const low = 22 * noise(x / 520, z / 520, 1) + 5 * noise(x / 170, z / 170, 2);
    const mask = smooth(14, 150, roadDist(x, z));
    let h = low;
    const m = mesa(x, z);
    let flat = 0, add = 0;
    if (m) {
      const dx = x - m.x, dz = z - m.z, s = Math.sin(m.a), c = Math.cos(m.a), u = dx * s + dz * c, v = dx * c - dz * s;
      flat = 1 - smooth(65, 125, Math.hypot(dx, dz));
      if (u > -38 && u < 43 && Math.abs(v) < 24) {
        const t = Math.min(1, (u + 38) / 76);
        add = m.h * Math.pow(t, 1.3) * (1 - smooth(38, 43, u)) * (1 - smooth(11, 24, Math.abs(v)));
      }
    }
    if (mask > 0 && flat < 1) {
      const r = 1 - Math.abs(noise(x / 330, z / 330, 3));
      const big = Math.pow(r, 2.2) * 100 * (.3 + .7 * smooth(-.5, .5, noise(x / 900, z / 900, 4))) + 7 * noise(x / 60, z / 60, 6);
      h += big * mask * (1 - flat);
    }
    const rr = Math.hypot(x, z);
    if (rr < 190) h = lerp(0, h, smooth(PARK, 190, rr));
    return (h + add) * smooth(8, 75, stripDist(x, z));
  }

  // ---- куски карты ----
  const data = new Map(); // высоты для физики
  function heights(cx, cz) {
    const key = cx + ',' + cz; let d = data.get(key);
    if (!d) {
      const h = new Float32Array((N + 1) * (N + 1));
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) h[j * (N + 1) + i] = H(cx * CH + i * STEP, cz * CH + j * STEP);
      d = { h, ramps: makeRamps(cx, cz) };
      if (data.size > 90) data.delete(data.keys().next().value);
      data.set(key, d);
    }
    return d;
  }
  const g = { y: 0, nx: 0, ny: 1, nz: 0, ramp: null };
  function terrain(x, z) {
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH), h = heights(cx, cz).h;
    const fx = (x - cx * CH) / STEP, fz = (z - cz * CH) / STEP;
    const i = Math.min(N - 1, Math.floor(fx)), j = Math.min(N - 1, Math.floor(fz)), u = fx - i, v = fz - j, k = j * (N + 1) + i;
    const a = h[k], b = h[k + 1], c = h[k + N + 1], d = h[k + N + 2]; let gx, gz;
    if (u + v <= 1) { gx = b - a; gz = c - a; g.y = a + gx * u + gz * v; }
    else { gx = d - c; gz = d - b; g.y = d - gx * (1 - u) - gz * (1 - v); }
    g.nx = -gx / STEP; g.nz = -gz / STEP; g.ny = 1; g.ramp = null;
    return g;
  }
  const rampPark = [
    [0, 45, 0, 10, 6, 2.6], [34, 0, Math.PI / 2, 11, 7, 3.2], [-52, 24, Math.PI, 18, 10, 5.4], [30, -52, -2.3, 9, 5, 2.2],
    [-30, -48, 2.4, 12, 6, 3.4], [60, 48, .8, 14, 8, 4.4]];
  const mk = (x, z, a, L, W, h) => ({ x, z, a, L, W, h, s: Math.sin(a), c: Math.cos(a) });
  function makeRamps(cx, cz) {
    const out = [], x0 = cx * CH, z0 = cz * CH, inside = (x, z) => x >= x0 && x < x0 + CH && z >= z0 && z < z0 + CH;
    for (const r of rampPark) if (inside(r[0], r[1])) out.push(mk(...r));
    for (let axis = 0; axis < 2; axis++) {
      const along0 = axis ? cx : cz, across = axis ? cz : cx;
      const t = along0 * CH + 80; if (Math.abs(t) < 130) continue;
      for (let k = Math.floor(across * CH / ROAD) - 1; k <= Math.ceil(across * CH / ROAD) + 1; k++) {
        const w = roadLine(k, t), side = hash(k, along0, 20 + axis) < .5 ? 1 : -1;
        const x = axis ? t : w + side * 4, z = axis ? w + side * 4 : t;
        if (stripDist(x, z) < 70 || !inside(x, z) || hash(k, along0, 22 + axis) > .6) continue;
        const sl = Math.atan(55 / 210 * Math.cos(t / 210 + k * 1.3)), fl = side > 0 ? Math.PI : 0;
        const big = hash(k, along0, 24 + axis);
        out.push(mk(x, z, (axis ? Math.PI / 2 - sl : sl) + fl, 10 + big * 5, 5.6, 2.2 + big * 2.2));
      }
    }
    return out;
  }
  let near = [];
  function setNear(x, z) {
    near = [];
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      for (const r of heights(cx + i, cz + j).ramps) if (Math.abs(r.x - x) < 45 && Math.abs(r.z - z) < 45) near.push(r);
  }
  function ground(x, z, y) {
    terrain(x, z);
    for (const r of near) {
      const dx = x - r.x, dz = z - r.z, u = dx * r.s + dz * r.c + r.L / 2;
      if (u <= 0 || u >= r.L || Math.abs(dx * r.c - dz * r.s) > r.W / 2) continue;
      const t = u / r.L, rise = r.h * Math.pow(t, 1.5);
      if (y !== undefined && y < g.y + rise - .9) continue;
      const sl = r.h * 1.5 * Math.sqrt(t) / r.L;
      g.y += rise; g.nx -= sl * r.s; g.nz -= sl * r.c; g.ramp = r; break;
    }
    const l = 1 / Math.hypot(g.nx, 1, g.nz); g.nx *= l; g.nz *= l; g.ny = l;
    return g;
  }

  // ---- деревья и камни ----
  function scatter(cx, cz) {
    const trees = [], rocks = [];
    for (let i = 0; i < 46; i++) {
      const x = (cx + hash(cx * 97 + i, cz, 30)) * CH, z = (cz + hash(cx * 97 + i, cz, 31)) * CH;
      if (roadDist(x, z) < 14 || stripDist(x, z) < 16 || Math.hypot(x, z) < PARK + 14) continue;
      const m = mesa(x, z); if (m && Math.hypot(x - m.x, z - m.z) < 78) continue;
      terrain(x, z); const slope = Math.hypot(g.nx, g.nz), y = g.y, k = hash(cx * 97 + i, cz, 32);
      if (i > 40) { rocks.push({ x, y, z, r: .7 + k * 1.5, a: k * 9 }); continue; }
      if (slope > .6 || y > 66 || noise(x / 130, z / 130, 9) < -.12) continue;
      trees.push({ x, y, z, s: .8 + k * .75, a: k * 9, round: hash(i, cx + cz * 7, 33) < .4 });
    }
    return { trees, rocks };
  }

  // ---- отрисовка ----
  let scene, treeA, treeB, rockG, matT, matV, chunks = new Map(), queue = [];
  const merge = (list) => { // [geometry, color]
    const P = [], NN = [], C = [];
    for (const [g0, col] of list) {
      const q = g0.index ? g0.toNonIndexed() : g0, c = new THREE.Color(col), p = q.attributes.position, n = q.attributes.normal;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); NN.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
    o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return o;
  };
  function init(sc) {
    scene = sc;
    matV = new THREE.MeshLambertMaterial({ vertexColors: true });
    matT = new THREE.MeshLambertMaterial({ vertexColors: true });
    matT.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = 'precision highp float;\n' + s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW;
        float line(float k,float t){return k*${ROAD}.+55.*sin(t/210.+k*1.3);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float a=abs(vW.x-line(floor(vW.x/${ROAD}.+.5),vW.z)), b=abs(vW.z-line(floor(vW.z/${ROAD}.+.5),vW.x));
        float d=min(a,b), t=a<b?vW.z:vW.x, rr=length(vW.xz);
        float aa=max(.05,fwidth(vW.x)+fwidth(vW.z))*.6;
        vec3 asph=vec3(.115,.13,.19), sandy=vec3(.82,.62,.32);
        vec3 col=diffuseColor.rgb;
        col*=.95+.09*step(.5,fract(vW.x/16.))*1.+.05*step(.5,fract(vW.z/16.));
        float road=1.-smoothstep(${HALF}.-aa,${HALF}.+aa,d);
        col=mix(col,sandy,1.-smoothstep(9.2-aa,9.2+aa,d));
        vec3 rc=asph;
        float cross=step(${HALF}.,max(a,b));
        rc=mix(rc,vec3(.95),cross*(1.-smoothstep(.16,.16+aa,d))*step(.45,fract(t/9.)));
        rc=mix(rc,vec3(1.,.72,.12),cross*(1.-smoothstep(.14,.14+aa,abs(d-7.4))));
        col=mix(col,rc,road);
        float pk=1.-smoothstep(${PARK}.-aa,${PARK}.+aa,rr);
        vec3 pc=asph*1.12;
        pc=mix(pc,vec3(.95),1.-smoothstep(.25,.25+aa,abs(rr-22.)));
        pc=mix(pc,vec3(1.,.72,.12),1.-smoothstep(.3,.3+aa,abs(rr-${PARK - 3}.)));
        float gridl=min(abs(fract(vW.x/12.)-.5),abs(fract(vW.z/12.)-.5))*12.;
        pc=mix(pc,asph*1.5,1.-smoothstep(.05,.05+aa,gridl));
        pc=mix(pc,asph*.8,(1.-smoothstep(10.,10.+aa,abs(rr-107.)))*.75);
        pc=mix(pc,vec3(.95),1.-smoothstep(.3,.3+aa,abs(rr-97.)));
        float kerb=smoothstep(${PARK}.-aa,${PARK}.+aa,rr)*(1.-smoothstep(${PARK + 2}.-aa,${PARK + 2}.+aa,rr))*(1.-road);
        col=mix(col,pc,pk);
        col=mix(col,mix(vec3(.9,.1,.08),vec3(.95),step(.5,fract(atan(vW.z,vW.x)*38.))),kerb);
        float sx=abs(vW.x-(${STRIP.x}.)), sz=vW.z, sd=max(sx-${STRIP.half}.,(${STRIP.z0}.)-sz);
        vec3 tc=vec3(.075,.085,.13);
        float mt=mod(sz,100.); mt=min(mt,100.-mt);
        tc=mix(tc,vec3(.95),(1.-smoothstep(.15,.15+aa,sx))*step(.5,fract(sz/12.)));
        tc=mix(tc,vec3(.2,.72,1.),(1.-smoothstep(.35,.35+aa,mt))*step(1.,sz));
        tc=mix(tc,vec3(1.,.72,.12),1.-smoothstep(.2,.2+aa,abs(sx-12.9)));
        tc=mix(tc,vec3(step(.5,fract((floor(sx/1.4)+floor(sz/1.4))*.5+.01))),step(abs(sz-1.4),1.4));
        col=mix(col,mix(vec3(.9,.1,.08),vec3(.95),step(.5,fract(sz/8.))),1.-smoothstep(1.4-aa,1.4+aa,sd));
        col=mix(col,tc,1.-smoothstep(-aa,aa,sd));
        diffuseColor.rgb=col;`);
    };
    const tr = new THREE.CylinderGeometry(.16, .26, 1.7, 6).translate(0, .8, 0);
    treeA = merge([[tr, '#7a4a28'], [new THREE.ConeGeometry(1.7, 2.6, 7).translate(0, 2.6, 0), '#1f8f4a'], [new THREE.ConeGeometry(1.35, 2.2, 7).translate(0, 4, 0), '#29a856'], [new THREE.ConeGeometry(.9, 1.9, 7).translate(0, 5.3, 0), '#3cc168']]);
    treeB = merge([[tr, '#8a5a34'], [new THREE.IcosahedronGeometry(1.7, 1).translate(0, 3.1, 0), '#58b92e'], [new THREE.IcosahedronGeometry(1.15, 1).translate(.9, 4.1, .3), '#76cf3d'], [new THREE.IcosahedronGeometry(1, 1).translate(-.9, 3.9, -.4), '#69c436']]);
    rockG = merge([[new THREE.DodecahedronGeometry(1, 0), '#9a93a8']]);
  }
  const C1 = {};
  function buildChunk(cx, cz, fine) {
    const n = fine ? N : 10, st = CH / n, W = n + 3, hs = new Float32Array(W * W), x0 = cx * CH, z0 = cz * CH;
    const src = fine ? heights(cx, cz).h : null;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const a = i - 1, b = j - 1;
      hs[j * W + i] = src && a >= 0 && b >= 0 && a <= n && b <= n ? src[b * (n + 1) + a] : H(x0 + a * st, z0 + b * st);
    }
    const P = [], NR = [], C = [], I = [], M = n + 1;
    const col = (k) => C1[k] || (C1[k] = new THREE.Color(k)), t = new THREE.Color();
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = (j + 1) * W + i + 1, y = hs[k], x = i * st, z = j * st;
      const gx = (hs[k + 1] - hs[k - 1]) / (2 * st), gz = (hs[k + W] - hs[k - W]) / (2 * st), l = 1 / Math.hypot(gx, 1, gz);
      P.push(x, y, z); NR.push(-gx * l, l, -gz * l);
      const q = noise((x0 + x) / 90, (z0 + z) / 90, 12), s = Math.hypot(gx, gz);
      t.copy(col('#63c132')).lerp(col('#9bd63a'), smooth(-.5, .7, q));
      t.lerp(col('#d99a4e'), smooth(.42, .62, s)); t.lerp(col('#a9785a'), smooth(.7, 1.1, s) * .8);
      t.lerp(col('#ffffff'), smooth(66, 84, y + q * 8) * (1 - smooth(.9, 1.4, s) * .6));
      C.push(t.r, t.g, t.b);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * M + i, b = a + 1, c = a + M, d = c + 1; I.push(a, c, b, b, c, d); }
    // юбка по краям скрывает щели между подробными и дальними кусками
    const skirt = (a, b) => { const o = P.length / 3; for (const k of [a, b]) { P.push(P[k * 3], P[k * 3 + 1] - 9, P[k * 3 + 2]); NR.push(NR[k * 3], NR[k * 3 + 1], NR[k * 3 + 2]); C.push(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]); } I.push(a, b, o, b, o + 1, o, a, o, b, b, o, o + 1); };
    for (let i = 0; i < n; i++) { skirt(i, i + 1); skirt(n * M + i, n * M + i + 1); skirt(i * M, i * M + M); skirt(i * M + n, i * M + M + n); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
    const mesh = new THREE.Mesh(geo, matT); mesh.position.set(x0, 0, z0); mesh.receiveShadow = fine;
    const grp = new THREE.Group(); grp.add(mesh);
    const sc = scatter(cx, cz), mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const inst = (g0, list, f) => {
      if (!list.length) return; const im = new THREE.InstancedMesh(g0, matV, list.length);
      list.forEach((o, i) => { im.setMatrixAt(i, f(o)); o.im = im; o.i = i; });
      im.frustumCulled = false; im.castShadow = fine; grp.add(im);
    };
    const tm = (o) => mt.compose(new THREE.Vector3(o.x, o.y - .1, o.z), qt.setFromAxisAngle(up, o.a), new THREE.Vector3(o.s, o.s, o.s));
    inst(treeA, sc.trees.filter((o) => !o.round), tm); inst(treeB, sc.trees.filter((o) => o.round), tm);
    inst(rockG, sc.rocks, (o) => mt.compose(new THREE.Vector3(o.x, o.y + o.r * .25, o.z), qt.setFromAxisAngle(new THREE.Vector3(.3, .9, .1).normalize(), o.a), new THREE.Vector3(o.r, o.r * .8, o.r)));
    for (const r of heights(cx, cz).ramps) grp.add(rampMesh(r));
    if (cx === Math.floor(STRIP.x / CH)) for (let m = Math.max(0, Math.ceil(z0 / REAL / 500)) * 500; m * REAL < z0 + CH; m += 500) grp.add(board(m));
    return { grp, fine, sc, geo };
  }
  function board(z) { // щит с расстоянием сбоку от трассы, проехать мимо ничего не мешает
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = z ? '#1a2350' : '#ff4636'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#fff'; g.font = '900 60px Rubik,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(z ? (z < 1000 ? z + ' м' : z / 1000 + ' км') : 'Старт', 128, 68);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const o = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: t })); m.position.y = 5; m.userData.own = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, .2).translate(0, 5, .15), World.matV2 || (World.matV2 = new THREE.MeshLambertMaterial({ color: '#dfe6f0' }))); o.add(m, back);
    for (const k of [-3, 3]) o.add(new THREE.Mesh(new THREE.BoxGeometry(.3, 3, .3).translate(k, 1.4, .15), World.matV2)); o.position.set(STRIP.x + 23, H(STRIP.x + 23, z * REAL), z * REAL); return o;
  }
  function rampMesh(r) {
    const P = [], C = [], S = 12, A = new THREE.Color('#ffb813'), B = new THREE.Color('#ff5a36'), D = new THREE.Color('#5b3a8c');
    const pt = (t, v, top) => { const u = (t - .5) * r.L, x = r.x + u * r.s + v * r.c, z = r.z + u * r.c - v * r.s; const y = terrain(x, z).y; return [x, top ? y + r.h * Math.pow(t, 1.5) + .02 : y - .3, z]; };
    const quad = (a, b, c, d, k) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) C.push(k.r, k.g, k.b); };
    const w = r.W / 2;
    for (let i = 0; i < S; i++) {
      const a = i / S, b = (i + 1) / S, k = i % 4 < 2 ? A : B;
      quad(pt(a, -w, 1), pt(a, w, 1), pt(b, w, 1), pt(b, -w, 1), k);
      quad(pt(a, w, 1), pt(a, w, 0), pt(b, w, 0), pt(b, w, 1), D); quad(pt(a, -w, 0), pt(a, -w, 1), pt(b, -w, 1), pt(b, -w, 0), D);
    }
    quad(pt(1, -w, 1), pt(1, w, 1), pt(1, w, 0), pt(1, -w, 0), D);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, World.rampMat || (World.rampMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    m.castShadow = m.receiveShadow = true; return m;
  }
  const RAD = 3;
  function update(x, z, budget, fast) { // fast: на огромной скорости сначала дальние куски, подробные потом
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH); queue.length = 0;
    for (const [k, c] of chunks) if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > RAD + 1) { drop(c); chunks.delete(k); }
    for (let j = -RAD; j <= RAD; j++) for (let i = -RAD; i <= RAD; i++) {
      const k = (cx + i) + ',' + (cz + j), fine = Math.max(Math.abs(i), Math.abs(j)) <= (fast ? 0 : 1), c = chunks.get(k);
      if (!c || (fine && !c.fine)) queue.push([i * i + j * j - (fine ? 9 : 0), cx + i, cz + j, fine, k]);
    }
    queue.sort((a, b) => a[0] - b[0]);
    for (const q of queue.slice(0, budget)) {
      const old = chunks.get(q[4]); if (old) drop(old);
      const c = buildChunk(q[1], q[2], q[3]); c.cx = q[1]; c.cz = q[2]; chunks.set(q[4], c); scene.add(c.grp);
    }
    return queue.length;
  }
  function drop(c) { scene.remove(c.grp); c.grp.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } } }); }
  function cull(p, d) { // не рисуем куски карты за спиной
    for (const c of chunks.values()) { const x = (c.cx + .5) * CH - p.x, z = (c.cz + .5) * CH - p.z; c.grp.visible = Math.hypot(x, z) < 190 || x * d.x + z * d.z > Math.hypot(x, z) * .35 - 115; }
  }
  function solids(x, z) { // деревья и камни рядом с машиной
    const c = chunks.get(Math.floor(x / CH) + ',' + Math.floor(z / CH)); if (!c) return [];
    const out = [];
    for (const t of c.sc.trees) if (!t.gone && Math.abs(t.x - x) < 6 && Math.abs(t.z - z) < 6) out.push(t);
    for (const t of c.sc.rocks) if (Math.abs(t.x - x) < 7 && Math.abs(t.z - z) < 7) out.push(t);
    return out;
  }
  function fell(t) { t.gone = true; t.im.setMatrixAt(t.i, new THREE.Matrix4().makeScale(0, 0, 0)); t.im.instanceMatrix.needsUpdate = true; return t.round ? treeB : treeA; }

  // Группы предметов: ящики, конусы, бочки, кегли
  function groupsAt(x, z) {
    const out = [], add = (key, gx, gz, a, kind) => { if (stripDist(gx, gz) > 25 && Math.hypot(gx - x, gz - z) < 210) out.push({ key, x: gx, z: gz, a, kind }); };
    add('p1', 60, -28, .6, 0); add('p2', -70, -20, 0, 1); add('p3', 8, -78, 0, 3); add('p4', -10, 74, 1, 2); add('p5', 79, 10, 2, 0); add('p6', -68, 40, 0, 3);
    for (let ax = 0; ax < 2; ax++) {
      const al = ax ? x : z, ac = ax ? z : x, k = Math.round(ac / ROAD);
      for (let j = Math.floor(al / 160) - 1; j <= Math.floor(al / 160) + 2; j++) {
        const t = j * 160; if (Math.abs(t) < 170 || hash(j, k, 40 + ax) > .7) continue;
        const w = roadLine(k, t) + (hash(j, k, 42 + ax) - .5) * 8;
        add('r' + ax + '_' + k + '_' + j, ax ? t : w, ax ? w : t, ax ? Math.PI / 2 : 0, Math.floor(hash(j, k, 44 + ax) * 4));
      }
    }
    return out;
  }
  return { H, ground, terrain, setNear, init, update, cull, solids, fell, groupsAt, roadDist, stripDist, STRIP, hash, merge, smooth, get near() { return near; }, PARK, matV: () => matV };
})();
if (typeof module !== 'undefined') module.exports = World;
