// Правила Кроко-взлома. Этот файл читают и игра, и сервер, поэтому цены и награды меняются сразу везде.

// =================== МОЖНО МЕНЯТЬ ===================
// имя, значок. Защита и награда растут сами
export const TARGETS = [["Роутер соседа", "📶"], ["Умный чайник", "🫖"], ["Автомат с колой", "🥤"], ["Пиратское радио", "📻"], ["Казино «Три топора»", "🎰"],
  ["Дрон-курьер", "🛸"], ["Крипто-ферма", "⛏️"], ["Спутник «Квак-7»", "🛰️"], ["Банк Галактики", "🏦"], ["КРОКО-ЯДРО", "🐊"]];
export const ROUTERS = ["Роутер из кладовки", "Роутер с Авито", "Домашний Wi-Fi 6", "Игровой с подсветкой", "Офисный шкаф", "Серверная стойка", "Подземный узел", "Спутниковый канал", "Квантовый роутер", "Кроко-Линк 9000",
  "Роутер из фольги", "Вышка на крыше", "Подводный кабель", "Роутер подлодки", "Ледяной узел", "Орбитальная тарелка", "Лунный ретранслятор", "Марсианский Wi-Fi", "Плазменный канал", "Тёмное волокно",
  "Роутер из будущего", "Сеть муравьёв", "Чёрная дыра 5 ГГц", "Мультивселенная", "Кроко-Линк ∞"];
// значок, имя, что делает, цена первого уровня, во сколько раз дорожает, последний уровень
export const MODS = {
  ant: ["📡", "Антенна", "код бьёт на 12% сильнее", 60, 1.5, 60],
  vpn: ["🕶️", "VPN", "тебя вычисляют медленнее", 55, 1.5, 60],
  wall: ["🧱", "Файрвол", "тебя труднее взломать, крадут меньше", 50, 1.5, 60],
  wifi: ["🛜", "Wi-Fi канал", "награда за взлом +4%", 90, 1.55, 50],
  cpu: ["🧠", "Процессор", "команды в консоли работают дольше на 3%", 120, 1.6, 50],
};
// значок, имя, цена, доход в секунду, установка первого в секундах
export const MINERS = [["💻", "Старый ноутбук", 60, .5, 4], ["🎮", "Видеокарта", 450, 3, 8], ["📦", "Коробка видеокарт", 2200, 11, 15], ["🧊", "Асик-майнер", 9000, 36, 25], ["🏚️", "Ферма в гараже", 42000, 130, 45],
  ["🏭", "Ферма в ангаре", 210000, 480, 75], ["🚢", "Контейнер в порту", 1.1e6, 1900, 120], ["❄️", "Ферма в Антарктиде", 6e6, 7500, 180], ["🌋", "Майнер на вулкане", 3.4e7, 31000, 270], ["🛰️", "Орбитальная ферма", 2e8, 80000, 400],
  ["🌕", "Лунная шахта", 1.5e9, 2.5e5, 600], ["☀️", "Солнечный майнер", 1.2e10, 8e5, 900], ["🌀", "Майнер в чёрной дыре", 1e11, 2.6e6, 1200], ["🐲", "Кроко-реактор", 9e11, 9e6, 1800]];
