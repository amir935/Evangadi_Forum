import { safeExecute } from "../../../../db/config.js";
import { generateText } from "../../../rag/service/llm.service.js";
import { sendTelegramMessage } from "../../telegram/service/telegram.service.js";


// Math.max (not min): "at least 1". Math.min(1, x) would turn every value into 1.
const int = (value, fallback) => Math.max(1, Math.floor(Number(value) || fallback));


// The community gets this long to answer before the AI does
export const AI_ANSWER_WITHIN_MINUTES = 2;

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
        -- already answered by the AI → not stuck, no mentor alert
        AND NOT EXISTS (SELECT 1 FROM ai_draft_answers d WHERE d.question_id = q.question_id)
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
A student posted this question and nobody has answered it yet. Write a short, practical first answer.

Rules:
- Plain Markdown, under 250 words.
- If details are missing, say what is missing and list the most likely causes/fixes.
- Do not invent APIs or library functions. If you are unsure, say so.
- Do not introduce yourself; the page already labels this as an AI draft.

Title: ${q.title}
Details:
${q.content.slice(0, 4000)}`;
}


async function hasHumanAnswer(questionId) {
    const rows = await safeExecute("SELECT 1 FROM answers WHERE question_id = ? LIMIT 1", [questionId]);
    return rows.length > 0;
}

/** Returns false (and saves nothing) when a person answered while the AI was writing. */
async function createDraft(q) {
    const text = (await generateText(buildDraftPrompt(q))).trim();
    if (!text) throw new Error("AI returned an empty draft");
    // The community answered while the AI was writing → keep their answer only
    if (await hasHumanAnswer(q.question_id)) return false;
    await safeExecute(
        `INSERT INTO ai_draft_answers (question_id, content) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE content = VALUES(content), created_at = CURRENT_TIMESTAMP`,
        [q.question_id, text],
    );
    return true;
}

async function hasDraft(questionId) {
    const rows = await safeExecute(
        "SELECT 1 FROM ai_draft_answers WHERE question_id = ? LIMIT 1",
        [questionId],
    );
    return rows.length > 0;
}

/* ---------- shared bookkeeping for AI answers ---------- */

// Questions the AI is answering right now (so the same one isn't sent twice)
const inFlight = new Set();
// questionId → { failures, nextTryAt }: after a failure, wait 1, 2, 4 … 30 min
// before trying that question again, so one "bad" question can't block the rest.
const retryAfter = new Map();

const isDue = (questionId) => (retryAfter.get(questionId)?.nextTryAt ?? 0) <= Date.now();

function noteFailure(questionId) {
    const failures = (retryAfter.get(questionId)?.failures ?? 0) + 1;
    const waitMinutes = Math.min(2 ** (failures - 1), 30);
    retryAfter.set(questionId, { failures, nextTryAt: Date.now() + waitMinutes * 60_000 });
}

/** Writes the AI answer for one question. Returns true on success; never throws. */
async function writeAiAnswer(q) {
    if (inFlight.has(q.question_id)) return false;
    inFlight.add(q.question_id);
    try {
        const saved = await createDraft(q);
        retryAfter.delete(q.question_id);
        return saved;
    } catch (err) {
        noteFailure(q.question_id);
        console.error("[AI answer] failed for question", q.question_id, err.message);
        return false;
    } finally {
        inFlight.delete(q.question_id);
    }
}

/**
 * Writes the AI answer for one question, but only if nobody from the community
 * has answered it. With refresh = true an existing AI answer is rewritten
 * (used after the question was edited); otherwise an existing one is kept.
 * Runs in the background: errors are logged, never thrown to the request.
 */
export async function answerQuestionWithAI(questionId, { refresh = false } = {}) {
    if (process.env.AI_AUTO_ANSWER_ENABLED === "false") return;
    try {
        const rows = await safeExecute(
            "SELECT question_id, title, content FROM questions WHERE question_id = ?",
            [questionId],
        );
        if (!rows.length) return; // deleted meanwhile
        if (await hasHumanAnswer(questionId)) return; // the community answered → no AI answer
        const draftExists = await hasDraft(questionId);
        if (!refresh && draftExists) return; // already answered by the AI
        if (refresh && !draftExists) return; // nothing to rewrite; the 2-minute rule handles it
        await writeAiAnswer(rows[0]);
    } catch (err) {
        console.error("[AI answer] failed for question", questionId, err.message);
    }
}

/**
 * Called right after a question is posted: give the community 2 minutes.
 * If nobody answered by then, the AI answers. (The every-minute catch-up
 * below is the backup if the server restarted or was asleep meanwhile.)
 */
export function scheduleAiAnswer(questionId) {
    if (process.env.AI_AUTO_ANSWER_ENABLED === "false") return;
    setTimeout(() => answerQuestionWithAI(questionId), AI_ANSWER_WITHIN_MINUTES * 60_000).unref();
}

/**
 * Called when someone opens a question that still has no answer at all.
 * The shared host puts the app to sleep when nobody visits, which pauses the
 * timers; a page visit wakes it, so we try right then — but only once the
 * question has waited its 2 minutes for the community.
 * (ageSeconds comes from MySQL, so the server's and the DB's clocks can't disagree.)
 */
export function ensureAiAnswer(questionId, ageSeconds) {
    if (process.env.AI_AUTO_ANSWER_ENABLED === "false") return;
    if (ageSeconds < AI_ANSWER_WITHIN_MINUTES * 60) return;
    if (inFlight.has(questionId) || !isDue(questionId)) return;
    answerQuestionWithAI(questionId); // background, never awaited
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

            // Normally the AI answered after 2 minutes; only write one now if
            // that failed (e.g. the AI was down then).
            let draftPosted = await hasDraft(q.question_id);
            if (!draftPosted) {
                try {
                    draftPosted = await createDraft(q); // false if a person answered meanwhile
                } catch (err) {
                    console.error("[Stuck] AI draft failed for", q.question_id, err.message);
                }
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


/* ------------------------------------------------------------------ */
/* "Every question gets an answer within 2 minutes"                   */
/* ------------------------------------------------------------------ */

// The AI normally answers ~10 s after a question is posted. If that failed
// (AI busy/down), this catch-up gives it another try once the question has
// waited 2 minutes. It also slowly answers older questions that never got
// any answer (3 per minute, oldest first).
const CATCH_UP_BATCH = 3;
let catchingUp = false;

export async function answerWaitingQuestions() {
    if (catchingUp || process.env.AI_AUTO_ANSWER_ENABLED === "false") return;
    catchingUp = true;
    try {
        // Take a few more than we need, then skip the ones that failed recently
        // (they wait their turn), so other questions still get answered.
        const candidates = await safeExecute(
            `SELECT q.question_id, q.title, q.content
               FROM questions q
              WHERE q.created_at <= NOW() - INTERVAL ${AI_ANSWER_WITHIN_MINUTES} MINUTE
                AND NOT EXISTS (SELECT 1 FROM ai_draft_answers d WHERE d.question_id = q.question_id)
                AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)
              ORDER BY q.created_at ASC
              LIMIT 50`,
            [],
        );
        const due = candidates
            .filter((q) => isDue(q.question_id) && !inFlight.has(q.question_id))
            .slice(0, CATCH_UP_BATCH);
        for (const q of due) {
            if (await writeAiAnswer(q)) {
                console.log("[AI answer] caught up on question", q.question_id);
            }
        }
    } catch (err) {
        console.error("[AI answer] catch-up check failed:", err.message);
    } finally {
        catchingUp = false;
    }
}

/** Runs answerWaitingQuestions every minute (on unless AI_AUTO_ANSWER_ENABLED=false). */
export function startAiAnswerCatchUp() {
    if (process.env.AI_AUTO_ANSWER_ENABLED === "false") return;
    setTimeout(answerWaitingQuestions, 20_000);
    setInterval(answerWaitingQuestions, 60_000).unref();
    console.log(`[AI answer] Every question gets an AI answer within ${AI_ANSWER_WITHIN_MINUTES} min`);
}

export function startStuckDetector() {
    if (process.env.STUCK_DETECTOR_ENABLED === "false") return;
    setTimeout(runStuckCheck, 30_000); // first check shortly after boot
    setInterval(runStuckCheck, CHECK_EVERY_MINUTES * 60_000).unref();
    console.log(
        `[Stuck] Detector on: after ${STUCK_AFTER_MINUTES} min, checking every ${CHECK_EVERY_MINUTES} min`,
    );
}