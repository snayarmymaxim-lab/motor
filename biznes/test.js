// Проверка расчёта на примерах, посчитанных вручную: node biznes/test.js
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/index.html', 'utf8').match(/<script id="calc">([\s\S]*?)<\/script>/)[1];
const names = 'calculate,defaults,layout,findSpot,newItem,newFloor,newOpen,newPlace,newStaff,newPay,newSource,newService,newProduct,newIngr,nth,dayStr,schedule,local,size,TYPES';
const M = new Function(src + `;return {${names}}`)();
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) <= e, `${a} != ${b}`);
const P = (o = {}) => ({ ...M.defaults(), services: [], places: [], ...o });
const box = (x, y, w, d, o = {}) => M.newItem('box', { x, y, w: String(w), d: String(d), front: '', el: 'no', name: `${x},${y}`, ...o });
const room = (W, D, items, opens) => M.newFloor({ W: String(W), D: String(D), items, opens: opens || [M.newOpen({ wall: '4', at: '0', w: '100' })] });
const kinds = (R) => R.issues.map((i) => i.kind);

{ // платёж раз в год делится на 365 дней и 12 месяцев
  const R = M.calculate(P({ pays: [M.newPay({ sum: '3650', per: 'year' })] })); near(R.exp / 365, 10); near(R.exp / 12, 3650 / 12);
  near(M.calculate(P({ pays: [M.newPay({ sum: '100', per: 'quarter' })] })).exp, 400);
}
{ // электричество по этажам: 2 кВт × 5 ч и пустой этаж; панели 1 кВт × 4 ч × 80% = 3,2
  const a = room(5, 5, [box(0, 0, 50, 50, { el: 'yes', kw: '2', hrs: '5' }), box(100, 0, 50, 50, { kw: '9', hrs: '9' })]), S = P({ tariff: '10', floors: [a, room(5, 5, [])], sources: [M.newSource({ kw: '1', sun: '4' })] }), R = M.calculate(S);
  near(R.floors[0].kw, 2); near(R.floors[0].day, 10); near(R.floors[1].kw, 0); near(R.en.took, 3.2); near(R.en.cost, 68); near(R.exp, 68 * 365);
  S.days = '5'; near(M.calculate(S).floors[0].day, 50 / 7); a.items[0].always = true; near(M.calculate(S).floors[0].day, 10); // холодильник не выключают на выходные
  S.sources[0].kw = '10'; S.feed = '2'; near(M.calculate(S).en.cost, 0); near(M.calculate(S).back, 22 * 2 * 365);
}
{ // люди: 20 в день по 100, абонементы 30 по 600; аренда 200 за м² с чертежа 5 × 4
  const S = P({ floors: [room(5, 4, [])], services: [M.newService({ count: '20', price: '100' }), M.newService({ kind: 'sub', count: '30', price: '600' })], places: [M.newPlace({ sum: '200', unit: 'm2' })], staff: [M.newStaff({ qty: '2', sum: '1000', tax: '20' })] }), R = M.calculate(S);
  near(R.rev, 20 * 100 * 365 + 30 * 600 * 12); near(R.lines[0][1], 4000 * 12); near(R.lines[1][1], 2400 * 12); near(R.cash, R.rev - 6400 * 12); near(R.even, 76800 / R.rev);
  S.flow = String(R.even * 100); near(M.calculate(S).cash, 0, 1); S.flow = '100'; S.taxRev = '5'; S.taxProfit = '18'; const Q = M.calculate(S); near(Q.cash, (R.rev * 0.95 - 76800) * 0.82, 0.01);
}
{ // себестоимость: 1000 г по 50, уходит 500 г, потери 10%, 10 штук; полчаса по 100
  const p = M.newProduct({ id: 'a', out: '10', loss: '10', mins: '30', rate: '100', markup: '100', price: '20', ingr: [M.newIngr({ qty: '500', pack: '1000', price: '50' })] }), r = M.calculate(P({ products: [p] })).products[0]; near(r.mat, 2.75); near(r.cost, 7.75); near(r.advise, 15.5); near(r.gain, 12.25);
  const R = M.calculate(P({ products: [p], services: [M.newService({ kind: 'prod', prod: 'a', count: '10' })] })); near(R.rev, 10 * 20 * 365); near(R.lines[6][1], 10 * 2.75 * 365);
}
{ // кредит 1200 на 12 месяцев без процентов; с 12% годовых платёж 106,62
  near(M.calculate(P({ loan: { sum: '1200', rate: '', months: '12' } })).loan, 100); near(M.calculate(P({ loan: { sum: '1200', rate: '12', months: '12' } })).loan, 106.6185, 1e-3);
}
{ // 31 января, потом 28 февраля, потом снова 31 марта
  const d = new Date(2027, 0, 31); assert.deepEqual([0, 1, 2, 3].map((k) => M.dayStr(M.nth(d, 'month', k))), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  const S = P({ pays: [M.newPay({ sum: '5', per: 'quarter', date: '2027-01-31', done: 1 })] }), L = M.schedule(M.calculate(S), S, new Date(2027, 11, 31)); assert.deepEqual(L.map((x) => M.dayStr(x.when)), ['2027-04-30', '2027-07-31', '2027-10-31']);
}
{ // проход ровно 70 см открыт, 69 закрыт; 120 открыт для двоих, 119 только для одного
  const wall = (g) => room(6, 3, [box(300, 0, 50, 300 - g), box(500, 100, 50, 50)]);
  assert(!kinds(M.layout(wall(70), P())).includes('lost')); assert(kinds(M.layout(wall(69), P())).includes('lost'));
  assert(!kinds(M.layout(wall(120), P({ need: '2' }))).includes('lost')); const R = M.layout(wall(119), P({ need: '2' })); assert(R.issues.some((i) => i.kind === 'lost' && i.k === 'warn' && /по одному/.test(i.t)));
  assert(!kinds(M.layout(wall(119), P())).includes('lost'));
}
{ // наезд 20 см, выход за стену 30 см, потолок
  const R = M.layout(room(5, 5, [box(200, 200, 100, 100), box(280, 200, 100, 100)]), P()); assert.match(R.issues[0].t, /не хватает 20 см/); assert.deepEqual([R.issues[0].boxes[0].x, R.issues[0].boxes[0].w], [280, 20]);
  assert.match(M.layout(room(5, 5, [box(430, 200, 100, 100)]), P()).issues[0].t, /за стену на 30 см/); assert.match(M.layout(room(5, 5, [box(200, 200, 100, 100, { h: '320' })]), P()).issues[0].t, /Не хватает 20 см/);
  assert.equal(M.layout(room(5, 5, [box(200, 200, 100, 100), box(200, 200, 100, 100, { z: '210', h: '30' })]), P()).issues.length, 0); // висит сверху
}
{ // рабочая зона: спереди нужно 100, до стены 40
  const R = M.layout(room(5, 5, [box(200, 360, 100, 100, { front: '100' })]), P()); const z = R.issues.find((i) => i.kind === 'zone'); assert.match(z.t, /нужно 100 см, а есть 40 см/);
  for (const [rot, x, y] of [[90, 40, 200], [180, 200, 40], [270, 360, 200]]) assert.match(M.layout(room(5, 5, [box(x, y, 100, 100, { front: '100', rot })]), P()).issues.find((i) => i.kind === 'zone').t, /а есть 40 см/);
}
{ // перегородка с дверью 80 см пропускает, без двери нет
  const w = (gate) => room(6, 3, [M.newItem('wall', { x: 300, y: 0, w: '300', rot: 90, gate, gateAt: '100' }), box(500, 100, 50, 50)]); assert(!kinds(M.layout(w('80'), P())).includes('lost')); assert(kinds(M.layout(w(''), P())).includes('lost'));
}
{ // второй этаж без лестницы недоступен, с лестницей доступен
  const f = room(5, 5, [box(300, 300, 50, 50)], []); assert.deepEqual(kinds(M.layout(f, P(), false)), ['door']); f.items.push(M.newItem('stairs', { x: 0, y: 0 })); assert(!kinds(M.layout(f, P(), false)).some((k) => k === 'door' || k === 'lost'));
}
{ // автоподбор: зал 6 × 6 наполняется дорожками без ошибок, пока есть место, потом честно отказывает
  const f = room(6, 6, []); let n = 0; for (; n < 30; n++) { const it = M.newItem('run', { el: 'no' }), s = M.findSpot(f, it, P(), true); if (!s) break; f.items.push({ ...it, ...s }); const bad = M.layout(f, P()).issues.filter((i) => i.k !== 'info'); assert.deepEqual(bad.map((i) => i.t), []); } assert(n >= 4 && n < 12, 'дорожек ' + n);
}
console.log('Все проверки прошли');
