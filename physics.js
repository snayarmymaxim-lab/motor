// Физика машины: твёрдое тело, подвеска на лучах, дрифт, перевороты, коробка передач, перегрев.
const G = 11.5;
const V3 = () => new THREE.Vector3();
const HULL = [[.86, -.36, 2], [-.86, -.36, 2], [.86, -.36, -2], [-.86, -.36, -2], [.86, .2, 2.05], [-.86, .2, 2.05], [.86, .32, -2.02], [-.86, .32, -2.02],
  [.62, .76, .15], [-.62, .76, .15], [.62, .76, -.8], [-.62, .76, -.8], [.88, .1, 0], [-.88, .1, 0]];
const WHEELS = [[.8, 0, 1.3], [-.8, 0, 1.3], [.8, 0, -1.28], [-.8, 0, -1.28]];
const GEARS = [0, .2, .34, .5, .68, .85, 1], GEARF = [0, 1.35, 1.2, 1.06, .95, .86, .78];

// тяга мотора на передаче: общая формула для игрока и соперников
const pull = (acc, vmax, gear, v) => { const r = Math.max(0, v) / vmax; return acc * GEARF[gear] * Math.max(0, Math.min(1, (1 - r) * 14)) * (1 - .35 * r); };
const NITRO = 5, NITRO_T = 5, NITRO_WAIT = 60, OVER = (d) => Math.max(Math.min(14, d * .48), d * .1); // во сколько раз, сколько секунд, перезарядка, торможение после нитро

const REAL = 250 / 300; // на приборах 300, а по миру машина едет как на 250. Метры и разгон уменьшены так же, поэтому все цифры прежние
const VCAP = 700; // быстрее 2520 км/ч карта не успевает строиться. На трассе предела нет: там настоящая скорость считается отдельно, а картинка бежит с этой
const RIDE = 1000; // в обычной езде уровни выше этого не работают, в полную силу они раскрываются только на трассе
// s: характеристики для обычной езды, full: настоящие, для трассы
const realStats = (s, full = s) => ({ ...s, vmax: Math.min(s.vmax, VCAP * 1.3) * REAL, acc: Math.min(s.acc, 1700) * REAL, brake: Math.min(s.brake, 300), raw: { vmax: full.vmax * REAL, acc: full.acc * REAL, brake: full.brake, cool: full.cool } }); // на огромных уровнях физика получает безопасный потолок
class Bot { // соперник: та же формула разгона, едет по своей полосе
  constructor(stats, skill, lane, nitroAt) { this.acc = stats.acc * skill; this.vmax = stats.vmax * skill; this.x = this.lane = lane; this.z = -3; this.v = 0; this.vx = 0; this.gear = 1; this.shift = 0; this.na = nitroAt; this.nitro = false; this.a = 0; }
  step(dt, t) {
    this.nitro = t >= this.na && t < this.na + NITRO_T; const k = this.nitro ? NITRO : 1, vm = this.vmax * k, base = this.v / vm; this.shift = Math.max(0, this.shift - dt);
    if (!this.shift) { if (this.gear < 6 && base > GEARS[this.gear] * .9) { this.gear++; this.shift = .22; } else if (this.gear > 1 && base < GEARS[this.gear - 1] * .72) { this.gear--; this.shift = .15; } }
    this.a = this.v > vm ? -OVER(this.v - vm) : pull(this.acc * k, vm, this.gear, this.v) * (this.shift ? .35 : 1);
    const v0 = this.v; this.v = Math.max(0, v0 + this.a * dt); this.z += (v0 + this.v) / 2 * dt; this.vx += ((this.lane - this.x) * 3 - this.vx * 3) * dt; this.x += this.vx * dt;
  }
}

