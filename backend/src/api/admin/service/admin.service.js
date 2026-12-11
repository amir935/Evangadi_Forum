import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";
import {
  sendTelegramMessage,
  notifyNewAnswer,
} from "../../telegram/service/telegram.service.js";
import {
  STUCK_AFTER_MINUTES,
  isStuckDetectorEnabled,
  setStuckDetectorEnabled,
} from "../../questions/service/stuckDetector.service.js";
import { deleteDocumentService } from "../../../rag/service/rag.service.js";
import {
  getProviderStats,
  getRecentEvents,
  getUptimeSeconds,
} from "../../../utils/activity-log.js";

const PAGE_SIZE = 10;

// page "3" → 3; anything invalid → 1. Used to build LIMIT/OFFSET safely.
const toPage = (value) => Math.max(1, Math.floor(Number(value) || 1));

// Telegram is a bonus: a failed message must never break the admin action.
const notifyQuietly = (chatId, text) => {
  if (!chatId) return;
  sendTelegramMessage(chatId, text).catch((err) =>
    console.warn("[Admin] Telegram notice failed:", err.message),
  );
};

/* ------------------------------------------------------------------ */
/* Overview                                                           */
/* ------------------------------------------------------------------ */

export async function getOverviewService() {
  const [totals] = await safeExecute(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL 7 DAY) AS usersThisWeek,
       (SELECT COUNT(*) FROM questions) AS questions,
       (SELECT COUNT(*) FROM questions WHERE created_at >= NOW() - INTERVAL 7 DAY) AS questionsThisWeek,
       (SELECT COUNT(*) FROM answers) AS answers,
       (SELECT COUNT(*) FROM answers WHERE created_at >= NOW() - INTERVAL 7 DAY) AS answersThisWeek,
       (SELECT COUNT(*) FROM questions q
          WHERE NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)) AS unanswered,
       (SELECT COUNT(*) FROM questions q
          WHERE q.created_at >= CURDATE()
            AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)) AS unansweredToday`,
    [],
  );

  const needsAttention = await listStuckRows(5);

  // Questions per day for the last 7 days (days with 0 questions are filled in below)
  const perDay = await safeExecute(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS count
       FROM questions
      WHERE created_at >= CURDATE() - INTERVAL 6 DAY
      GROUP BY day`,
    [],
  );
  const counts = Object.fromEntries(perDay.map((r) => [r.day, Number(r.count)]));
  const activity = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    activity.push({ day, count: counts[day] ?? 0 });
  }

  const recentSignups = await safeExecute(
    `SELECT user_id, first_name, last_name, email, created_at
       FROM users ORDER BY created_at DESC, user_id DESC LIMIT 5`,
    [],
  );

  return {
    stats: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Number(v)])),
    stuckAfterMinutes: STUCK_AFTER_MINUTES,
    needsAttention,
    activity,
    recentSignups: recentSignups.map((u) => ({
      id: u.user_id,
      firstName: u.first_name,
      lastName: u.last_name,
      email: u.email,
      createdAt: u.created_at,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Users                                                              */
/* ------------------------------------------------------------------ */

export async function listUsersService({ search, filter, page }) {
  const where = [];
  const params = [];

  if (search) {
    where.push(
      "(u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)",
    );
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (filter === "mentors") where.push("u.is_mentor = 1");
  if (filter === "telegram") where.push("u.telegram_chat_id IS NOT NULL");

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const current = toPage(page);

  const [{ total }] = await safeExecute(
    `SELECT COUNT(*) AS total FROM users u ${whereSql}`,
    params,
  );

  const rows = await safeExecute(
    `SELECT u.user_id, u.first_name, u.last_name, u.email, u.created_at,
            u.is_mentor, u.is_admin, u.telegram_chat_id IS NOT NULL AS telegram,
            (SELECT COUNT(*) FROM questions q WHERE q.user_id = u.user_id) AS questions,
            (SELECT COUNT(*) FROM answers a WHERE a.user_id = u.user_id) AS answers
       FROM users u
       ${whereSql}
      ORDER BY u.created_at DESC, u.user_id DESC
      LIMIT ${PAGE_SIZE} OFFSET ${(current - 1) * PAGE_SIZE}`,
    params,
  );

  return {
    users: rows.map((u) => ({
      id: u.user_id,
      firstName: u.first_name,
      lastName: u.last_name,
      email: u.email,
      createdAt: u.created_at,
      isMentor: Boolean(u.is_mentor),
      isAdmin: Boolean(u.is_admin),
      telegramConnected: Boolean(u.telegram),
      questions: Number(u.questions),
      answers: Number(u.answers),
    })),
    total: Number(total),
    page: current,
    pageSize: PAGE_SIZE,
  };
}

export async function setMentorService({ userId, isMentor }) {
  const result = await safeExecute("UPDATE users SET is_mentor = ? WHERE user_id = ?", [
    isMentor ? 1 : 0,
    userId,
  ]);
  if (result.affectedRows === 0) throw new NotFoundError("User not found");
  return { id: userId, isMentor };
}

/* ------------------------------------------------------------------ */
/* Moderation                                                         */
/* ------------------------------------------------------------------ */

export async function listModerationService({ type, page }) {
  const current = toPage(page);
  const offset = (current - 1) * PAGE_SIZE;

  if (type === "answers") {
    const [{ total }] = await safeExecute("SELECT COUNT(*) AS total FROM answers", []);
    const rows = await safeExecute(
      `SELECT a.answer_id, a.content, a.created_at,
              q.title AS question_title, q.question_hash,
              u.first_name, u.last_name
         FROM answers a
         JOIN questions q ON q.question_id = a.question_id
         JOIN users u ON u.user_id = a.user_id
        ORDER BY a.created_at DESC, a.answer_id DESC
        LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
      [],
    );
    return {
      items: rows.map((r) => ({
        id: r.answer_id,
        preview: r.content.slice(0, 220),
        questionTitle: r.question_title,
        questionHash: r.question_hash,
        author: `${r.first_name} ${r.last_name}`,
        createdAt: r.created_at,
      })),
      total: Number(total),
      page: current,
      pageSize: PAGE_SIZE,
    };
  }

  const [{ total }] = await safeExecute("SELECT COUNT(*) AS total FROM questions", []);
  const rows = await safeExecute(
    `SELECT q.question_hash, q.title, q.created_at, u.first_name, u.last_name,
            (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) AS replies
       FROM questions q
       JOIN users u ON u.user_id = q.user_id
      ORDER BY q.created_at DESC, q.question_id DESC
      LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    [],
  );
  return {
    items: rows.map((r) => ({
      id: r.question_hash,
      title: r.title,
      author: `${r.first_name} ${r.last_name}`,
      createdAt: r.created_at,
      replies: Number(r.replies),
    })),
    total: Number(total),
    page: current,
    pageSize: PAGE_SIZE,
  };
}

export async function removeQuestionService({ questionHash, reason }) {
  const rows = await safeExecute(
    `SELECT q.question_id, q.title, u.telegram_chat_id
       FROM questions q JOIN users u ON u.user_id = q.user_id
      WHERE q.question_hash = ?`,
    [questionHash],
  );
  if (!rows.length) throw new NotFoundError("Question not found");
  const q = rows[0];

  // answers, drafts and vectors are removed by ON DELETE CASCADE
  await safeExecute("DELETE FROM questions WHERE question_id = ?", [q.question_id]);

  notifyQuietly(
    q.telegram_chat_id,
    `🛡️ Your question was removed by an admin:\n"${q.title}"\n\nReason: ${reason}`,
  );
  return { id: questionHash };
}

export async function removeAnswerService({ answerId, reason }) {
  const rows = await safeExecute(
    `SELECT a.answer_id, q.title, u.telegram_chat_id
       FROM answers a
       JOIN questions q ON q.question_id = a.question_id
       JOIN users u ON u.user_id = a.user_id
      WHERE a.answer_id = ?`,
    [answerId],
  );
  if (!rows.length) throw new NotFoundError("Answer not found");
  const a = rows[0];

  await safeExecute("DELETE FROM answers WHERE answer_id = ?", [answerId]);

  notifyQuietly(
    a.telegram_chat_id,
    `🛡️ Your answer on "${a.title}" was removed by an admin.\n\nReason: ${reason}`,
  );
  return { id: answerId };
}

/* ------------------------------------------------------------------ */
/* Stuck questions                                                    */
/* ------------------------------------------------------------------ */

// Unanswered, not dismissed, and older than the "stuck" threshold
async function listStuckRows(limit) {
  const rows = await safeExecute(
    `SELECT q.question_id, q.question_hash, q.title, q.created_at,
            TIMESTAMPDIFF(MINUTE, q.created_at, NOW()) AS waiting_minutes,
            u.first_name, u.last_name,
            d.content AS draft
       FROM questions q
       JOIN users u ON u.user_id = q.user_id
       LEFT JOIN ai_draft_answers d ON d.question_id = q.question_id
      WHERE q.stuck_dismissed_at IS NULL
        AND q.created_at <= NOW() - INTERVAL ${STUCK_AFTER_MINUTES} MINUTE
        AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)
      ORDER BY q.created_at DESC
      LIMIT ${limit}`,
    [],
  );
  return rows.map((r) => ({
    id: r.question_hash,
    title: r.title,
    author: `${r.first_name} ${r.last_name}`,
    createdAt: r.created_at,
    waitingMinutes: Number(r.waiting_minutes),
    draft: r.draft ?? null,
  }));
}

export async function listStuckService() {
  const [{ mentors }] = await safeExecute(
    "SELECT COUNT(*) AS mentors FROM users WHERE is_mentor = 1 AND telegram_chat_id IS NOT NULL",
    [],
  );
  return {
    detectorEnabled: await isStuckDetectorEnabled(),
    stuckAfterMinutes: STUCK_AFTER_MINUTES,
    mentorsReachable: Number(mentors),
    questions: await listStuckRows(50),
  };
}

export async function postDraftAnswerService({ questionHash, content, admin }) {
  const rows = await safeExecute(
    "SELECT question_id FROM questions WHERE question_hash = ?",
    [questionHash],
  );
  if (!rows.length) throw new NotFoundError("Question not found");
  const questionId = rows[0].question_id;

  const result = await safeExecute(
    "INSERT INTO answers (question_id, user_id, content) VALUES (?, ?, ?)",
    [questionId, admin.id, content.trim()],
  );
  // the draft has become a real answer
  await safeExecute("DELETE FROM ai_draft_answers WHERE question_id = ?", [questionId]);

  notifyNewAnswer({
    questionId,
    answererName: `${admin.firstName} ${admin.lastName}`,
    answerContent: content.trim(),
  }).catch((err) => console.warn("[Admin] answer notification failed:", err.message));

  return { answerId: result.insertId };
}

export async function dismissStuckService({ questionHash }) {
  const result = await safeExecute(
    "UPDATE questions SET stuck_dismissed_at = NOW() WHERE question_hash = ?",
    [questionHash],
  );
  if (result.affectedRows === 0) throw new NotFoundError("Question not found");
  return { id: questionHash };
}

export async function setStuckDetectorService({ enabled }) {
  await setStuckDetectorEnabled(enabled);
  return { detectorEnabled: enabled };
}

/* ------------------------------------------------------------------ */
/* Knowledge base (RAG documents of every user)                       */
/* ------------------------------------------------------------------ */

export async function listDocumentsService() {
  const rows = await safeExecute(
    `SELECT d.document_id, d.title, d.status, d.error_message, d.byte_size, d.created_at,
            u.first_name, u.last_name,
            (SELECT COUNT(*) FROM document_chunks c WHERE c.document_id = d.document_id) AS chunks,
            (SELECT MAX(c.page_end) FROM document_chunks c WHERE c.document_id = d.document_id) AS pages
       FROM documents d
       JOIN users u ON u.user_id = d.user_id
      ORDER BY d.created_at DESC, d.document_id DESC`,
    [],
  );
  return rows.map((r) => ({
    id: r.document_id,
    title: r.title,
    owner: `${r.first_name} ${r.last_name}`,
    status: r.status,
    error: r.error_message,
    sizeBytes: Number(r.byte_size),
    chunks: Number(r.chunks),
    pages: r.pages === null ? null : Number(r.pages),
    createdAt: r.created_at,
  }));
}

export async function deleteDocumentAsAdminService({ documentId }) {
  const rows = await safeExecute("SELECT user_id FROM documents WHERE document_id = ?", [
    documentId,
  ]);
  if (!rows.length) throw new NotFoundError("Document not found");
  // reuse the normal delete (removes the file too), acting as the owner
  return deleteDocumentService(documentId, rows[0].user_id);
}

/* ------------------------------------------------------------------ */
/* System health                                                      */
/* ------------------------------------------------------------------ */

// online = working, busy = recent failures, down = broken, not_set = not configured
function providerStatus(name, configured, detail) {
  if (!configured) return { name, status: "not_set", detail: "Not configured" };
  const s = getProviderStats()[name];
  if (!s) return { name, status: "online", detail: `${detail} · no calls since restart` };
  const failingNow = s.lastErrorAt && (!s.lastOkAt || s.lastErrorAt > s.lastOkAt);
  return {
    name,
    status: failingNow ? "busy" : "online",
    detail: failingNow
      ? `${detail} · last error: ${s.lastError}`
      : `${detail} · ${s.ok} ok, ${s.failed} failed since restart`,
  };
}

async function telegramStatus() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { name: "Telegram bot", status: "not_set", detail: "TELEGRAM_BOT_TOKEN is not set" };
  const mode = process.env.TELEGRAM_MODE === "webhook" ? "Webhook mode" : "Polling mode";
  if (process.env.TELEGRAM_MODE !== "webhook") {
    // Polling: look for "[Telegram] polling failed" in the last 2 minutes
    const since = Date.now() - 2 * 60_000;
    const recentFailure = getRecentEvents().find(
      (e) => e.text.startsWith("[Telegram] polling failed") && Date.parse(e.at) >= since,
    );
    if (recentFailure) {
      const conflict = recentFailure.text.includes("Conflict");
      return {
        name: "Telegram bot",
        status: conflict ? "down" : "busy",
        detail: conflict
          ? "Polling mode · another server is using the same bot token (Conflict)"
          : `Polling mode · ${recentFailure.text.replace("[Telegram] ", "")}`,
      };
    }
    return { name: "Telegram bot", status: "online", detail: mode };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, {
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    if (!data.ok) return { name: "Telegram bot", status: "down", detail: data.description };
    if (!data.result.url) return { name: "Telegram bot", status: "busy", detail: "Webhook mode, but no webhook is set" };
    if (data.result.last_error_message) {
      return { name: "Telegram bot", status: "busy", detail: `Webhook error: ${data.result.last_error_message}` };
    }
    return { name: "Telegram bot", status: "online", detail: mode };
  } catch (err) {
    return { name: "Telegram bot", status: "busy", detail: `Could not reach Telegram: ${err.message}` };
  }
}

export async function getHealthService() {
  const checks = [];

  const uptime = getUptimeSeconds();
  checks.push({
    name: "API server",
    status: "online",
    detail: `Uptime ${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m · Node ${process.version}`,
  });

  try {
    const started = Date.now();
    const [{ version }] = await safeExecute("SELECT VERSION() AS version", []);
    checks.push({ name: "Database", status: "online", detail: `${version} · ${Date.now() - started} ms` });
  } catch (err) {
    checks.push({ name: "Database", status: "down", detail: err.message });
  }

  const geminiModel =
    process.env.GEMINI_TEXT_MODEL || process.env.GEMINI_MODEL || "gemini-3.8-flash";
  checks.push(
    providerStatus("Gemini", Boolean(process.env.GEMINI_API_KEY), `Model ${geminiModel}`),
  );
  checks.push(
    providerStatus(
      "Codex",
      Boolean(process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL),
      `Model ${process.env.AI_MODEL || "-"}`,
    ),
  );

  checks.push(await telegramStatus());

  const smtpReady = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
  checks.push({
    name: "Email (SMTP)",
    status: smtpReady ? "online" : "not_set",
    detail: smtpReady
      ? `${process.env.SMTP_HOST}:${process.env.SMTP_PORT || "-"}`
      : "Password reset emails are disabled",
  });

  checks.push({
    name: "Stuck detector",
    status: (await isStuckDetectorEnabled()) ? "online" : "not_set",
    detail: `Alerts after ${STUCK_AFTER_MINUTES} min without an answer`,
  });

  return { checks, recentEvents: getRecentEvents() };
}
