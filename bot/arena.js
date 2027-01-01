// Сервер Кроко-взлома: хранит игроков, топ и взломы друг друга. Игра соединяется с ним по адресу /game.
// Все покупки и награды сервер считает сам по тем же правилам, что и игра (hack/rules.js).
import * as R from "../hack/rules.js";

const MIN = 60000, enc = new TextEncoder();
const PAUSE = 3 * MIN, PAIR_PAUSE = 10 * MIN;           // отдых после налёта; отдых перед новым налётом на того же игрока
const SHIELD_ON = 30 * MIN, SHIELD_OFF = 240 * MIN;     // защита после ограбления: был в игре, не был в игре
const MIN_LEVEL = 5;                                     // новичков не трогают
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(data));
}
// подпись Telegram: так игрок узнаётся на любом устройстве
async function telegramUser(raw, token) {
  if (!raw || !token || raw.length > 4096) return null;
  const q = new URLSearchParams(raw), hash = q.get("hash"); q.delete("hash");
  const text = [...q].map(([k, v]) => k + "=" + v).sort().join("\n");
  if (hex(await hmac(await hmac("WebAppData", token), text)) !== hash || Date.now() / 1000 - q.get("auth_date") > 86400) return null;
  try { return String(JSON.parse(q.get("user")).id); } catch (e) { return null; }
}

