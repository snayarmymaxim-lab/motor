// Проверка расчёта на примерах, посчитанных вручную: node sauna/test.js
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/index.html', 'utf8').match(/<script id="calc">([\s\S]*?)<\/script>/)[1];
const { calculate, defaults, cutStock, newBench, newOpening, newNiche, newExtra } = new Function(src + ';return {calculate,defaults,cutStock,newBench,newOpening,newNiche,newExtra}')();
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) <= e, `${a} != ${b}`);
const item = (R, id) => R.items.find((i) => i.id === id);
const plain = () => { const S = defaults(); Object.assign(S.room, { measured: 'clean', A: '2000', B: '1500', H: '2100' }); S.openings = []; S.benches = []; S.stove.on = false; S.floor.trap = false; return S; };

{ // площади: периметр 7 м × 2,1 = 14,7; потолок 3
  const R = calculate(plain()); near(R.sWalls / 1e6, 14.7); near(R.sCeil / 1e6, 3); near(R.volume / 1e9, 6.3);
  near(R.RA, 2168); near(R.RB, 1668); // 50 + 20 + 14 с каждой стороны
  // вагонка 88: 23 + 18 + 23 + 18 = 82 по 2100, потолок 23 по 1500
  near(R.products[0].cut.need, 82 * 2100 + 23 * 1500);
}
{ // проём вычитается, доски над дверью короче
  const S = plain(); S.openings = [newOpening({ wall: '1', x: '880', w: '880', h: '1900' })]; const R = calculate(S);
  near(R.sWalls / 1e6, 14.7 - 0.88 * 1.9); const w = R.walls[0].lin; assert.equal(w.filter((p) => p.len === 200).length, 10); assert.equal(w.length, 23);
}
{ // доска, задевшая проём краем, остаётся целой
  const S = plain(); S.openings = [newOpening({ wall: '1', x: '900', w: '700' })]; assert.equal(calculate(S).walls[0].lin.filter((p) => p.len === 200).length, 7); // целиком в 900..1600 попадают ряды 11–17: от 968 до 1584
}
{ // наклонный потолок
  const S = plain(); S.room.slope = true; S.room.H3 = '1800'; const R = calculate(S);
  near(R.sWalls / 1e6, 2 * 2.1 + 2 * 1.8 + 2 * 1.5 * 1.95, 1e-9); near(R.sCeil / 1e6, 2 * Math.hypot(1.5, 0.3), 1e-9);
}
{ // те же размеры, введённые по голым стенам, дают тот же результат
  const S = plain(); Object.assign(S.room, { measured: 'rough', A: '2168', B: '1668', H: '2184' }); const R = calculate(S); near(R.a, 2000); near(R.b, 1500); near(R.h1, 2100); near(R.sWalls / 1e6, 14.7);
}
{ // косая комната с точной диагональю прямоугольника = обычная комната
  const S = defaults(), Q = defaults(); Object.assign(Q.room, { shape: 'quad', diag: String(Math.hypot(2400, 2000)) }); const x = calculate(S), y = calculate(Q);
  near(x.sWalls, y.sWalls, 1); near(x.sCeil, y.sCeil, 1); near(x.volume / 1e9, y.volume / 1e9, 1e-6); assert.deepEqual(x.items.map((i) => i.buy), y.items.map((i) => i.buy));
}
{ // трапеция: стены 3000, 2000, 2000, корень из 5, слева наклон 1 м. Площадь 2,5 × 2 = 5
  const S = plain(); Object.assign(S.room, { shape: 'quad', A: '3000', B: '2000', C: '2000', D: String(Math.hypot(1000, 2000)), diag: String(Math.hypot(3000, 2000)) });
  S.benches = [newBench({ depth: '600' })]; const R = calculate(S); near(R.sCeil / 1e6, 5, 1e-6); near(R.sWalls / 1e6, 2.1 * (3 + 2 + 2 + Math.sqrt(5)), 1e-6); near(R.volume / 1e9, 10.5, 1e-6);
  near(R.angles[0], 63.435, 0.01); near(R.angles[3], 116.565, 0.01); near(R.angles[1], 90, 0.01);
  const q = R.benches[0].pcsB; assert(q[0] > q[5] + 200 && q[0] <= 3000); // доски у стены длиннее, чем у края: угол острый
  S.room.diag = '900'; assert(calculate(S).fatal);
}
{ // ниша 600 × 1000, глубина 300, от пола: стена та же, прибавились бока и верх; пол больше
  const S = plain(); S.niches = [newNiche({ wall: '1', x: '500', w: '600', h: '1000', depth: '300' })]; let R = calculate(S);
  near(R.sWalls / 1e6, 14.7 + 2 * 0.3 * 1 + 0.6 * 0.3); near(R.sCeil / 1e6, 3); near(R.sFloor / 1e6, 3.18); near(R.volume / 1e9, 6.3 + 0.18);
  Object.assign(S.niches[0], { toCeil: true }); R = calculate(S); near(R.sWalls / 1e6, 14.7 + 2 * 0.3 * 2.1); near(R.sCeil / 1e6, 3.18); near(R.volume / 1e9, 6.3 + 0.18 * 2.1);
  S.niches[0].kind = 'out'; R = calculate(S); near(R.sWalls / 1e6, 14.7 + 2 * 0.3 * 2.1); near(R.sCeil / 1e6, 2.82); near(R.sFloor / 1e6, 2.82); near(R.volume / 1e9, 6.3 - 0.18 * 2.1);
  S.niches[0].x = '0'; R = calculate(S); near(R.sWalls / 1e6, 14.7); near(R.sCeil / 1e6, 2.82); assert.equal(R.niches[0].sides, 1); // короб в углу площадь стен не меняет
  assert(!R.checks.some((c) => c.k === 'err'));
}
{ // ниша по голым стенам: обшивка 84 мм с каждой стороны, глубина прежняя; выступ, наоборот, толще
  const S = plain(); S.room.measured = 'rough'; S.niches = [newNiche({ wall: '2', x: '500', w: '600', h: '1000', sill: '500', depth: '300' })]; let z = calculate(S).niches[0];
  near(z.w, 432); near(z.d, 300); near(z.x, 500); near(z.y, 584); near(z.top, 1416); S.niches[0].kind = 'out'; z = calculate(S).niches[0]; near(z.w, 768); near(z.d, 300); near(z.y, 416); near(z.top, 1584);
}
{ // лавка и печь в нише
  const S = plain(); S.niches = [newNiche({ wall: '1', x: '200', w: '1500', toCeil: true, depth: '600' })]; S.benches = [newBench({ off: '-600', depth: '600' })]; let R = calculate(S);
  assert(!R.checks.some((c) => c.k === 'err')); near(R.benches[0].L, 1490); S.benches = []; Object.assign(S.stove, { on: true, wall: '1', x: '500', off: '-500' }); assert(!calculate(S).checks.some((c) => c.k === 'err')); S.niches = []; assert(calculate(S).checks.some((c) => c.k === 'err'));
}
{ // раскрой
  const c = cutStock([1000, 1000, 1000], [2000, 3000], 0); assert.equal(c.total, 3000);
  assert.equal(cutStock([1000, 1000, 1000], [3000], 4).bins.length, 2); // пропил не даёт вырезать три из одной
  const j = cutStock([5000], [2000, 3000], 4); assert.equal(j.joints, 1); assert.equal(j.need, 5000);
  for (let k = 0; k < 200; k++) { const p = Array.from({ length: 1 + k % 40 }, () => 50 + Math.floor(Math.random() * 2900)), r = cutStock(p, [2000, 2500, 3000], 4); near(r.need, p.reduce((a, b) => a + b)); for (const b of r.bins) assert(b.took.reduce((a, x) => a + x, 0) + 4 * (b.took.length - 1) <= b.L + 0.1); }
}
{ // лавка 1800 × 590: 6 досок по 90 и щели 10; опоры 0, 500, 1000, 1500, 1760; ножки 0, 900, 1760
  const S = plain(); S.benches = [newBench({ full: false, x: '100', len: '1800', depth: '590', top: '1000' })]; const q = calculate(S).benches[0];
  assert.equal(q.cnt, 6); near(q.gap, 10); assert.equal(q.cross.length, 5); assert.equal(q.legs.length, 3); assert.equal(q.legH, 1000 - 26 - 70);
  assert.deepEqual(q.pcsF.slice().sort((a, b) => b - a), [1800, 1800, 904, 904, 904, 510, 510, 510, 510, 510]);
}
{ // цена за м² по полной ширине
  const S = plain(); S.prices.lin = { v: '1000', u: 'м²' }; const i = item(calculate(S), 'lin'); near(i.cost, i.units['м'] * 0.096 * 1000, 1e-6);
}
{ // работа: 2,4 × 2 × 2,3 = 11,04 м³ по замеру × 150 $ = 1656 $; в чистоте и за м² считается по своим размерам
  const S = defaults(); let R = calculate(S); near(R.volM / 1e9, 11.04); near(R.money.workRaw.$, 1656); assert.equal(R.money.joined, false);
  S.work.rate = '40'; R = calculate(S); near(R.money.work['₴'], 66240, 1e-6); near(R.money.total['₴'], 66240 + R.cost, 1e-6);
  S.work.by = 'clean'; near(calculate(S).money.workRaw.$, 2.232 * 1.832 * 2.216 * 150, 1e-6);
  Object.assign(S.work, { by: 'meas', base: 'both', p2: '10' }); near(calculate(S).money.workRaw.$, ((2 * 2.4 + 2 * 2) * 2.3 - 0.7 * 1.9 + 4.8) * 10, 1e-6);
  Object.assign(S.work, { base: 'fix', pFix: '2000' }); near(calculate(S).money.workRaw.$, 2000);
  S.cur = '$'; S.extras = [newExtra({ name: 'Свет', type: 'work', qty: '2', price: '50' })]; near(calculate(S).money.work.$, 2100);
}
{ // ручное количество, исключение строки, цена за м³
  const S = defaults(); S.over.lin = { qty: '30', u: 'м²' }; S.prices.lin = { v: '1000', u: 'м³' }; let i = item(calculate(S), 'lin'); near(i.cost, 30 * 0.014 * 1000, 1e-6); S.over.lin.off = true; i = item(calculate(S), 'lin'); assert.equal(i.cost, 0);
}
{ // ошибки ловятся
  const errs = (f) => { const S = defaults(); f(S); return calculate(S).checks.filter((c) => c.k === 'err').length; };
  assert.equal(errs(() => {}), 0); assert(errs((S) => { S.room.A = ''; })); assert(errs((S) => { S.openings[0].x = '2300'; })); assert(errs((S) => { S.stove.wall = '1'; })); assert(errs((S) => { S.benches[1].off = '0'; S.benches[1].top = '1000'; })); assert(errs((S) => { S.lin.stocks = ''; }));
}
console.log('Все проверки прошли');
