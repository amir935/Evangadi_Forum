import crypto from "node:crypto";
import { safeExecute } from "../../../../db/config.js";

const TELEGRAM_API = "https://api.telegram.org";

export async function sendTelegramMessage(chatId, text) {
    const token = process.env.TELEGRAM_BOT_TOKEN

    if (!token) {
        throw new Error("TELEGRAM_BOT_TOKEN is not set")
    }

    const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: AbortSignal.timeout(10000),
    })

    const data = await res.json();

    if (!data.ok) {
        throw new Error(`Telegram error: ${data.description}`)
    }

    return data.result


}

export async function creatLinkCode(userId) {
    const code = crypto.randomBytes(8).toString("hex");

    await safeExecute(
        "DELETE FROM telegram_link_codes WHERE user_id = ?",
        [userId],
    )

    await safeExecute(
        `INSERT INTO telegram_link_codes (code, user_id, expires_at)
         VALUES (?, ?, NOW() + INTERVAL 15 MINUTE)`,
        [code, userId],
    )


    return `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${code}`;

}


//connect a Telegram chat to a forum user, using a link code
export async function linkChatWithCode(code, chatId) {
    const rows = await safeExecute(
        `SELECT user_id FROM telegram_link_codes
         WHERE code = ? AND expires_at > NOW()`,
        [code],
    );

    if (rows.length === 0) return null;
    const userId = rows[0].user_id;
    await safeExecute(
        "UPDATE users SET telegram_chat_id = NULL WHERE telegram_chat_id = ?",
        [chatId],
    );

    await safeExecute(
        "UPDATE users SET telegram_chat_id = ? WHERE user_id = ?",
        [chatId, userId],
    );

    await safeExecute("DELETE FROM telegram_link_codes WHERE code = ?", [code]);

    return userId;
}

export async function notifyNewAnswer({ questionId, answererName, answerContent }) {
    const rows = await safeExecute(
        `SELECT q.title, u.telegram_chat_id
         FROM questions q
         JOIN users u ON u.user_id = q.user_id
         WHERE q.question_id = ?`,
        [questionId],
    );

    const row = rows[0];

    if (!row || !row.telegram_chat_id) return;

    const preview =
        answerContent.length > 200 ? answerContent.slice(0, 200) + "…" : answerContent;
    const text =
        `💬 ${answererName} answered your question:\n` +
        `"${row.title}"\n\n` +
        `${preview}`;
    await sendTelegramMessage(row.telegram_chat_id, text);
}


export async function notifyNewQuestion({ askerId, askerName, title }) {
    const rows = await safeExecute(
        `SELECT telegram_chat_id FROM users
         WHERE telegram_chat_id IS NOT NULL AND user_id <> ?`,
        [askerId],
    );

    if (rows.length === 0) return;

    const text = `❓ New question from ${askerName}:\n"${title}"\n\nCan you help? Open Evangadi Forum to answer.`;

    const results = await Promise.allSettled(
        rows.map((row) => sendTelegramMessage(row.telegram_chat_id, text)),
    );

    const failed = results.filter((r) => r.status === "rejected").length;

    if (failed > 0) {
        console.warn(`[Telegram] ${failed} of ${rows.length} new-question messages failed`);
    }
}
