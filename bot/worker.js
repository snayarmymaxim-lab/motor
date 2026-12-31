// Бот @Crocoflowerbot для Cloudflare Workers.
// Пишешь в личном чате ".крокодил" или ".цветок" - вместо команды появляется кнопка "Открыть".
// Переписку бот не сохраняет. Токен сюда НЕ вставлять: он хранится в секрете BOT_TOKEN.

const SITE = "https://snayarmymaxim-lab.github.io/motor";
const COMMANDS = {
  ".крокодил": { text: "🐊 Для тебя крокодил", url: SITE + "/croco/" },
  ".цветок": { text: "🌹 Для тебя цветок", url: SITE + "/flower/" },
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

// сообщение из твоего личного чата с другим человеком
async function onChatMessage(env, msg) {
  const command = COMMANDS[(msg.text || "").trim().toLowerCase()];
  const sentByMe = msg.from && msg.from.id !== msg.chat.id;
  if (!command || !sentByMe) return;
  const message = {
    business_connection_id: msg.business_connection_id,
    chat_id: msg.chat.id,
    text: command.text,
    reply_markup: { inline_keyboard: [[{ text: "Открыть", url: command.url }]] },
  };
  const edited = await telegram(env, "editMessageText", { ...message, message_id: msg.message_id });
  if (!edited.ok) await telegram(env, "sendMessage", message);
}

// сообщение самому боту
async function onBotMessage(env, msg) {
  if (msg.chat.type !== "private") return;
  await telegram(env, "sendMessage", {
    chat_id: msg.chat.id,
    text: "Привет! Выбирай, что открыть:",
    reply_markup: { inline_keyboard: [
      [{ text: "🌹 Цветок", web_app: { url: SITE + "/flower/" } }],
      [{ text: "🐊 Крокодил", web_app: { url: SITE + "/croco/" } }],
    ] },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.BOT_TOKEN) return new Response("Не добавлен секрет BOT_TOKEN");
    const secret = await secretFor(env.BOT_TOKEN);

    // достаточно один раз открыть адрес бота в браузере, и он подключится к Telegram
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/setup")) {
      const result = await telegram(env, "setWebhook", {
        url: url.origin + "/hook",
        secret_token: secret,
        allowed_updates: ["message", "business_message"],
      });
      return new Response(result.ok ? "Готово, бот подключён!" : "Ошибка: " + result.description);
    }

    if (url.pathname === "/hook" && request.method === "POST") {
      if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== secret) {
        return new Response("Нет доступа", { status: 403 });
      }
      const update = await request.json();
      if (update.business_message) await onChatMessage(env, update.business_message);
      else if (update.message) await onBotMessage(env, update.message);
      return new Response("ok");
    }
    return new Response("Бот работает");
  },
};
