import crypto from "node:crypto";
import { safeExecute } from "../../../../db/config.js";
import {
  NotFoundError,
  ServiceUnavailableError,
  ForbiddenError,
} from "../../../utils/errors/index.js";
import { indexQuestion } from "../../../rag/service/vectorStore.service.js";
import { embedText } from "../../../rag/service/embedding.service.js";
import { notifyNewQuestion } from "../../telegram/service/telegram.service.js";
import { assertAcceptableQuestion } from "./contentCheck.service.js";
import { answerQuestionWithAI, ensureAiAnswer, scheduleAiAnswer } from "./stuckDetector.service.js";

// Minimum cosine similarity for /similar (0–1). Override with RECOMMEND_THRESHOLD in .env.
export const RECOMMEND_THRESHOLD =
  Number(process.env.RECOMMEND_THRESHOLD) || 0.75;

const QUESTION_SELECT = `
    SELECT q.question_id, q.question_hash, q.user_id, q.title, q.content, q.created_at, q.updated_at,
           u.first_name, u.last_name,
           -- the AI answer counts too, so an AI-answered question never shows "0 replies"
           (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id)
             + (SELECT COUNT(*) FROM ai_draft_answers d WHERE d.question_id = q.question_id) AS answer_count
    FROM questions q
    JOIN users u ON u.user_id = q.user_id`;

const toQuestion = (row, currentUserId) => ({
  id: row.question_id,
  questionHash: row.question_hash,
  title: row.title,
  content: row.content,
  body: row.content, // DB column "content" → API field "body"
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  answerCount: Number(row.answer_count ?? 0),
  isMine: row.user_id === currentUserId,
  author: {
    id: row.user_id,
    firstName: row.first_name,
    lastName: row.last_name,
  },
});

const newQuestionHash = () => crypto.randomBytes(8).toString("hex");

async function createQuestionService({ userId, title, body }) {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();

  // AI moderation: spam / gibberish / off-topic is rejected (400) and never saved
  await assertAcceptableQuestion({ title: cleanTitle, body: cleanBody });

  const questionHash = newQuestionHash();

  await safeExecute(
    `INSERT INTO questions (question_hash, user_id, title, content)
         VALUES (?, ?, ?, ?)`,
    [questionHash, userId, cleanTitle, cleanBody],
  );

  const rows = await safeExecute(
    `${QUESTION_SELECT} WHERE q.question_hash = ?`,
    [questionHash],
  );

  indexQuestion(rows[0].question_id).catch((err) =>
    console.error(
      "[T-11] Could not index question",
      rows[0].question_id,
      err.message,
    ),
  );

  // If nobody from the community answers within 2 minutes, the AI answers
  scheduleAiAnswer(rows[0].question_id);

  notifyNewQuestion({
    askerId: userId,
    askerName: `${rows[0].first_name} ${rows[0].last_name}`,
    title: cleanTitle,
  }).catch((err) =>
    console.error("[Telegram] new-question notification failed:", err.message),
  );

  return toQuestion(rows[0], userId);
}

async function updateQuestionService({ questionHash, userId, title, body }) {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();

  // 1. Find the question
  const questionRows = await safeExecute(
    `SELECT question_id, user_id
     FROM questions
     WHERE question_hash = ?`,
    [questionHash],
  );

  if (!questionRows || questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];

  if (Number(question.user_id) !== Number(userId)) {
    throw new ForbiddenError("You are not allowed to edit this question");
  }

  await assertAcceptableQuestion({ title: cleanTitle, body: cleanBody });

  await safeExecute(
    `UPDATE questions
     SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
     WHERE question_id = ?`,
    [cleanTitle, cleanBody, question.question_id],
  );

  // The question changed: rewrite the AI answer if there is one (and no
  // person has answered). Without one, the 2-minute rule still applies.
  answerQuestionWithAI(question.question_id, { refresh: true });

  // 4. Refresh the question embedding in the background
  indexQuestion(question.question_id).catch((err) =>
    console.error(
      "[Question Update] Could not refresh embedding:",
      err.message,
    ),
  );

  // 5. Fetch the updated question
  const updatedRows = await safeExecute(
    `${QUESTION_SELECT} WHERE q.question_id = ?`,
    [question.question_id],
  );

  return toQuestion(updatedRows[0], userId);
}

