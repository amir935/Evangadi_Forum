import { safeExecute } from "../../../../db/config.js";
import { generateText } from "../../../rag/service/llm.service.js";
import { sendTelegramMessage } from "../../telegram/service/telegram.service.js";


// Math.max (not min): "at least 1". Math.min(1, x) would turn every value into 1.
const int = (value, fallback) => Math.max(1, Math.floor(Number(value) || fallback));


export const STUCK_AFTER_MINUTES = int(process.env.STUCK_AFTER_MINUTES, 3);
const CHECK_EVERY_MINUTES = int(process.env.STUCK_CHECK_EVERY_MINUTES, 3);

export const MAX_AGE_HOURS = int(process.env.STUCK_MAX_AGE_HOURS, 72);
const BATCH_SIZE = 5;

const SETTING_KEY = "stuck_detector_enabled";

/**
 * On/off switch an admin can flip in the admin console (saved in app_settings).
 * With no saved value it follows STUCK_DETECTOR_ENABLED (on unless "false").
 */
export async function isStuckDetectorEnabled() {
    const rows = await safeExecute(
        "SELECT setting_value FROM app_settings WHERE setting_key = ?",
        [SETTING_KEY],
    );
    if (rows.length) return rows[0].setting_value === "true";
    return process.env.STUCK_DETECTOR_ENABLED !== "false";
}

export async function setStuckDetectorEnabled(enabled) {
    await safeExecute(
        `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [SETTING_KEY, enabled ? "true" : "false"],
    );
}

function findStuckQuestions() {
    return safeExecute(
        `SELECT q.question_id, q.question_hash, q.title, q.content
       FROM questions q
      WHERE q.stuck_alerted_at IS NULL
        AND q.stuck_dismissed_at IS NULL
        AND q.created_at <= NOW() - INTERVAL ${STUCK_AFTER_MINUTES} MINUTE
        AND q.created_at >= NOW() - INTERVAL ${MAX_AGE_HOURS} HOUR
        AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)
      ORDER BY q.created_at ASC
      LIMIT ${BATCH_SIZE}`,
        [],
    );
}

async function claimQuestion(questionId) {
    const result = await safeExecute(
        `UPDATE questions SET stuck_alerted_at = NOW()
      WHERE question_id = ? AND stuck_alerted_at IS NULL`,
        [questionId],
    );
    return result.affectedRows === 1;
}

function buildDraftPrompt(q) {
    return `You are a teaching assistant on Evangadi, a coding bootcamp forum.
A student's question has had no reply for a while. Write a short, practical first answer.

Rules:
- Plain Markdown, under 250 words.
- If details are missing, say what is missing and list the most likely causes/fixes.
- Do not invent APIs or library functions. If you are unsure, say so.
- Do not introduce yourself; the page already labels this as an AI draft.

Title: ${q.title}
Details:
${q.content.slice(0, 4000)}`;
}


async function createDraft(q) {
    const text = (await generateText(buildDraftPrompt(q))).trim();
    if (!text) throw new Error("AI returned an empty draft");
    await safeExecute(
        `INSERT INTO ai_draft_answers (question_id, content) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE content = VALUES(content)`,
        [q.question_id, text],
    );
}


async function alertMentors(q, draftPosted) {
    const mentors = await safeExecute(
        `SELECT telegram_chat_id FROM users
      WHERE is_mentor = 1 AND telegram_chat_id IS NOT NULL`,
        [],
    );
    if (mentors.length === 0) {
        console.warn("[Stuck] No mentors with Telegram linked; nobody alerted.");
        return;
    }

    const link = `${(process.env.FRONTEND_URL || "").replace(/\/$/, "")}/questions/${q.question_hash}`;
    const text =
        `🆘 Unanswered for ${STUCK_AFTER_MINUTES}+ minutes:\n"${q.title}"\n\n` +
        (draftPosted
            ? "🤖 An AI draft answer was posted. Please check it and add a real answer."
            : "⚠️ The AI draft failed, so this question still has no answer at all.") +
        `\n\n${link}`;

    const results = await Promise.allSettled(
        mentors.map((m) => sendTelegramMessage(m.telegram_chat_id, text)),
    );
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) console.warn(`[Stuck] ${failed}/${mentors.length} mentor alerts failed`);
}

let running = false; // true while a check is in progress

export async function runStuckCheck() {
    if (running) return; // previous run still busy with slow AI calls
    running = true;
    try {
        if (!(await isStuckDetectorEnabled())) return; // switched off in the admin console
        const questions = await findStuckQuestions();
        for (const q of questions) {
            if (!(await claimQuestion(q.question_id))) continue;

            let draftPosted = false;
            try {
                await createDraft(q);
                draftPosted = true;
            } catch (err) {
                console.error("[Stuck] AI draft failed for", q.question_id, err.message);
            }

            try {
                await alertMentors(q, draftPosted);
            } catch (err) {
                console.error("[Stuck] Telegram alert failed for", q.question_id, err.message);
            }
        }
    } catch (err) {
        console.error("[Stuck] check failed:", err.message);
    } finally {
        running = false;
    }
}


export function startStuckDetector() {
    if (process.env.STUCK_DETECTOR_ENABLED === "false") return;
    setTimeout(runStuckCheck, 30_000); // first check shortly after boot
    setInterval(runStuckCheck, CHECK_EVERY_MINUTES * 60_000).unref();
    console.log(
        `[Stuck] Detector on: after ${STUCK_AFTER_MINUTES} min, checking every ${CHECK_EVERY_MINUTES} min`,
    );
}