export const MINER_GROWTH = 1.24, MINER_MAX = 50;      // каждый следующий такой же майнер дороже на 24%
// крокодил: цена уровня, доход в секунду
export const CROC_LEVEL = 100;                          // с какого уровня аккаунта его продают
export const CROCS = [[0, 0], [1e9, 1e6], [1e12, 1e9], [5e13, 2e10], [2e15, 3e11], [6e16, 1e13], [3.5e18, 8e13], [5e19, 5e14], [5e20, 1e16], [1.7e22, 6e16], [1.6e23, 1e18]];
export const CROC_JUMP = [2, 5, 8, 10];                 // уровни, на которых доход прыгает особенно сильно
// команды консоли: сколько секунд работает, через сколько можно снова
export const COMMANDS = {
  "vpnturbo on": ["turbo", 90, 420, "слежка медленнее в 2 раза"],
  "wifiboost on": ["boost", 90, 420, "код бьёт сильнее в 1,6 раза"],
  "firewall max": ["shield", 180, 600, "защита: врагу нужно на 5 команд больше, тебе на 2 меньше"],
  "overclock on": ["clock", 60, 900, "майнеры приносят вдвое больше"],
  "goldrush on": ["gold", 120, 900, "награда за взлом +50%"],
  "ghost on": ["ghost", 300, 2400, "другие игроки не могут начать взлом"],
  "croc feed": ["fed", 600, 1800, "крокодил сытый и кусает сильнее"],
};
// ====================================================

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const CAP_AWAY = 12 * 3600;                      // сколько времени копится доход, пока тебя нет
export const fresh = nick => ({ nick: nick || "croco", cash: 0, total: 0, xp: 0, router: 0, ant: 0, vpn: 0, wall: 0, wifi: 0, cpu: 0, miners: MINERS.map(() => 0), build: {}, croc: 0, eaten: 0, open: 0, ready: {}, fx: {}, cd: {}, scripts: {}, job: null, t: 0, raidAt: 0 });
export const on = (S, fx, now) => (S.fx[fx] || 0) > now;
export const levelOf = S => 1 + Math.floor(Math.sqrt(S.xp / 3.5)), xpFor = l => Math.ceil((l - 1) ** 2 * 3.5);
export const minersPerSec = S => MINERS.reduce((s, m, i) => s + m[3] * S.miners[i], 0);
export const crocPerSec = S => CROCS[S.croc][1];
export const perSec = (S, now) => minersPerSec(S) * (on(S, "clock", now) ? 2 : 1) + crocPerSec(S);
export const targetOf = i => TARGETS[i] || ["Секретный сервер №" + (i - TARGETS.length + 1), "🗄️"];
export const hpOf = i => 140 * 1.68 ** i, prizeOf = i => Math.round(70 * 2.05 ** i);
export const vpnPower = S => 1 + S.vpn * .2 / (1 + S.vpn / 40);
export const traceOf = (S, i, now) => (1.9 + Math.min(i, 14) * .1) / vpnPower(S) / (on(S, "turbo", now) ? 2 : 1);
export const routerPower = S => 1.5 ** S.router * (1 + S.ant * .12);
export const powerNow = (S, now) => routerPower(S) * (on(S, "boost", now) ? 1.6 : 1);
export const routerCost = S => Math.round(180 * 3.6 ** S.router);
export const modCost = (S, k) => Math.round(MODS[k][3] * MODS[k][4] ** S[k]);
export const minerCost = (S, i) => Math.round(MINERS[i][2] * MINER_GROWTH ** S.miners[i]);
export const minerTime = (S, i) => Math.round(MINERS[i][4] * (1 + S.miners[i] * .2));
export const crocCost = S => S.croc < CROCS.length - 1 ? CROCS[S.croc + 1][0] : Infinity;
export const prizeNow = (S, i, first, clean, now) => Math.round(prizeOf(i) * (1 + S.wifi * .04) * (first ? 1 : .45) * (clean ? 1.25 : 1) * (on(S, "gold", now) ? 1.5 : 1));
// бой крокодилов: шанс нападающего. Он никогда не бывает ни нулевым, ни полным
export const crocOdds = (a, b, fedA, fedB) => { const x = a * a * (fedA ? 1.5 : 1), y = b * b * (fedB ? 1.5 : 1); return y ? clamp(x / (x + y), .05, .95) : 1; };
// взлом игрока: сколько команд набрать нападающему и защитнику, сколько секунд на взлом
export const raidNeed = (a, d, now) => clamp(Math.round(8 + (d.wall - a.ant) * .12 + d.croc * 1.5 + (on(d, "shield", now) ? 5 : 0) - (on(a, "boost", now) ? 2 : 0)), 6, 40);
export const raidTime = (a, now) => Math.round(85 + a.vpn * .5 + (on(a, "turbo", now) ? 30 : 0));
export const defendNeed = (d, now) => clamp(Math.round(8 - d.wall * .05 - (on(d, "shield", now) ? 2 : 0)), 3, 8);
export const lootShare = S => Math.max(.02, .08 - S.wall * .001) * (S.croc ? .5 : 1);
export const incomeScale = S => perSec(S, 0) * 3600 + prizeOf(S.open) * 5;   // больше этого за один налёт не унести

export const earn = (S, n) => { S.cash += n; S.total += n; };
// начислить доход с прошлого раза; возвращает сколько набежало
export function settle(S, now) {
  if (!S.t) S.t = now;
  const dt = (now - S.t) / 1000; if (dt <= 0) return 0;
  const away = dt > 120, time = Math.min(dt, CAP_AWAY), k = away ? .5 : 1, boost = Math.max(0, Math.min(S.fx.clock || 0, now) - S.t) / 1000;
  let n = minersPerSec(S) * (time * k + boost) + crocPerSec(S) * time;
  for (const i in S.build) if (S.build[i] <= now) { n += MINERS[i][3] * Math.min(CAP_AWAY, (now - S.build[i]) / 1000) * k; S.miners[i]++; delete S.build[i]; }
  S.t = now; earn(S, n); return n;
}
const pay = (S, c) => S.cash >= c && ((S.cash -= c), true);