async function deleteQuestionService({ questionHash, userId }) {
  // 1. Find the question
  const questionRows = await safeExecute(
    `SELECT question_id, user_id
     FROM questions
     WHERE question_hash = ?`,
    [questionHash],
  );

  if (!questionRows || questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];

  if (Number(question.user_id) !== Number(userId)) {
    throw new ForbiddenError("You are not allowed to delete this question");
  }

  await safeExecute(`DELETE FROM questions WHERE question_id = ?`, [
    question.question_id,
  ]);

  return {
    questionHash,
  };
}

function clampLimit(value, fallback, max) {
  const n = parseInt(value, 10);
  if (isNaN(n) || n < 1) {
    return fallback;
  }
  return Math.min(max, n);
}

async function listQuestionsService({ userId, search, mine, limit, page }) {
  const where = [];
  const params = [];

  if (mine) {
    where.push("q.user_id = ?");
    params.push(userId);
  }
  if (search) {
    where.push("(q.title LIKE ? OR q.content LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }
  const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";

  // Pagination: ?page=2&limit=10 → rows 11–20. Without page, page 1.
  const pageSize = clampLimit(limit, 100, 200);
  const currentPage = clampLimit(page, 1, 100000);
  const offset = (currentPage - 1) * pageSize;

  const [{ total }] = await safeExecute(
    `SELECT COUNT(*) AS total FROM questions q${whereSql}`,
    params,
  );

  const rows = await safeExecute(
    QUESTION_SELECT +
      whereSql +
      " ORDER BY q.created_at DESC, q.question_id DESC" +
      ` LIMIT ${pageSize} OFFSET ${offset}`,
    params,
  );

  return {
    questions: rows.map((row) => toQuestion(row, userId)),
    total: Number(total),
    page: currentPage,
    pageSize,
    totalPages: Math.max(1, Math.ceil(Number(total) / pageSize)),
  };
}

/** Numbers for the dashboard cards — counted over the WHOLE forum, not one page. */
async function questionStatsService({ userId }) {
  const [row] = await safeExecute(
    `SELECT
       (SELECT COUNT(*) FROM questions) AS questions,
       (SELECT COUNT(*) FROM answers) + (SELECT COUNT(*) FROM ai_draft_answers) AS replies,
       (SELECT COUNT(*) FROM questions WHERE user_id = ?) AS mine`,
    [userId],
  );
  return {
    questions: Number(row.questions),
    replies: Number(row.replies),
    mine: Number(row.mine),
  };
}

async function getSingleQuestionService({ questionHash, currentUserId }) {
  const questionRows = await safeExecute(
    `${QUESTION_SELECT} WHERE q.question_hash = ?`,
    [questionHash],
  );

  if (!questionRows || questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const q = questionRows[0];

  const answerRows = await safeExecute(
    `SELECT a.answer_id, a.question_id, a.content, a.created_at, a.updated_at,
                u.user_id, u.first_name, u.last_name
         FROM answers a
         JOIN users u ON u.user_id = a.user_id
         WHERE a.question_id = ?
         ORDER BY a.created_at ASC`,
    [q.question_id],
  );

  const draftRows = await safeExecute(
    `SELECT content, created_at FROM ai_draft_answers WHERE question_id = ?`,
    [q.question_id],
  );

  // Nobody (not even the AI) answered yet → ask the AI now, in the background
  if (draftRows.length === 0 && answerRows.length === 0) {
    const [{ age }] = await safeExecute(
      "SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age FROM questions WHERE question_id = ?",
      [q.question_id],
    );
    ensureAiAnswer(q.question_id, Number(age));
  }

  const question = {
    id: q.question_id,
    questionHash: q.question_hash,
    title: q.title,
    content: q.content,
    body: q.content,
    answerCount: answerRows.length + (draftRows.length ? 1 : 0), // + the AI answer
    createdAt: q.created_at,
    updatedAt: q.updated_at,
    isMine: q.user_id === currentUserId,
    author: {
      id: q.user_id,
      firstName: q.first_name,
      lastName: q.last_name,
    },
  };

  const answers = answerRows.map((row) => ({
    id: row.answer_id,
    questionId: row.question_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isMine: row.user_id === currentUserId,
    author: {
      id: row.user_id,
      firstName: row.first_name,
      lastName: row.last_name,
    },
  }));

  return {
    question,
    answers,
    aiDraft: draftRows[0]
      ? { content: draftRows[0].content, createdAt: draftRows[0].created_at }
      : null,
    answersMeta: {
      limit: 100,
      total: answers.length,
    },
  };
}

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Get Similar Questions
 */
const parseEmbedding = (raw) =>
  typeof raw === "string" ? JSON.parse(raw) : raw;

async function getSimilarQuestionsService({
  questionHash,
  k = 5,
  threshold = RECOMMEND_THRESHOLD,
  currentUserId,
}) {
  // 1. Find the source question
  const qRows = await safeExecute(
    `SELECT question_id FROM questions WHERE question_hash = ?`,
    [questionHash],
  );

  if (!qRows || qRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const sourceQuestionId = qRows[0].question_id;

  // 2. Get its vector. If it has none yet (not indexed), create it now.
  let sourceVectorRows = await safeExecute(
    `SELECT embedding FROM question_vectors WHERE question_id = ? AND status = 'ready'`,
    [sourceQuestionId],
  );

  if (sourceVectorRows.length === 0) {
    try {
      await indexQuestion(sourceQuestionId);
      sourceVectorRows = await safeExecute(
        `SELECT embedding FROM question_vectors WHERE question_id = ? AND status = 'ready'`,
        [sourceQuestionId],
      );
    } catch (err) {
      // Embedding service busy/down: return no recommendations rather than fake ones
      console.error(
        "[T-11] Could not index source question",
        sourceQuestionId,
        err.message,
      );
    }
  }

  // 3–6. Compare against every other question, filter, sort, top k, add details
  const results =
    sourceVectorRows.length > 0
      ? await rankQuestionsByVector(parseEmbedding(sourceVectorRows[0].embedding), {
        k,
        threshold,
        currentUserId,
        excludeQuestionId: sourceQuestionId,
      })
      : [];

  return {
    data: results,
    meta: {
      total: results.length,
      k,
      threshold,
      query: null,
      questionHash,
    },
  };
}

/**
 * Shared by /similar and /search:
 * score every 'ready' question vector against `targetVec` with cosine similarity,
 * drop scores below `threshold`, sort best-first, keep the top `k`,
 * then load each question's title/author/answer count.
 */
async function rankQuestionsByVector(
  targetVec,
  { k, threshold, currentUserId, excludeQuestionId = null },
) {
  const vectorRows = await safeExecute(
    `SELECT question_id, embedding
       FROM question_vectors
      WHERE status = 'ready' AND question_id != ?`,
    [excludeQuestionId ?? -1],
  );

  let matches = [];
  for (const row of vectorRows) {
    const vec = parseEmbedding(row.embedding);
    if (!Array.isArray(vec) || vec.length !== targetVec.length) continue; // different model/size
    const score = cosineSimilarity(targetVec, vec);
    if (score >= threshold) {
      matches.push({
        questionId: row.question_id,
        score: Number(score.toFixed(4)),
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  matches = matches.slice(0, k);
  if (matches.length === 0) return [];

  const ids = matches.map((m) => m.questionId);
  const rows = await safeExecute(
    `${QUESTION_SELECT} WHERE q.question_id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  const rowById = new Map(rows.map((row) => [row.question_id, row]));

  return matches
    .filter((m) => rowById.has(m.questionId))
    .map((m) => ({
      ...toQuestion(rowById.get(m.questionId), currentUserId),
      score: m.score,
    }));
}

/**
 * Semantic Search (T-11): find questions whose meaning is close to free text.
 * GET /api/questions/search?query=...&k=5&threshold=0.75
 */
async function searchQuestionsSemanticService({
  query,
  k = 5,
  threshold = RECOMMEND_THRESHOLD,
  currentUserId,
}) {
  const cleanQuery = query.trim();

  // 1. Turn the search text into a vector. RETRIEVAL_QUERY tells Gemini this is
  //    a short search phrase (questions are stored as documents).
  let queryVec;
  try {
    queryVec = await embedText(cleanQuery, "RETRIEVAL_QUERY");
  } catch (err) {
    console.error("[T-11] Could not embed search query:", err.message);
    throw new ServiceUnavailableError(
      "AI search is busy right now. Please try again in a moment, or use keyword search.",
    );
  }

  // 2–6. Compare against all question vectors, filter, sort, top k, add details
  const results = await rankQuestionsByVector(queryVec, {
    k,
    threshold,
    currentUserId,
  });

  return {
    data: results,
    meta: {
      total: results.length,
      k,
      threshold,
      query: cleanQuery,
      questionHash: null,
    },
  };
}

export {
  createQuestionService,
  updateQuestionService,
  deleteQuestionService,
  listQuestionsService,
  questionStatsService,
  getSingleQuestionService,
  getSimilarQuestionsService,
  searchQuestionsSemanticService,
  clampLimit,
};
