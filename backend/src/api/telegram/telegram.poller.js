import { sendTelegramMessage, linkChatWithCode } from "./service/telegram.service.js";

const TELEGRAM_API = "https://api.telegram.org";

let offset = 0;
let running = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


async function getUpdates() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const url =
        `${TELEGRAM_API}/bot${token}/getUpdates` +
        `?offset=${offset}&timeout=25&allowed_updates=["message"]`;

    const res = await fetch(url, { signal: AbortSignal.timeout(35000) });
    const data = await res.json();

    if (!data.ok) throw new Error(`Telegram error: ${data.description}`);
    return data.result;
}

// Used by both polling (local) and the webhook (production)
export async function handleUpdate(update) {
    const message = update?.message;
    if (!message?.text) return;


    const chatId = message.chat.id;

    const [command, code] = message.text.trim().split(/\s+/);

    if (command !== "/start") return; // ignore normal chat messages

    if (!code) {
        await sendTelegramMessage(
            chatId,
            "👋 To get notifications, click \"Connect Telegram\" on the Evangadi Forum website.",
        );
        return;
    }


    const userId = await linkChatWithCode(code, chatId);

    if (userId) {
        await sendTelegramMessage(
            chatId,
            "✅ Connected! You will get a message here when someone answers your questions.",
        );
    } else {
        await sendTelegramMessage(
            chatId,
            "❌ This link is invalid or has expired. Please click \"Connect Telegram\" on the forum again.",
        );
    }
}


async function pollLoop() {
    while (running) {
        try {
            const updates = await getUpdates();

            for (const update of updates) {
                offset = update.update_id + 1; 
                try {
                    await handleUpdate(update);
                } catch (err) {
                    console.error("[Telegram] failed to handle update:", err.message);
                }
            }
        } catch (err) {
            console.error("[Telegram] polling failed:", err.message);
            await sleep(5000); 
        }
    }
}

export function startTelegramPolling() {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
        console.warn("[Telegram] TELEGRAM_BOT_TOKEN is not set, so the bot is off");
        return;
    }
    // On shared hosting (cPanel) background loops get stopped, so production
    // uses a webhook instead: Telegram calls POST /api/telegram/webhook.
    if (process.env.TELEGRAM_MODE === "webhook") {
        console.log("[Telegram] webhook mode: polling is off");
        return;
    }
    if (running) return;

    running = true;
    pollLoop();
    console.log("[Telegram] bot is listening for /start messages");
}