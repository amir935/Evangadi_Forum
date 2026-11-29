import { db } from "../../../db/config.js";
import { embedText } from "./embedding.service.js";

const round = (v) => v.map((x) => Number(x.toFixed(5)));
const toArray = (e) => (typeof e === "string" ? JSON.parse(e) : e);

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

// Builds the text for one question (title + body + all its answers)
// and saves its vector. Call it whenever a question or its answers change.
export async function indexQuestion(questionId) {
    const [[q]] = await db.query(
        "SELECT question_id, title, content FROM questions WHERE question_id = ?",
        [questionId]
    );
    if (!q) return; // question no longer exists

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

export async function saveChunk(documentId, chunkIndex, content) {
    const vector = round(await embedText(content)); // embed first, so a failure leaves no half-saved chunk
    const [result] = await db.query(
        "INSERT INTO document_chunks (document_id, chunk_index, content) VALUES (?, ?, ?)",
        [documentId, chunkIndex, content]
    );
    await db.query(
        "INSERT INTO document_chunk_vectors (chunk_id, source_text, embedding) VALUES (?, ?, ?)",
        [result.insertId, content, JSON.stringify(vector)]
    );
}

function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function search(question, k = 3) {
    const q = await embedText(question);

    const [rows] = await db.query(
        "SELECT question_id, source_text, embedding FROM question_vectors WHERE status = 'ready'"
    );
    console.log(rows);


    return rows
        .map((r) => ({
            id: `question-${r.question_id}`,
            text: r.source_text,
            score: cosine(q, toArray(r.embedding)),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, k);
}

export async function searchDocument(documentId, userId, question, k = 4) {
    const q = await embedText(question);

    const [rows] = await db.query(
        `SELECT c.chunk_index, c.page_start, c.page_end, v.source_text, v.embedding
     FROM document_chunk_vectors v
     JOIN document_chunks c ON c.chunk_id = v.chunk_id
     JOIN documents d ON d.document_id = c.document_id
     WHERE d.document_id = ? AND d.user_id = ?
       AND d.status = 'ready' AND v.status = 'ready'`,
        [documentId, userId]
    );

    return rows
        .map((r) => ({
            chunkIndex: r.chunk_index,
            pageStart: r.page_start,
            pageEnd: r.page_end,
            text: r.source_text,
            score: cosine(q, toArray(r.embedding)),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, k);
}