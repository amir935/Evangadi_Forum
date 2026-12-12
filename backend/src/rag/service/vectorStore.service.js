import { db } from "../../../db/config.js";
import { embedText } from "./embedding.service.js";

const round = (v) => v.map((x) => Number(x.toFixed(5)));

export async function saveQuestionVector(questionId, text) {
    const vector = round(await embedText(text));
    await db.query(
        `INSERT INTO question_vectors (question_id, source_text, embedding)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       source_text = VALUES(source_text),
       embedding = VALUES(embedding),
       status = 'ready'`,
        [questionId, text, JSON.stringify(vector)]
    );
}

export async function indexQuestion(questionId) {
    const [[q]] = await db.query(
        "SELECT question_id, title, content FROM questions WHERE question_id = ?",
        [questionId]
    );
    if (!q) return;

    const [answers] = await db.query(
        "SELECT content FROM answers WHERE question_id = ?",
        [questionId]
    );

    const text = [
        `Question: ${q.title}`,
        q.content ?? "",
        ...answers.map((a) => `Answer: ${a.content}`),
    ].join("\n");

    await saveQuestionVector(questionId, text);
}
