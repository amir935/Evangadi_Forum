import { creatLinkCode } from "../service/telegram.service.js"
import { handleUpdate } from "../telegram.poller.js";

export const createLinkController = async (req, res, next) => {
    try {
        const url = await creatLinkCode(req.user.id);
        res.status(200).json({
            success: true,
            data: { url },
        })
    } catch (error) {
        next(error);
    }
}

// POST /api/telegram/webhook (production only, TELEGRAM_MODE=webhook)
// Telegram calls this URL when someone writes to the bot.
export const telegramWebhookController = async (req, res) => {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

    // The URL is public, so only accept requests that carry our secret
    // (Telegram sends it because we registered it with setWebhook).
    if (!secret || req.get("X-Telegram-Bot-Api-Secret-Token") !== secret) {
        return res.sendStatus(401);
    }

    try {
        await handleUpdate(req.body);
    } catch (err) {
        console.error("[Telegram] webhook update failed:", err.message);
    }

    // Always 200, otherwise Telegram keeps re-sending the same update
    res.sendStatus(200);
}
