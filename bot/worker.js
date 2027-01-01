// Бот @Crocoflowerbot для Cloudflare Workers.
// Пишешь в личном чате ".крокодил", ".цветок", ".нг", ".букет" или ".взлом" - бот присылает кнопку "Открыть" и убирает команду.
// Переписку бот не сохраняет. Токен сюда НЕ вставлять: его вводят на странице
// самого бота, и он хранится в закрытом хранилище Cloudflare (или в секрете BOT_TOKEN).

export { Arena } from "./arena.js";   // игра по сети

const SITE = "https://snayarmymaxim-lab.github.io/motor";
const BOT_NAME = "Crocoflowerbot";     // примем токен только от этого бота
const COMMANDS = {
  ".крокодил": { text: "🐊 Для тебя крокодил", url: SITE + "/croco/" },
  ".цветок": { text: "🌹 Для тебя цветок", url: SITE + "/flower/" },
  ".букет": { text: "💐 Для тебя букет", url: SITE + "/buket/" },
  ".взлом": { text: "💻 Кроко-взлом: попробуй взломать сервер", url: SITE + "/hack/" },
  ".нг": { // до полуночи по Киеву "С наступающим", после - "С Новым годом"
    get text() {
      const month = new Date().toLocaleString("en-US", { timeZone: "Europe/Kyiv", month: "numeric" });
      return month === "12" ? "🎄 С наступающим!" : "🎆 С Новым годом!";
    },
    url: SITE + "/ny/",
  },
};

async function telegram(env, method, data) {
  const answer = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await answer.json();
  if (!result.ok) console.log(method, result.description);
  return result;
}

// пароль, по которому бот узнаёт, что запрос пришёл именно от Telegram
async function secretFor(token) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("webhook:" + token));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}

const findCommand = msg => COMMANDS[(msg.text || "").trim().toLowerCase()];
const withButton = command => ({
  text: command.text,
  reply_markup: { inline_keyboard: [[{ text: "Открыть", url: command.url }]] },
});

// сообщение из твоего личного чата с другим человеком
async function onChatMessage(env, msg) {
  const command = findCommand(msg);
  const sentByMe = msg.from && msg.from.id !== msg.chat.id;
  if (!command || !sentByMe) return;
  const sent = await telegram(env, "sendMessage", {
    business_connection_id: msg.business_connection_id,
    chat_id: msg.chat.id,
    ...withButton(command),
  });
  // кнопка ушла - убираем саму команду (только это одно сообщение)
  if (sent.ok) await telegram(env, "deleteBusinessMessages", {
    business_connection_id: msg.business_connection_id,
    message_ids: [msg.message_id],
  });
}

// сообщение самому боту
async function onBotMessage(env, msg) {
  if (msg.chat.type !== "private") return;
  const command = findCommand(msg);
  if (command) return telegram(env, "sendMessage", { chat_id: msg.chat.id, ...withButton(command) });
  await telegram(env, "sendMessage", {
    chat_id: msg.chat.id,
    text: "Привет! Выбирай, что открыть:",
    reply_markup: { inline_keyboard: [
      [{ text: "🌹 Цветок", web_app: { url: SITE + "/flower/" } }],
      [{ text: "💐 Букет", web_app: { url: SITE + "/buket/" } }],
      [{ text: "🐊 Крокодил", web_app: { url: SITE + "/croco/" } }],
      [{ text: "🎄 Новый год", web_app: { url: SITE + "/ny/" } }],
      [{ text: "💻 Кроко-взлом", web_app: { url: SITE + "/hack/" } }],
    ] },
  });
}

function page(text, form = false, status = 200) {
  const html = `<!DOCTYPE html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${BOT_NAME}</title>
<style>body{font:17px/1.5 -apple-system,Roboto,Arial,sans-serif;background:#0b0f0c;color:#eef5ee;margin:0;padding:48px 20px;max-width:440px}
input,button{box-sizing:border-box;width:100%;padding:15px;border-radius:12px;font-size:17px;border:1px solid #37443a;background:#151c17;color:#fff}
button{margin-top:12px;border:0;background:#2fae55;font-weight:600}</style>
<p>${text}</p>${form ? `<form method="post" action="/token"><input type="password" name="token" aria-label="Токен бота"
placeholder="Токен от BotFather" autocomplete="off" required><button>Подключить бота</button></form>` : ""}</html>`;
  return new Response(html, { status, headers: {
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  } });
}

async function connect(env, origin) {
  return telegram(env, "setWebhook", {
    url: origin + "/hook",
    secret_token: await secretFor(env.BOT_TOKEN),
    allowed_updates: ["message", "business_message"],
  });
}

const DONE = `Готово, бот подключён! 🐊<br><br>Напиши @${BOT_NAME} «привет»: он ответит двумя кнопками.`;
const ASK = `Вставь сюда токен бота @${BOT_NAME} и нажми кнопку.`;

// закрытое хранилище токена: снаружи к нему не попасть, пользуется только сам бот
export class Vault {
  constructor(state) { this.storage = state.storage; }
  async fetch(request) {
    if (request.method === "PUT") await this.storage.put("token", await request.text());
    return new Response(await this.storage.get("token") || "");
  }
}
const vault = bindings => bindings.VAULT.get(bindings.VAULT.idFromName("main"));

export default {
  async fetch(request, bindings) {
    const url = new URL(request.url);
    if (url.pathname === "/game") return bindings.ARENA.get(bindings.ARENA.idFromName("main")).fetch(request);
    const token = bindings.BOT_TOKEN || await (await vault(bindings).fetch("https://vault/")).text();
    const env = { BOT_TOKEN: token };

    if (url.pathname === "/hook" && request.method === "POST") {
      if (!token || request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== await secretFor(token)) {
        return new Response("Нет доступа", { status: 403 });
      }
      const update = await request.json();
      if (update.business_message) await onChatMessage(env, update.business_message);
      else if (update.message) await onBotMessage(env, update.message);
      return new Response("ok");
    }

    if (url.pathname === "/token" && request.method === "POST") {
      const fresh = String((await request.formData()).get("token") || "").trim();
      if (!/^\d+:[\w-]{30,}$/.test(fresh)) return page("Это не похоже на токен. Скопируй его целиком. " + ASK, true, 400);
      const me = await telegram({ BOT_TOKEN: fresh }, "getMe", {});
      if (!me.ok) return page("Telegram не принял этот токен. " + ASK, true, 400);
      if (me.result.username.toLowerCase() !== BOT_NAME.toLowerCase()) return page("Это токен другого бота. " + ASK, true, 400);
      await vault(bindings).fetch("https://vault/", { method: "PUT", body: fresh });
      const result = await connect({ BOT_TOKEN: fresh }, url.origin);
      return result.ok ? page(DONE) : page("Токен сохранён, но Telegram ответил ошибкой. Открой страницу ещё раз.", false, 502);
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/token")) {
      if (!token) return page(ASK, true);
      const result = await connect(env, url.origin);
      return result.ok ? page(DONE) : page("Старый токен не работает. " + ASK, true);
    }
    return new Response("Не найдено", { status: 404 });
  },
};