class Car {
  constructor() {
    this.p = V3(); this.v = V3(); this.w = V3(); this.q = new THREE.Quaternion();
    this.im = 1; this.ii = new THREE.Vector3(1 / 1.7, 1 / 1.9, 1 / .55); // обратный момент инерции на единицу массы
    this.wing = 'none'; // none, small (максимум заноса), big (прижимает к земле)
    this.stats = { vmax: 32, acc: 5.5, brake: 11, cool: 1 };
    this.in = { steer: 0, pitch: 0, gas: 0, brake: 0, hand: 0 };
    this.wh = WHEELS.map(() => ({ t: .62, comp: 0, on: false, spin: 0, slip: 0, x: V3(), n: V3() }));
    this.X = V3(); this.Y = V3(); this.Z = V3(); this.t = [V3(), V3(), V3(), V3(), V3(), V3()];
    this.clock = 0; this.reset(0, 0, 0);
  }
  reset(x, z, a) {
    World.setNear(x, z); const y = World.ground(x, z).y;
    this.p.set(x, y + .75, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    this.steer = 0; this.gear = 1; this.rpm = .12; this.heat = 0; this.hot = false; this.nitro = 0; this.free = false; this.turn = 0; this.cut = 0; this.shift = 0; this.rmu = 1.5; this.drift = false; this.driftT = 0; this.gasT = 9; this.beta = 0; this.along = 0; this.lat = 0;
    this.squat = 0; this.squatV = 0; this.air = 0; this.grounded = 4; this.hit = 0; this.speed = 0; this.reverse = false; this.limiter = false; this.lastRamp = null; this.rampT = 9;
    this.ex = 0; this.real = 0; this.ahead = 0; this.run = null; // ex: настоящая скорость на трассе сверх возможностей карты, ahead: на сколько метров ушли вперёд картинки
    this.axes();
  }
  // замер: путь и время считаются внутри шага, с точностью до долей миллисекунды
  newRun(marks, go = false) { this.run = { t: 0, d: 0, top: 0, m: {}, at: {}, marks, go }; }
  split(h, v0, v1, vz) { // vz: доля скорости вдоль трассы
    this.clock += h; const r = this.run; if (!r || !r.go) return; const d0 = r.d, d1 = d0 + (v0 + v1) / 2 * vz * h, put = (k, f) => { r.m[k] = r.t + h * f; r.at[k] = this.clock - h + h * f; };
    for (const k in r.marks.v) { const s = r.marks.v[k]; if (!(k in r.m) && v1 >= s) put(k, v1 > v0 ? Math.max(0, (s - v0) / (v1 - v0)) : 0); }
    for (const k in r.marks.d) { const s = r.marks.d[k]; if (!(k in r.m) && d1 >= s) { const L = s - d0, a = (v1 - v0) / h * vz, u = v0 * vz; put(k, Math.min(1, Math.max(0, 2 * L / (u + Math.sqrt(Math.max(0, u * u + 2 * a * L)) + 1e-12) / h))); } }
    r.t += h; r.d = d1; r.top = Math.max(r.top, v1);
  }
  axes() { this.X.set(1, 0, 0).applyQuaternion(this.q); this.Y.set(0, 1, 0).applyQuaternion(this.q); this.Z.set(0, 0, 1).applyQuaternion(this.q); }
  invI(o) { // мировой вектор -> I^-1 * вектор
    const a = o.dot(this.X) * this.ii.x, b = o.dot(this.Y) * this.ii.y, c = o.dot(this.Z) * this.ii.z;
    return o.set(0, 0, 0).addScaledVector(this.X, a).addScaledVector(this.Y, b).addScaledVector(this.Z, c);
  }
  impulse(j, r) { this.v.add(j); const t = this.t[5].crossVectors(r, j); this.w.add(this.invI(t)); }
  contact(r, n, pen, e, mu, corr = .35) { // удар корпуса о поверхность
    const t = this.t, vp = t[0].crossVectors(this.w, r).add(this.v), vn = vp.dot(n);
    this.p.addScaledVector(n, pen * corr);
    if (vn >= 0) return 0;
    const k = 1 + this.invI(t[1].crossVectors(r, n)).cross(r).dot(n), j = -(1 + (vn < -2 ? e : 0)) * vn / k;
    const tg = t[2].copy(vp).addScaledVector(n, -vn), s = tg.length();
    this.impulse(t[3].copy(n).multiplyScalar(j), r);
    if (s > .01) { tg.multiplyScalar(1 / s); const kt = 1 + this.invI(t[1].crossVectors(r, tg)).cross(r).dot(tg); this.impulse(t[3].copy(tg).multiplyScalar(-Math.min(mu * j, s / kt)), r); }
    return -vn;
  }
  step(dt) {
    const { in: I, stats: S, X, Y, Z } = this; this.axes();
    this.nitro = this.hot ? 0 : Math.max(0, this.nitro - dt); const boost = this.nitro > 0 ? NITRO : 1, vmax = S.vmax * boost, acc = S.acc * boost * (1 + (1 / REAL - 1) * Math.max(0, Math.min(1, Z.y * 5))); // в гору тянет как раньше
    const vz = this.v.dot(Z), vx = this.v.dot(X), sp = this.v.length(); this.speed = sp;
    this.beta = sp > 3 ? Math.atan2(vx, Math.abs(vz) + .01) : 0;
    const fwd = vz > -1, ground2 = this.wh[2].on || this.wh[3].on;

    // руль: при заносе колёса сами доворачиваются в сторону скольжения
    const big = this.wing === 'big', slide = this.wing === 'small', grip = big || slide, maxA = .6 / (1 + sp / 24);
    let tgt = I.steer * maxA; if (sp > 5 && fwd) tgt += Math.max(-.6, Math.min(.6, this.beta * .72));
    this.steer += (Math.max(-.75, Math.min(.75, tgt)) - this.steer) * Math.min(1, dt * 11);

    // газ, тормоз, задний ход
    let gas = I.gas, brake = I.brake; this.reverse = false;
    if (brake && vz < 1.2 && !gas) { this.reverse = true; brake = 0; }
    if (gas && vz < -1.5) { brake = 1; }
    if (this.hot) { gas = 0; this.reverse = false; } else if (boost > 1 && !brake && !this.reverse) gas = 1;

    // трасса без ограничителя: настоящая скорость ex растёт по полным характеристикам, кузов на экране едет не быстрее предела карты
    const W = S.raw || S, strip = World.stripDist(this.p.x, this.p.z) < 1 && Z.z > .7, capV = VCAP * REAL, hold = grip || strip && sp > 140;
    if (!strip || !fwd || this.air > .6) this.ex = 0; else if (!this.ex && gas && (W.acc > S.acc * 1.001 || W.vmax > S.vmax * 1.001 || vz > capV * .97)) this.ex = Math.max(.001, vz);
    const free = this.ex > 0, vg = free ? this.ex : vz, vm = free ? W.vmax * boost : vmax, v00 = Math.min(sp, capV); if (this.run && I.gas) this.run.go = true;

    // коробка и обороты
    this.shift = Math.max(0, this.shift - dt); this.cut = Math.max(0, this.cut - dt);
    const top = GEARS[this.gear] * vm * .975, slipRev = (ground2 && gas && (Math.abs(this.beta) > .25 || I.hand)) ? .16 : 0;
    let want = Math.max(.12, Math.abs(vg) / top + slipRev * (this.gear < 6 ? 1 : .5));
    if (!ground2) want = gas ? 1.05 : .15; else if (sp < 3 && gas) want = Math.max(want, .45);
    this.rpm += (Math.min(1.04, want) - this.rpm) * Math.min(1, dt * (ground2 ? 14 : 5));
    if (this.auto !== false && !this.shift && ground2) {
      const base = Math.abs(vg) / vm;
      if (this.gear < 6 && base > GEARS[this.gear] * .9 && vz > 0) { this.gear++; this.shift = .22; }
      else if (this.gear > 1 && base < GEARS[this.gear - 1] * .72) { this.gear--; this.shift = .15; }
    }
    if (this.rpm > .985 && gas) { this.cut = .055; this.rpm = .93; }
    this.limiter = gas > 0 && boost === 1 && vg < vm * 1.03 && (this.rpm > .915 && Math.abs(vg) > top * .955 || (!ground2 && this.rpm > .9));

    // нагрев от езды в отсечке; перегретый мотор глохнет, пока сам не остынет
    if (!this.hot) {
      this.heat += this.limiter ? dt / (12 * (strip && W.cool || S.cool)) : -dt * .09 * Math.sqrt(S.cool); this.heat = Math.max(0, this.heat);
      if (this.heat >= 1) { this.heat = 1; this.hot = true; }
    } else { this.heat -= dt / 8 * Math.sqrt(S.cool); if (this.heat <= .02) { this.heat = 0; this.hot = false; } }

    // тяга
    let a = 0;
    if (gas && vz > -1.5) {
      a = pull(acc, vmax, this.gear, vz) * gas;
      if (this.auto === false && Math.abs(vz) > top) a = -1.5; else if (this.auto === false && this.rpm < .3 && this.gear > 1) a *= .55;
      if (this.shift) a *= .35;
    } else if (this.reverse) a = vz > -9 ? -acc * .8 : 0;

    if (free) {
      const n = 16, h = dt / n; let e = this.ex; const e0 = e;
      for (let i = 0; i < n; i++) {
        let q; if (brake) q = -W.brake; else if (gas) { q = e > vm ? -OVER(e - vm) : pull(W.acc * boost, vm, this.gear, e) * (this.shift ? .35 : 1); if (this.auto === false && e > top) q = -Math.max(1.5, (e - top) * 2); } else q = -(this.hot ? 4.4 : 1.28 + e * .048);
        const u = Math.max(0, e + q * h); this.split(h, e, u, 1); e = u;
      }
      this.ex = e; this.ahead += ((e0 + e) / 2 - this.v.z) * dt; this.real = e;
      a = Math.max(0, Math.min(S.acc * boost, (Math.min(e, capV) - vz) / dt * .4)); if (e > capV) brake = 0;
      if (!gas && e <= vz + .5) this.ex = 0;
    }
    const push = Math.max(0, a - Math.min(S.acc * 1.4, 15)); a -= push; // лишняя тяга нитро толкает кузов, как ракета, и не опрокидывает машину
    // сцепление задних колёс
    // занос: включается срывом кормы и держится, пока есть газ и руль, в том числе при перекладке через ноль
    this.gasT = gas || I.hand ? 0 : this.gasT + dt; const ab = Math.abs(this.beta);
    if (big) this.drift = false; else if (!this.drift && slide && sp > 5.5 && fwd && ground2 && !this.gasT && !brake && Math.abs(I.steer) > .3) { this.drift = true; this.driftT = 0; } else if (!this.drift) { if (sp > 7 && fwd && ground2 && ab > .24 && ab < 1.6 && Math.abs(I.steer) > .15 && !this.gasT && this.beta * I.steer < 0) { this.drift = true; this.driftT = 0; } }
    else { this.driftT = Math.abs(I.steer) > .12 || ab > .3 ? 0 : this.driftT + dt; if (sp < 5 || !fwd || brake || this.gasT > (slide ? 1.8 : .8) || this.driftT > (slide ? .8 : .45) || ab > 1.7 || this.air > .5) this.drift = false; }
    const drifting = this.drift || ab > .2 && sp > 6;
    let rm = 1.7; if (big) rm = I.hand ? 1.6 : 3; else if (I.hand) rm = .5; else if (gas && sp > 8 && fwd && (drifting || Math.abs(I.steer) > .75)) rm = drifting ? .82 : 1.02;
    this.rmu += (rm - this.rmu) * Math.min(1, dt * (rm < this.rmu ? 9 : 3));

    const F = this.t[0], T = this.t[1].set(0, 0, 0), r = this.t[2], vp = this.t[3], f = this.t[4]; F.set(0, -G, 0);
    let on = 0; const ks = G / 4 / .14, cs = 2 * Math.sqrt(ks) * .62 / 1.4;
    let latSum = 0, ramp = null;
    for (let i = 0; i < 4; i++) {
      const w = this.wh[i], L = WHEELS[i]; r.set(0, 0, 0).addScaledVector(X, L[0]).addScaledVector(Y, L[1]).addScaledVector(Z, L[2]);
      const ax = this.p.x + r.x, ay = this.p.y + r.y, az = this.p.z + r.z; let t = .76; w.on = false;
      if (Y.y > .25) {
        let g = World.ground(ax, az, ay); t = (ay - g.y) / Y.y;
        if (t < 1.6) for (let k = 0; k < 2; k++) { const q = Math.max(0, t); g = World.ground(ax - Y.x * q, az - Y.z * q, ay); t = q + (ay - Y.y * q - g.y) * g.ny / Math.max(.3, Y.x * g.nx + Y.y * g.ny + Y.z * g.nz); }
        w.n.set(g.nx, g.ny, g.nz); if (t < .76 && g.ramp) ramp = g.ramp;
      }
      const comp = .76 - t, rate = (comp - w.comp) / dt; w.comp = Math.max(0, comp); w.t = Math.max(.34, Math.min(.76, t));
      if (comp > 0) {
        w.on = true; on++;
        let Nf = ks * comp + cs * Math.max(-30, Math.min(30, rate)) * .7; if (comp > .36) Nf += (comp - .36) * 260; Nf = Math.max(0, Math.min(60, Nf));
        const Ne = Math.min(Nf, G * .55);
        r.addScaledVector(Y, -t); w.x.copy(this.p).add(r);
        vp.crossVectors(this.w, r).add(this.v);
        F.addScaledVector(w.n, Nf); T.add(f.crossVectors(r, f.copy(w.n).multiplyScalar(Nf)));
        const st = i < 2 ? this.steer : 0, c = Math.cos(st), s = Math.sin(st);
        const fw = this._f || (this._f = V3()), lt = this._l || (this._l = V3());
        fw.set(0, 0, 0).addScaledVector(Z, c).addScaledVector(X, s); fw.addScaledVector(w.n, -fw.dot(w.n)).normalize(); lt.crossVectors(w.n, fw);
        const vl = vp.dot(lt), vf = vp.dot(fw), mu = i < 2 ? (big ? 3 : 1.65) : this.rmu;
        let fl = -vl * 26, lim = mu * Ne; w.slip = Math.max(0, Math.abs(vl) - 2.2); if (Math.abs(fl) > lim) fl = Math.sign(fl) * lim;
        let ff = 0;
        if (i > 1) ff += a / 2;
        if (brake) ff -= Math.sign(vf) * Math.min(Math.abs(vf) * 25, Math.min(S.brake, 14) / 4);
        else if (I.hand && i > 1) { ff -= Math.sign(vf) * Math.min(Math.abs(vf) * 25, 1.6); if (gas) ff += 1.2; w.slip = Math.max(w.slip, Math.abs(vf) > 4 ? 2 : 0); }
        else if (this.hot) ff -= Math.sign(vf) * Math.min(Math.abs(vf) * 25, 1.1);
        else if (!gas && !this.reverse) ff -= Math.sign(vf) * Math.min(Math.abs(vf) * 25, sp < 1.5 ? 2.2 : .32 + sp * .012);
        if (vz > vmax) ff -= OVER(vz - vmax) / 4;
        latSum += fl; f.copy(lt).multiplyScalar(fl).addScaledVector(fw, ff); F.add(f);
        r.addScaledVector(Y, t * (grip ? .95 : .72)); T.add(vp.crossVectors(r, f)); // точка приложения выше земли, чтобы машина не ложилась в каждом повороте
        w.spin += vf / .34 * dt * (I.hand && i > 1 ? .1 : 1) + (i > 1 && gas && w.slip ? dt * 25 : 0);
      } else { w.slip = 0; w.spin += (i > 1 ? (gas ? 70 : 8) : Math.max(0, vz) / .34) * dt; }
    }
    if (drifting && gas && on > 2 && fwd) { const k = (slide ? 14 : 9.5) * Math.min(.75, Math.abs(Math.sin(this.beta))) / sp; F.x += this.v.x * k; F.z += this.v.z * k; } // занос почти не съедает скорость
    if (push && !(on < 2 && this.scrape)) { // у земли тяга идёт вдоль дороги, чтобы нитро не поднимало машину в небо на ровном месте
      const g = World.terrain(this.p.x, this.p.z), d = f.copy(Z); if (this.p.y - g.y < 3) d.y = Math.min(Z.y, -(g.nx * Z.x + g.nz * Z.z) / Math.max(.3, g.ny) + .01);
      F.addScaledVector(d, push * (on > 1 ? 1 : .3));
    }
    if (brake && on > 1 && S.brake > 14) { const k = Math.min(S.brake - 14, sp / dt * .2) / (sp + .01); F.x -= this.v.x * k; F.z -= this.v.z * k; } // остальная сила тормозов держит весь кузов, иначе машина кувыркается через нос
    this.along += ((on > 1 && gas ? a - G * Z.y * .4 : brake && on > 1 && vz > 2 ? -S.brake * .5 : 0) - this.along) * Math.min(1, dt * 8); this.lat += ((on > 1 ? latSum : 0) - this.lat) * Math.min(1, dt * 7);
    this.rampT += dt; if (ramp) { this.lastRamp = ramp; this.rampT = 0; }
    this.turn += (I.steer - this.turn) * Math.min(1, dt * 10); const rails = hold && on > 1 && fwd && sp > 4;
    if (this.drift && on > 2 && !rails) { // стик ведёт дугу: куда наклонён, туда и едем
      const h = Math.hypot(this.v.x, this.v.z) + .01, px = this.v.z / h, pz = -this.v.x / h; this.path = I.steer * Math.min(1.15, 14 / h);
      const add = (this.path * h - (F.x * px + F.z * pz)) * .85; F.x += px * add; F.z += pz * add;
      const over = Math.max(0, h - 24) * .9; F.x -= this.v.x / h * over; F.z -= this.v.z / h * over; // боком машина не разгоняется до бесконечности
    }
    if (rails) { // со спойлером стик задаёт радиус дуги, и на большой скорости он один и тот же: хоть 100 км/ч, хоть 2000
      const h = Math.hypot(this.v.x, this.v.z) + .01, px = this.v.z / h, pz = -this.v.x / h, s = this.turn, u = Math.abs(s);
      let path = s * Math.pow(u, Math.min(1, h / 150)) * Math.min(7.5, Math.max(Math.min(1.9, 27 / h), h / 55));
      // на полосе кольца стик, наклонённый внутрь, держит машину на полосе, а сила наклона выбирает место на ней
      const rr = Math.hypot(this.p.x, this.p.z);
      if (h > 14 && rr > 88 && rr < 160) {
        const om = (this.v.x * this.p.z - this.v.z * this.p.x) / rr, dir = Math.sign(om), vr = (this.v.x * this.p.x + this.v.z * this.p.z) / rr, d = s * dir;
        const k = Math.min(1, Math.max(0, (d - .06) * 10)) * (brake || I.hand ? 0 : Math.max(Math.min(1, Math.max(0, (1 - d) * 8)), Math.min(1, Math.max(0, h / 14 - 2)))) * Math.min(1, Math.max(0, (Math.abs(om) / h - .6) * 6));
        if (k > 0) { const go = Math.max(-.3, Math.min(.3, (107 - (d - .5) * 16 - rr) * .045)); path += (dir * (h / rr + (vr / h - go) * (3 + h * .03)) - path) * k; }
      }
      this.path = Math.max(-7.8, Math.min(7.8, path)); const q = F.x * px + F.z * pz; F.x -= px * q; F.z -= pz * q; this.arc = this.path * dt;
    }
    this.v.addScaledVector(F, dt); if (rails) { const c = Math.cos(this.arc), s = Math.sin(this.arc), x = this.v.x; this.v.x = x * c + this.v.z * s; this.v.z = this.v.z * c - x * s; } this.w.addScaledVector(this.invI(T), dt);
    if (!on) { // управление в воздухе
      this.air += dt;
      // сальто слушается стика с первого мгновения настоящего прыжка, на мелких кочках не срабатывает
      const gr = World.terrain(this.p.x, this.p.z), rise = this.v.y + (gr.nx * this.v.x + gr.nz * this.v.z) / Math.max(.3, gr.ny); if (this.air <= dt * 1.5) this.jump = false;
      if (!this.jump && (!hold || this.free) && (rise > 1.4 || this.p.y - gr.y > 1.25)) { this.jump = true; if (I.pitch) this.w.addScaledVector(X, I.pitch * 3.2 - this.w.dot(X) * .6); }
      if (this.jump) {
        const wx = this.w.dot(X), wz = this.w.dot(Z), lim = 26 * dt, cl = (q) => Math.max(-lim, Math.min(lim, q));
        if (I.pitch) this.w.addScaledVector(X, cl(I.pitch * 6.4 - wx)); if (I.steer && Math.abs(I.steer) > .3 && this.air > .1) this.w.addScaledVector(Z, cl(-I.steer * 6.4 - wz));
        if (!I.steer && !I.pitch) this.w.multiplyScalar(1 - 1.6 * dt);
      }
    } else {
      this.air = 0; const wy = this.w.dot(Y);
      if (this.drift && on > 2) { // угол заноса тоже задаёт стик, перекладка в другую сторону идёт плавно
        const bt = -I.steer * (slide ? (I.hand ? 1.25 : 1.05) : I.hand ? 1.05 : .8), top = 3.6, rate = rails ? this.path + Math.max(-3.2, Math.min(3.2, (this.beta - bt) * 3.4)) : Math.max(-top, Math.min(top, this.path + (this.beta - bt) * 3.4));
        this.w.addScaledVector(Y, (rate - wy) * Math.min(1, dt * (rails ? 20 : 9)));
      } else if (rails) this.w.addScaledVector(Y, (this.path + (this.beta + I.steer * (I.hand ? .3 : 0)) * 6 - wy) * Math.min(1, dt * 20));
      else if (Math.abs(this.beta) > .95 && fwd) this.w.addScaledVector(Y, (Math.sign(this.beta) * 1.2 - wy) * dt * 4);
      if (!this.drift) this.w.addScaledVector(Y, -wy * dt * 1.1); this.w.addScaledVector(X, -this.w.dot(X) * dt * 1.5); this.w.addScaledVector(Z, -this.w.dot(Z) * dt * 1.5);
    }
    // прижим спойлеров: на неровностях машина держится земли, отпускает её только трамплин
    if (ramp) this.free = true; else if (this.free && on > 2 && this.rampT > .25) this.free = false;
    if (hold && !this.free) {
      const g = World.terrain(this.p.x, this.p.z), l = 1 / Math.hypot(g.nx, 1, g.nz), n = this._n || (this._n = V3()), gap = (this.p.y - g.y) * l; n.set(g.nx * l, l, g.nz * l);
      if (gap < 3.5 + this.v.length() * .08 && l > .25) {
        const s0 = this.v.length(), vn = this.v.dot(n), want = gap > .64 ? -Math.min(20, (gap - .62) * 14) : .6;
        if (vn > want && vn - want < 12 + s0 * .8) { this.v.addScaledVector(n, (want - vn) * Math.min(1, dt * 60)); const s1 = this.v.length(); if (s1 > .1 && s0 > 2) this.v.multiplyScalar(Math.min(1.2, s0 / s1)); }
        const c = this.t[1].crossVectors(Y, n), q = this.t[2].copy(this.w).addScaledVector(Y, -this.w.dot(Y)); this.w.addScaledVector(c, dt * 90).addScaledVector(q, -Math.min(1, dt * 12));
      }
    }
    if (sp > VCAP * REAL) this.v.multiplyScalar(VCAP * REAL / sp);
    if (!free) { const v1 = Math.min(this.v.length(), capV); this.real = v1; this.split(dt, v00, v1, v1 > .1 ? Math.max(-1, Math.min(1, this.v.z / v1)) : 1); }
    const wl = this.w.length(); if (wl > 12) this.w.multiplyScalar(12 / wl);
    this.grounded = on;

    // корпус о землю: здесь рождаются перевороты и кувырки
    this.scrape = 0;
    for (const h of HULL) {
      const c = this._c || (this._c = V3()), n = this._n || (this._n = V3());
      c.set(0, 0, 0).addScaledVector(X, h[0]).addScaledVector(Y, h[1]).addScaledVector(Z, h[2]);
      const x = this.p.x + c.x, y = this.p.y + c.y, z = this.p.z + c.z, g = World.ground(x, z, y), pen = (g.y - y) * g.ny;
      if (pen > 0) { n.set(g.nx, g.ny, g.nz); const k = this.contact(c, n, Math.min(pen, .5), .22, .42); this.hit = Math.max(this.hit, k); this.scrape = 1; }
    }
    // бока и задняя стенка трамплина
    for (const R of World.near) {
      for (let k = 0; k < 8; k++) {
        const h = HULL[k], c = this._c; c.set(0, 0, 0).addScaledVector(X, h[0]).addScaledVector(Y, h[1]).addScaledVector(Z, h[2]);
        const x = this.p.x + c.x, z = this.p.z + c.z, dx = x - R.x, dz = z - R.z, u = dx * R.s + dz * R.c + R.L / 2, vv = dx * R.c - dz * R.s;
        if (u <= 0 || u >= R.L || Math.abs(vv) >= R.W / 2) continue;
        if (this.p.y + c.y > World.terrain(x, z).y + R.h * Math.pow(u / R.L, 1.5) - .9) continue;
        const pe = R.L - u, ps = R.W / 2 - Math.abs(vv), n = this._n;
        if (pe < ps) n.set(R.s, 0, R.c); else n.set(R.c * Math.sign(vv), 0, -R.s * Math.sign(vv));
        this.hit = Math.max(this.hit, this.contact(c, n, Math.min(pe, ps, .6), .25, .3));
      }
    }
    this.p.addScaledVector(this.v, dt);
    const o = this.w, hq = this._q || (this._q = new THREE.Quaternion()); hq.set(o.x * dt / 2, o.y * dt / 2, o.z * dt / 2, 0).multiply(this.q);
    this.q.set(this.q.x + hq.x, this.q.y + hq.y, this.q.z + hq.z, this.q.w + hq.w).normalize();
    const gy = World.terrain(this.p.x, this.p.z).y; if (this.p.y < gy + .05) { this.p.y = gy + .3; if (this.v.y < 0) this.v.y = 0; }

    // присед на корму и отрыв передних колёс только при сильном разгоне
    let th = 0; if (on > 1) th = this.along > 4 ? Math.min(.115, (this.along - 4) * .0125) : this.along < -1 ? Math.max(-.035, this.along * .005) : this.along * .002;
    this.squatV += ((th - this.squat) * 70 - this.squatV * 10.5) * dt; this.squat += this.squatV * dt;
  }
  hitRound(x, y, z, r) { // столкновение с круглым препятствием, возвращает силу удара
    const d = this.t[4].set(x, y, z).sub(this.p), l = [d.dot(this.X), d.dot(this.Y), d.dot(this.Z)], e = [.9, .5, 2.08];
    const c = l.map((q, i) => Math.max(-e[i], Math.min(e[i], q))), n = this._n; let q = this._c;
    q.set(0, 0, 0).addScaledVector(this.X, c[0]).addScaledVector(this.Y, c[1]).addScaledVector(this.Z, c[2]);
    n.copy(q).sub(d); const L = n.length(); if (L >= r) return null;
    if (L < .001) n.copy(d).negate().setY(0); n.normalize();
    return { r: q, n, pen: r - L };
  }
}

// Прокачка: прирост на уровень маленький, но без потолка
const PARTS = [
  { id: 'block', name: 'Блок цилиндров', acc: .008, v: .006 }, { id: 'crank', name: 'Коленвал', acc: .006, v: .008 },
  { id: 'rods', name: 'Шатуны', acc: .012 }, { id: 'pistons', name: 'Поршни', acc: .012, v: .004 },
  { id: 'valves', name: 'Клапаны', v: .012 }, { id: 'plugs', name: 'Свечи зажигания', acc: .01 },
  { id: 'turbo', name: 'Турбина', acc: .008, v: .012 }, { id: 'clutch', name: 'Обгонная муфта', acc: .01 },
  { id: 'battery', name: 'Аккумулятор', acc: .008, cool: .006 }, { id: 'diff', name: 'Дифференциал', acc: .008, v: .006 },
  { id: 'brakes', name: 'Тормозные диски', brake: .025 }, { id: 'radiator', name: 'Радиатор', cool: .04 },
  // тюнинг: ставится в собранный мотор по желанию
  { id: 'cam', name: 'Распредвал', acc: .006, v: .008, x: 1 }, { id: 'inj', name: 'Форсунки', acc: .01, x: 1 }, { id: 'intake', name: 'Впускной коллектор', acc: .004, v: .008, x: 1 },
  { id: 'exhaust', name: 'Выпускной коллектор', acc: .004, v: .01, x: 1 }, { id: 'blower', name: 'Нагнетатель', acc: .014, x: 1 }, { id: 'filter', name: 'Воздушный фильтр', acc: .005, v: .005, x: 1 },
  { id: 'cooler', name: 'Интеркулер', acc: .006, cool: .015, x: 1 }, { id: 'flywheel', name: 'Маховик', acc: .01, x: 1 }, { id: 'gen', name: 'Генератор', acc: .007, x: 1 }, { id: 'pump', name: 'Масляный насос', cool: .03, x: 1 }];
const EXTRA = PARTS.filter((p) => p.x).map((p) => p.id);
function calcStats(lv, engines, have = []) { // have: какой тюнинг стоит; сама установка равна трём уровням
  let a = 1, v = 1, b = 1, c = 1;
  for (const p of PARTS) { const l = p.x ? (have.includes(p.id) ? (lv[p.id] || 0) + 3 : 0) : lv[p.id] || 0; a += (p.acc || 0) * l; v += (p.v || 0) * l; b += (p.brake || 0) * l; c += (p.cool || 0) * l; }
  const ex = Math.max(0, engines - 1);
  return { acc: 5.5 * a * (1 + .12 * ex), vmax: 32 * v * (1 + .06 * ex), brake: 11 * b, cool: c };
}
const MAXL = 1e11;
const income = (lv) => 1 + .03 * PARTS.reduce((s, p) => s + (lv[p.id] || 0), 0); // каждый уровень любой детали: +3% к деньгам за трюки
const price = (l) => Math.round(120 * Math.pow(1.13, l) / 10) * 10;
if (typeof module !== 'undefined') module.exports = { Car, PARTS, calcStats, price };