export class Arena {
  constructor(state, env) {
    this.state = state; this.env = env; this.sql = state.storage.sql; this.speed = new Map(); this.born = new Map();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, key TEXT UNIQUE, tg TEXT UNIQUE, nick TEXT, lv INTEGER, croc INTEGER, total REAL, ps REAL, seen INTEGER, shield INTEGER DEFAULT 0, cool INTEGER DEFAULT 0, data TEXT);
      CREATE INDEX IF NOT EXISTS top ON players(croc DESC, total DESC); CREATE INDEX IF NOT EXISTS seen ON players(seen DESC);
      CREATE TABLE IF NOT EXISTS raids(id TEXT PRIMARY KEY, a TEXT, d TEXT, need INTEGER, dneed INTEGER, ah INTEGER DEFAULT 0, dh INTEGER DEFAULT 0, ends INTEGER, live INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT, data TEXT); CREATE INDEX IF NOT EXISTS mail ON inbox(pid);`);
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }
  load(id) { const p = this.one("SELECT * FROM players WHERE id=?", id); if (p) p.S = JSON.parse(p.data); return p; }
  save(p, now) { const S = p.S; this.sql.exec("UPDATE players SET nick=?,lv=?,croc=?,total=?,ps=?,seen=?,shield=?,cool=?,data=? WHERE id=?", S.nick, R.levelOf(S), S.croc, S.total, R.perSec(S, 0), now || p.seen, p.shield, p.cool, JSON.stringify(S), p.id); }
  sockets() { const m = new Map(); for (const ws of this.state.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.id) m.set(a.id, ws); } return m; }
  send(ws, m) { try { ws && ws.send(JSON.stringify(m)); } catch (e) {} }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Сервер Кроко-взлома работает", { headers: { "content-type": "text/plain; charset=utf-8" } });
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server); server.serializeAttachment({ ip: request.headers.get("CF-Connecting-IP") || "" });
    return new Response(null, { status: 101, webSocket: client });
  }
  // не больше 25 сообщений в секунду
  busy(ws, now) { const s = this.speed.get(ws) || { at: now, n: 0 }; if (now - s.at > 1000) { s.at = now; s.n = 0; } this.speed.set(ws, s); return ++s.n > 25; }

  async webSocketMessage(ws, text) {
    const now = Date.now(); if (typeof text !== "string" || text.length > 20000 || this.busy(ws, now)) return;
    let m; try { m = JSON.parse(text); } catch (e) { return; } if (!m || typeof m !== "object") return;
    const at = ws.deserializeAttachment() || {};
    if (m.t === "hello") return at.id ? null : this.hello(ws, m, at, now);
    if (!at.id) return;
    if (m.t === "act") { const p = this.load(at.id), n = Number(m.n) || 0; if (n <= (p.S.n || 0)) return this.send(ws, { t: "ack", n: m.n, r: false, S: p.S, now });   // это уже выполняли
      const r = R.act(p.S, m.a || {}, now); p.S.n = Math.min(n, now + MIN); this.save(p, now); return this.send(ws, { t: "ack", n: m.n, r, S: p.S, now }); }
    if (m.t === "list") return this.list(ws, at.id, now);
    if (m.t === "raid") return this.raid(ws, at.id, String(m.to), now);
    if (m.t === "hit") return this.hit(at.id, now);
    if (m.t === "quit") { const r = this.one("SELECT * FROM raids WHERE live=1 AND a=?", at.id); if (r) this.finish(r, false, now); return; }
    if (m.t === "seen") this.sql.exec("DELETE FROM inbox WHERE pid=? AND id<=?", at.id, +m.id || 0);
  }

  async hello(ws, m, at, now) {
    if (!/^[\w-]{20,64}$/.test(m.key || "")) return ws.close(4000, "key");
    const key = await sha(m.key); let tg = null;
    if (m.tg) { let token = this.env.BOT_TOKEN; if (!token && this.env.VAULT) token = await (await this.env.VAULT.get(this.env.VAULT.idFromName("main")).fetch("https://vault/")).text(); tg = await telegramUser(String(m.tg), token); }
    let row = tg && this.one("SELECT id,tg,key FROM players WHERE tg=?", tg);
    if (!row) { row = this.one("SELECT id,tg,key FROM players WHERE key=?", key); if (row && tg && !row.tg) this.sql.exec("UPDATE players SET tg=? WHERE id=?", tg, row.id); else if (row && tg) return ws.close(4000, "key"); }
    if (!row) {
      const b = this.born.get(at.ip) || []; while (b.length && now - b[0] > 60 * MIN) b.shift();
      if (b.length >= 20) return ws.close(4029, "много новых игроков"); b.push(now); this.born.set(at.ip, b);
      row = { id: crypto.randomUUID().slice(0, 13), key }; const S = R.adopt(m.save, now, true);
      this.sql.exec("INSERT INTO players(id,key,tg,nick,lv,croc,total,ps,seen,data) VALUES(?,?,?,?,?,?,?,?,?,?)", row.id, key, tg, S.nick, R.levelOf(S), 0, S.total, R.perSec(S, 0), now, JSON.stringify(S));
    }
    const old = this.sockets().get(row.id); if (old && old !== ws) { old.serializeAttachment({}); try { old.close(4001, "вход с другого устройства"); } catch (e) {} }
    ws.serializeAttachment({ ...at, id: row.id });
    const p = this.load(row.id), gone = now - p.S.t, got = R.settle(p.S, now); this.save(p, now);
    this.send(ws, { t: "me", id: row.id, own: row.key === key, S: p.S, now, gone, got });
    for (const e of this.sql.exec("SELECT * FROM inbox WHERE pid=? ORDER BY id LIMIT 20", row.id).toArray()) this.send(ws, { t: "event", id: e.id, e: JSON.parse(e.data), old: true });
    const r = this.one("SELECT * FROM raids WHERE live=1 AND d=?", row.id); if (r && r.ends > now) this.alarmTo(ws, r, now);
  }

  why(me, p, now) {                                      // почему игрока сейчас нельзя взломать
    if (me.lv < MIN_LEVEL) return "взлом игроков открывается с " + MIN_LEVEL + " уровня";
    if (p.lv < MIN_LEVEL || p.lv < me.lv / 2) return "слишком слабый";
    if (p.shield > now) return "под защитой ещё " + Math.ceil((p.shield - now) / MIN) + " мин";
    if (R.on(p.S, "ghost", now)) return "режим призрака";
    if (me.cool > now) return "отдых после налёта " + Math.ceil((me.cool - now) / 1000) + " с";
    if (this.one("SELECT id FROM raids WHERE a=? AND d=? AND ends>?", me.id, p.id, now - PAIR_PAUSE)) return "недавно уже пробовал";
    if (this.one("SELECT id FROM raids WHERE live=1 AND (d=? OR a=? OR a=? OR d=?)", p.id, p.id, me.id, me.id)) return "сейчас занят";
    return "";
  }
  list(ws, id, now) {
    const me = this.load(id), on = this.sockets(), view = p => { p.S = JSON.parse(p.data); return { id: p.id, nick: p.nick, lv: p.lv, croc: p.croc, ps: p.ps, total: p.total, on: on.has(p.id), me: p.id === id }; };
    const near = this.sql.exec("SELECT * FROM players WHERE id<>? AND lv>=? ORDER BY seen DESC LIMIT 30", id, MIN_LEVEL).toArray().map(p => { const v = view(p); v.why = this.why(me, p, now); if (me.croc && p.croc) v.odds = R.crocOdds(p.croc, me.croc, R.on(p.S, "fed", now), R.on(me.S, "fed", now)); return v; });
    const top = this.sql.exec("SELECT * FROM players ORDER BY croc DESC, total DESC LIMIT 30").toArray().map(view);
    const place = this.one("SELECT COUNT(*) n FROM players WHERE croc>? OR (croc=? AND total>?)", me.croc, me.croc, me.total).n + 1;
    this.send(ws, { t: "list", near, top, place, online: on.size });
  }

  alarmTo(ws, r, now) { const a = this.load(r.a); this.send(ws, { t: "alarm", who: a.nick, lv: a.lv, need: r.dneed, done: r.dh, time: (r.ends - now) / 1000 }); }
  raid(ws, id, to, now) {
    const a = this.load(id), d = to !== id && this.load(to); if (!d) return;
    const no = this.why(a, d, now); if (no) return this.send(ws, { t: "no", text: no });
    const time = R.raidTime(a.S, now), r = { id: crypto.randomUUID(), a: id, d: to, need: R.raidNeed(a.S, d.S, now), dneed: R.defendNeed(d.S, now), ah: 0, dh: 0, ends: now + time * 1000 };
    this.sql.exec("DELETE FROM raids WHERE live=0 AND ends<?", now - PAIR_PAUSE * 2);
    this.sql.exec("INSERT INTO raids(id,a,d,need,dneed,ends) VALUES(?,?,?,?,?,?)", r.id, r.a, r.d, r.need, r.dneed, r.ends);
    a.cool = r.ends + PAUSE; this.save(a, now); this.plan();
    this.send(ws, { t: "go", who: d.nick, need: r.need, time });
    const wd = this.sockets().get(to); if (wd) this.alarmTo(wd, r, now);
  }
  hit(id, now) {
    const r = this.one("SELECT * FROM raids WHERE live=1 AND (a=? OR d=?)", id, id); if (!r || r.ends + 1500 < now) return;
    const k = "hit" + id; if (now - (this.speed.get(k) || 0) < 400) return; this.speed.set(k, now); if (this.speed.size > 3000) this.speed.clear();
    const f = r.a === id ? "ah" : "dh"; r[f]++; this.sql.exec(`UPDATE raids SET ${f}=? WHERE id=?`, r[f], r.id);
    if (r.ah >= r.need) return this.finish(r, true, now); if (r.dh >= r.dneed) return this.finish(r, false, now);
    const on = this.sockets(), m = { t: "race", a: r.ah / r.need, d: r.dh / r.dneed }; this.send(on.get(r.a), m); this.send(on.get(r.d), m);
  }
  finish(r, won, now) {
    this.sql.exec("UPDATE raids SET live=0, ends=? WHERE id=?", now, r.id);
    const a = this.load(r.a), d = this.load(r.d), A = a.S, D = d.S, on = this.sockets(); R.settle(A, now); R.settle(D, now);
    a.cool = now + PAUSE; const e = { a: A.nick, d: D.nick, won, at: now, loot: 0, al: A.croc, dl: D.croc, croc: null };
    if (won) {
      e.loot = Math.round(Math.min(D.cash * R.lootShare(D), R.incomeScale(A))); D.cash -= e.loot; R.earn(A, e.loot); A.xp += 80;
      d.shield = now + (on.has(d.id) ? SHIELD_ON : SHIELD_OFF);
    } else {
      D.xp += 50;
      if (D.croc) {                                     // крокодил защитника лезет к нападавшему
        const fight = A.croc > 0, win = !fight || Math.random() < R.crocOdds(D.croc, A.croc, R.on(D, "fed", now), R.on(A, "fed", now));
        const stash = Math.round(Math.min(A.cash * (win ? .05 : .02), R.crocPerSec(D) * 1800)); A.cash -= stash; R.earn(D, stash);
        if (fight && win) { A.croc = 0; D.eaten++; D.xp += 200; }
        e.croc = { fight, win, stash };
      }
    }
    this.save(a); this.save(d);
    for (const [p, role] of [[a, "a"], [d, "d"]]) {
      const mail = this.one("INSERT INTO inbox(pid,data) VALUES(?,?) RETURNING id", p.id, JSON.stringify({ ...e, role }));
      this.sql.exec("DELETE FROM inbox WHERE pid=? AND id<?", p.id, mail.id - 2000);
      this.send(on.get(p.id), { t: "event", id: mail.id, e: { ...e, role }, S: p.S, now });
    }
  }
  plan() { const r = this.one("SELECT MIN(ends) m FROM raids WHERE live=1"); if (r && r.m) this.state.storage.setAlarm(r.m + 1500); }
  async alarm() { const now = Date.now(); for (const r of this.sql.exec("SELECT * FROM raids WHERE live=1 AND ends+1000<?", now).toArray()) this.finish(r, false, now); this.plan(); }
  webSocketClose(ws, code) { this.speed.delete(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code, ""); } catch (e) {} }
  webSocketError(ws) { this.speed.delete(ws); }
}