// Одно действие игрока. a.t - время на телефоне. Возвращает false, если так нельзя
export function act(S, a, now) {
  settle(S, now);
  const t = clamp(+a.t || now, now - 600000, now + 2000);
  switch (a.do) {
    case "router": if (S.router >= ROUTERS.length - 1 || !pay(S, routerCost(S))) return false; S.router++; return true;
    case "mod": if (!Object.hasOwn(MODS, a.k) || S[a.k] >= MODS[a.k][5] || !pay(S, modCost(S, a.k))) return false; S[a.k]++; return true;
    case "miner": { const i = a.i; if (!Number.isInteger(i) || !MINERS[i] || S.build[i] || S.miners[i] >= MINER_MAX || (i && !S.miners[i - 1] && !S.miners[i]) || !pay(S, minerCost(S, i))) return false; S.build[i] = now + minerTime(S, i) * 1000; return true; }
    case "croc": if (levelOf(S) < CROC_LEVEL || S.croc >= CROCS.length - 1 || !pay(S, crocCost(S))) return false; S.croc++; return true;
    case "start": if (!Number.isInteger(a.i) || a.i < 0 || a.i > S.open || (S.ready[a.i] || 0) > t) return false; S.job = { i: a.i, t, p: powerNow(S, t) * (S.fx.boost > t ? 1 : 1.6) }; return true;
    case "done": {                                       // быстрее 15 букв в секунду не печатает никто
      const j = S.job; if (!j || j.i !== a.i) return false; S.job = null;
      if ((t - j.t) / 1000 < hpOf(j.i) / (4.4 * j.p) / 15) return false;
      const first = j.i === S.open, p = prizeNow(S, j.i, first, !!a.clean, t); earn(S, p); S.xp += 30 + j.i * 6 + (first ? 60 : 0) + (a.clean ? 15 : 0);
      for (const k in S.ready) if (S.ready[k] < t) delete S.ready[k];
      S.ready[j.i] = t + 30000; if (first) S.open++; return { prize: p, first }; }
    case "botwin": if (t - S.raidAt < 50000) return false; S.raidAt = t; { const p = Math.round(30 + prizeOf(S.open) * .6 + crocPerSec(S) * 20); earn(S, p); S.xp += 40; return { prize: p }; }
    case "botlose": { S.raidAt = t; const n = Math.round(Math.min(S.cash * lootShare(S), incomeScale(S))); S.cash -= n; return { lost: n }; }
    case "cmd": {
      const k = String(a.c); if (!Object.hasOwn(COMMANDS, k)) return false; const c = COMMANDS[k];
      if ((S.cd[c[0]] || 0) > t || (k === "croc feed" && !S.croc)) return false;
      S.fx[c[0]] = t + c[1] * 1000 * (1 + S.cpu * .03); S.cd[c[0]] = t + c[2] * 1000; S.xp += 5; return true; }
    case "script": {
      const n = String(a.n).slice(0, 12), L = Array.isArray(a.l) ? a.l.slice(0, 7).map(String) : []; if (!/^[a-z]+$/.test(n)) return false;
      if (!L.length) { delete S.scripts[n]; return true; }
      if (L.some(c => !Object.hasOwn(COMMANDS, c)) || (!Object.hasOwn(S.scripts, n) && Object.keys(S.scripts).length >= 8)) return false;
      S.scripts[n] = L; return true; }
    case "tick": return true;
    case "nick": { const n = cleanNick(a.n); if (!n) return false; S.nick = n; return true; }
    case "reset": { const keep = { nick: S.nick, raidAt: S.raidAt }; for (const k in S) delete S[k]; Object.assign(S, fresh(), keep, { t: now }); return true; }
  }
  return false;
}
export const cleanNick = n => String(n || "").replace(/[^\p{L}\p{N}_ .-]/gu, "").trim().slice(0, 16);

// старое или чужое сохранение приводим к нынешнему виду. cap - перенос на сервер: слишком большие числа не верим
export function adopt(o, now, cap) {
  const S = fresh(cleanNick(o && o.nick)); if (!o || typeof o !== "object") return { ...S, t: now };
  const num = (v, max) => clamp(Number.isFinite(+v) ? +v : 0, 0, max), int = (v, max) => Math.floor(num(v, max));
  S.router = int(o.router, cap ? 9 : ROUTERS.length - 1); for (const k in MODS) S[k] = int(o[k], cap ? 20 : MODS[k][5]);
  S.open = int(o.open, cap ? 15 : 999); S.cash = num(o.cash, cap ? 5e6 : 1e40); S.total = num(o.total, cap ? 5e7 : 1e40); S.xp = int(o.xp || S.open * 120, cap ? 5000 : 1e12);
  let m = Array.isArray(o.miners) ? o.miners : [];
  if (m.length === 7) m = [m[0], m[1], 0, m[2], m[3], 0, m[4], 0, m[5], 0, 0, 0, 0, m[6]].map((v, i) => i === 13 ? 0 : v);   // первая версия игры: семь майнеров
  S.miners = MINERS.map((_, i) => cap && i > 8 ? 0 : int(m[i], cap ? 15 : MINER_MAX));
  if (!cap) { S.croc = int(o.croc, CROCS.length - 1); S.eaten = int(o.eaten, 1e6); for (const k of ["build", "ready", "fx", "cd", "scripts"]) if (o[k] && typeof o[k] === "object") S[k] = o[k]; S.raidAt = num(o.raidAt, now); }
  S.t = cap ? now : num(o.t || o.seen || now, now); return S;
}
