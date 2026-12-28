// Проверка расчёта на примерах, посчитанных вручную: node biznes/test.js
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/index.html', 'utf8').match(/<script id="calc">([\s\S]*?)<\/script>/)[1];
const names = 'calculate,defaults,layout,findSpot,newItem,newFloor,newOpen,newPlace,newStaff,newPay,newSource,newService,newProduct,newIngr,nth,dayStr,schedule,local,size,TYPES,newUtil,parseSpec,isAd,parsePlace,parseList,isList,priceIn';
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
  const R = M.calculate(P({ products: [p], services: [M.newService({ kind: 'prod', prod: 'a', count: '10' })] })); near(R.rev, 10 * 20 * 365); near(R.lines[7][1], 10 * 2.75 * 365);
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
{ // соседние дорожки по норме (50 см) не считаются теснотой, ближе нормы считаются
  const row = (g) => room(8, 6, [M.newItem('run', { x: 200, y: 0, el: 'no' }), M.newItem('run', { x: 290 + g, y: 0, el: 'no' })]); assert.deepEqual(M.layout(row(50), P()).issues.map((i) => i.t), []); assert(kinds(M.layout(row(40), P())).includes('zone'));
}
{ // два тренажёра спина к спине вплотную: замечаний нет; если сзади нужно место, замечание есть
  const two = (back) => room(8, 8, [M.newItem('block', { x: 300, y: 200, rot: 180, back, el: 'no' }), M.newItem('block', { x: 300, y: 360, rot: 0, el: 'no' })]); assert.deepEqual(M.layout(two(''), P()).issues.map((i) => i.t), []); assert.match(M.layout(two('40'), P()).issues[0].t, /сзади нужно 40 см, а есть 0 см/);
}
{ // коммуналка: 10 м³ по 30 + абонплата 20; душ 50 л × 20 человек; отопление 40 за м² 6 месяцев; мусор 600
  const S = P({ floors: [room(5, 4, [])], services: [M.newService({ count: '20', price: '0' })], utils: [M.newUtil({ qty: '10', tariff: '30', fee: '20', date: '2027-01-10' }), M.newUtil({ how: 'person', litres: '50', tariff: '30' }), M.newUtil({ how: 'm2', tariff: '40', months: '6' }), M.newUtil({ how: 'fix', tariff: '600' })] }), R = M.calculate(S);
  near(R.utils[0].year, 320 * 12); near(R.utils[1].year, 365 * 30); near(R.utils[2].year, 20 * 40 * 6); near(R.utils[3].year, 7200); near(R.exp, 3840 + 10950 + 4800 + 7200); near(R.dues[0].sum, 320);
}
{ // описание товара: берётся нужное, лишнее пропускается
  let o = M.parseSpec('Электробатарея Тепло 4 кВ\nНапряжение 220 В, сила тока 18,2 А\nРазмеры 1200х80х450 мм\nЦена 5 499 грн'); assert.deepEqual([o.type, o.kw, o.volt, o.amp, o.w, o.d, o.h, o.price], ['heat', 4, 220, 18.2, 120, 8, 45, 5499]);
  o = M.parseSpec('Обогреватель\n220 В\n10 А'); assert.deepEqual([o.kw, o.from.kw], [2.2, 'va']); near(M.parseSpec('Станок\n380 В\n10 А').kw, 6.58);
  o = M.parseSpec('Обогреватель 4 кВт\n220 В, 5 А'); assert.match(o.warn[0], /не сходится/);
  o = M.parseSpec('Конвектор Atlantic\nПотужність: 2000 Вт\nГабарити (ВхШхГ): 451x810x98 мм\n4 299 ₴ 3 599 ₴\nДоставка 99 грн'); assert.deepEqual([o.kw, o.w, o.d, o.h, o.price], [2, 81, 9.8, 45.1, 3599]);
  o = M.parseSpec('Беговая дорожка T600\n45 000 грн\nМощность 3 л.с.\nДлина 205 см\nШирина 89 см\nВысота 142 см\nРазмер полотна 150х52 см'); assert.deepEqual([o.type, o.kw, o.w, o.d, o.h], ['run', 2.21, 89, 205, 142]);
  o = M.parseSpec('Кофемашина\nот 899 грн/мес\n12 платежей × 1 250 грн\n14 999 грн\n1450 Вт'); assert.deepEqual([o.price, o.kw], [14999, 1.45]);
  o = M.parseSpec('Холодильник RB38\nЭнергопотребление 320 кВт·ч/год'); near(o.kw * 24 * 365, 320, 5);
}
{ // объявление о помещении: площадь, этажи, цена, условия; сбой в одной цифре исправляется по общей площади
  const ad = (n) => `ОРЕНДА СКЛАДСЬКО-ВИРОБНИЧОГО ПРИМІЩЕННЯ 1050 м²\nКиївська область, Макарівський район,\n• Загальна площа — 1050 м²\n• 1-й поверх — складський бокс 500 м? 250 м² з рампою\n• 2-й поверх — ${n} м²\n• Електропостачання — три фази\n• Власна свердловина та водопостачання\n• Близько 1 га асфальтованої території\n• 10 $/м² на місяць або 450 грн/м? на місяць`;
  for (const [n, w] of [[300, 0], [500, 1]]) { const o = M.parsePlace(ad(n)); assert(M.isAd(ad(n)) && !M.isList(ad(n))); assert.deepEqual([o.area, o.land, o.mode, o.floors.map((f) => f.area), o.floors[0].parts.map((p) => [p.v, p.ramp]), o.warn.length], [1050, 10000, 'rent', [750, 300], [[500, false], [250, true]], w]); for (const f of o.floors) near(f.W * f.D, f.area); const p = M.priceIn(o, '₴'); assert.deepEqual([p.v, p.m2, M.priceIn(o, '$').v], [450, true, 10]); assert.equal(o.addr, 'Київська область, Макарівський район'); assert(o.notes.includes('три фазы, 380 В') && o.notes.includes('своя скважина')); }
  let o = M.parsePlace('Сдам помещение под магазин 85 м², ул. Крещатик 10\nПервый этаж, потолки 3,2 м\n25 000 грн/мес, коммунальные отдельно\nЗалог за 1 месяц, комиссия 50%\nМощность 15 кВт'); assert.deepEqual([o.area, o.ceil, o.kw, o.deposit.months, o.fee, o.addr, M.priceIn(o, '₴').v, M.priceIn(o, '₴').m2], [85, 3.2, 15, 1, 50, 'ул. Крещатик 10', 25000, false]);
  o = M.parsePlace('Продаж земельної ділянки 12 соток, Бучанський район\nЦіна 18 000 $'); assert.deepEqual([o.kind, o.mode, o.land, M.priceIn(o, '$').v], ['land', 'buy', 1200, 18000]);
  const s = 'Сдам новый склад класса А\n300 грн.\nБизнес  Без комиссии: Да  Этаж: 1\nЭтажность: 1  Общая площадь: 10 000 м²\nОтопление: Собственная котельная\nСдам Склад класса А недалеко от трассы Е-40, в с.\nКолонщина, Макаровского района, Киевской области.\nРасстояние до черты города Киев - 20 км; Удобное\nПоказать полностью'; o = M.parsePlace(s); assert(M.isAd(s) && !M.isList(s)); assert.deepEqual([o.name, o.area, o.floors.length, o.fee, o.addr, M.priceIn(o, '₴').v, M.priceIn(o, '₴').m2, o.warn.length], ['Склад', 10000, 1, undefined, 'Колонщина, Макаровского района, Киевской области', 300, true, 2]); for (const n of ['до Киева 20 км', 'своя котельная', 'класс А', 'без комиссии']) assert(o.notes.includes(n), n);
  { const t = '807 500 5 850 $/сот\nПродаж землі\nс. Березівка\nкомісія 3%\nпромпризначення\n950 сот'; o = M.parsePlace(t); const p = M.priceIn(o, '$'); assert(M.isAd(t)); assert.deepEqual([o.kind, o.mode, o.land, p.v * o.land / 100, o.fee, o.addr, o.notes], ['land', 'buy', 95000, 807500, 3, 'с. Березівка', ['земля промышленного назначения']]); }
  o = M.parsePlace('Продам здание 2-этажное 400 м2, 120 000 $'); assert.deepEqual(o.floors.map((f) => f.area), [200, 200]);
}
{ // список расходов раскладывается по разделам
  const L = M.parseList('Аренда 25 000 грн в месяц\n2 администратора по 18000\nБеговая дорожка 3 шт по 95 000 грн\nИнтернет 400 грн\nРеклама - 6 000 в месяц\nРемонт 180 тыс\nПроверка тренажеров мастером 12000 в год\nАбонемент 1100 грн');
  assert.deepEqual(L.map((x) => [x.to, x.sum, x.qty, x.per]), [['places', 25000, 1, 'month'], ['staff', 18000, 2, 'month'], ['items', 95000, 3, 'month'], ['utils', 400, 1, 'month'], ['pays', 6000, 1, 'month'], ['once', 180000, 1, 'month'], ['pays', 12000, 1, 'year'], ['services', 1100, 1, 'month']]);
  for (const t of ['Обогреватель\n5 499 грн\nДоставка от 99 грн\n4000 Вт', 'Кофемашина\n14 999 грн\nот 899 грн/мес\nУстановка 500 грн\nДоставка 99 грн']) assert(!M.isAd(t) && !M.isList(t));
}
console.log('Все проверки прошли');
