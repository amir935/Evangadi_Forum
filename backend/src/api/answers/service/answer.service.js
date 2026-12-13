import { safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} from "../../../utils/errors/index.js";
import { notifyNewAnswer } from "../../telegram/service/telegram.service.js";
import { indexQuestion } from "../../../rag/service/vectorStore.service.js";
import { assertAcceptableAnswer } from "../../questions/service/contentCheck.service.js";

/**
 * Create a new answer to a question.
 */
export async function createAnswerService({ questionId, content, userId }) {
  const cleanContent = content.trim();

  // 1. Fetch Question from DB
  const questionRows = await safeExecute(
    `SELECT question_id, user_id, title, content FROM questions WHERE question_id = ?`,
    [questionId],
  );

  if (!questionRows || questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];

  // 2. Prevent answering own question
  if (question.user_id === userId) {
    throw new BadRequestError("You cannot answer your own question");
  }

  // AI moderation: "thanks", "+1", spam, off-topic... are rejected (400) and never saved
  await assertAcceptableAnswer({
    questionTitle: question.title,
    questionBody: question.content,
    answer: cleanContent,
  });

  // 3. Insert answer into answers table
  const insertResult = await safeExecute(
    `INSERT INTO answers (question_id, user_id, content) VALUES (?, ?, ?)`,
    [questionId, userId, cleanContent],
  );

  const answerId = insertResult.insertId;

  // 4. Fetch formatted answer data
  const answerRows = await safeExecute(
    `SELECT a.answer_id, a.question_id, a.content, a.created_at, a.updated_at,
            u.user_id, u.first_name, u.last_name
     FROM answers a
     JOIN users u ON u.user_id = a.user_id
     WHERE a.answer_id = ?`,
    [answerId],
  );

  if (!answerRows || answerRows.length === 0) {
    throw new NotFoundError("Created answer could not be retrieved");
  }

  const row = answerRows[0];


  notifyNewAnswer({
    questionId,
    answererName: `${row.first_name} ${row.last_name}`,
    answerContent: cleanContent,
  }).catch((err) => console.error("[Telegram] answer notification failed:", err.message));

  return {
    id: row.answer_id,
    questionId: row.question_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: {
      id: row.user_id,
      firstName: row.first_name,
      lastName: row.last_name,
    },
  };
}

/**
 * Update an existing answer.
 */
export async function updateAnswerService({
  answerId,
  content,
  userId,
}) {
  const cleanContent = content.trim();

  // 1. Find the answer and its question
  const answerRows = await safeExecute(
    `SELECT a.answer_id, a.question_id, a.user_id, q.title, q.content AS question_content
     FROM answers a
     JOIN questions q ON q.question_id = a.question_id
     WHERE a.answer_id = ?`,
    [answerId],
  );

  if (!answerRows || answerRows.length === 0) {
    throw new NotFoundError("Answer not found");
  }

  const answer = answerRows[0];

  // 2. Check ownership
  if (Number(answer.user_id) !== Number(userId)) {
    throw new ForbiddenError(
      "You are not allowed to edit this answer",
    );
  }

  await assertAcceptableAnswer({
    questionTitle: answer.title,
    questionBody: answer.question_content,
    answer: cleanContent,
  });

  // 3. Update the answer
  await safeExecute(
    `UPDATE answers
     SET content = ?, updated_at = CURRENT_TIMESTAMP
     WHERE answer_id = ?`,
    [cleanContent, answerId],
  );

  // 4. Refresh the question's AI embedding
  indexQuestion(answer.question_id).catch((error) => {
    console.error("Failed to refresh question embedding:", error);
  });

  // 5. Fetch the updated answer
  const updatedRows = await safeExecute(
    `SELECT a.answer_id, a.question_id, a.content,
            a.created_at, a.updated_at,
            u.user_id, u.first_name, u.last_name
     FROM answers a
     JOIN users u ON u.user_id = a.user_id
     WHERE a.answer_id = ?`,
    [answerId],
  );

  const row = updatedRows[0];

  return {
    id: row.answer_id,
    questionId: row.question_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: {
      id: row.user_id,
      firstName: row.first_name,
      lastName: row.last_name,
    },
  };
}

/**
 * Delete an existing answer.
 */
export async function deleteAnswerService({
  answerId,
  userId,
}) {
  // 1. Find the answer
  const answerRows = await safeExecute(
    `SELECT answer_id, question_id, user_id
     FROM answers
     WHERE answer_id = ?`,
    [answerId],
  );

  if (!answerRows || answerRows.length === 0) {
    throw new NotFoundError("Answer not found");
  }

  const answer = answerRows[0];

  // 2. Check ownership
  if (Number(answer.user_id) !== Number(userId)) {
    throw new ForbiddenError(
      "You are not allowed to delete this answer",
    );
  }

  // 3. Delete the answer
  await safeExecute(
    `DELETE FROM answers WHERE answer_id = ?`,
    [answerId],
  );

  // 4. Refresh the question's AI embedding
  indexQuestion(answer.question_id).catch((error) => {
    console.error("Failed to refresh question embedding:", error);
  });

  return { answerId };
}

