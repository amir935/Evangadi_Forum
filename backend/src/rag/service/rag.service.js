import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { safeExecute } from "../../../db/config.js";
import {
  BadRequestError,
  NotFoundError,
  ServiceUnavailableError,
} from "../../utils/errors/index.js";
import { embedText } from "./embedding.service.js";
import { extractText } from "./extractText.service.js";

export const UPLOAD_ROOT = path.resolve("uploads/rag");
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;

const round = (vector) => vector.map((x) => Number(x.toFixed(5)));

// storage_path is saved relative ("1/1714-ab12.pdf"); older rows may be absolute.
export const resolveStoragePath = (storagePath) =>
  path.isAbsolute(storagePath) ? storagePath : path.join(UPLOAD_ROOT, storagePath);

export function chunkText(text, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const clean = text.replace(/\r\n/g, "\n").trim();
  const chunks = [];
  for (let start = 0; start < clean.length; start += size - overlap) {
    const piece = clean.slice(start, start + size).trim();
    if (piece) chunks.push(piece);
  }
  return chunks;
}

async function getDocumentRow(documentId) {
  const rows = await safeExecute("SELECT * FROM documents WHERE document_id = ?", [documentId]);
  return rows[0];
}

// ---------- T-22: upload & process ----------
export async function createDocumentFromUploadService({ userId, file }) {
  if (!file) {
    throw new BadRequestError('No file uploaded. Send a PDF in the "file" form field.');
  }

  // 1. Save the PDF:  uploads/rag/<userId>/<timestamp>-<random>.pdf
  const storagePath = `${userId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.pdf`;
  const absolutePath = resolveStoragePath(storagePath);
  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, file.buffer);

  // 2. Insert the document as 'processing'
  const inserted = await safeExecute(
    `INSERT INTO documents (user_id, title, mime_type, storage_path, byte_size, status)
     VALUES (?, ?, ?, ?, ?, 'processing')`,
    [userId, file.originalname, file.mimetype, storagePath, file.size]
  );
  const documentId = inserted.insertId;

  try {
    // 3. Parse the PDF
    const text = await extractText(file.buffer, file.mimetype, file.originalname);
    if (!text.trim()) {
      throw new Error("No readable text found in this PDF (is it a scanned image?).");
    }

    // 4-6. Chunk, embed each chunk, store chunk + vector
    const chunks = chunkText(text);
    for (let i = 0; i < chunks.length; i++) {
      const vector = round(await embedText(chunks[i], "RETRIEVAL_DOCUMENT"));
      const chunk = await safeExecute(
        "INSERT INTO document_chunks (document_id, chunk_index, content) VALUES (?, ?, ?)",
        [documentId, i, chunks[i]]
      );
      await safeExecute(
        "INSERT INTO document_chunk_vectors (chunk_id, source_text, embedding) VALUES (?, ?, ?)",
        [chunk.insertId, chunks[i], JSON.stringify(vector)]
      );
    }

    // 7. Finalize
    await safeExecute(
      "UPDATE documents SET status = 'ready', error_message = NULL WHERE document_id = ?",
      [documentId]
    );
  } catch (err) {
    // Remove half-saved chunks (vectors cascade), keep the document as 'failed'
    await safeExecute("DELETE FROM document_chunks WHERE document_id = ?", [documentId]);
    await safeExecute(
      "UPDATE documents SET status = 'failed', error_message = ? WHERE document_id = ?",
      [err.message, documentId]
    );
  }

  return getDocumentRow(documentId);
}

// ---------- T-23: semantic search ----------
const MIN_SCORE = 0.55; // chunks below this similarity are treated as unrelated

const toArray = (embedding) =>
  typeof embedding === "string" ? JSON.parse(embedding) : embedding;

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// Returns the document only if it belongs to this user; otherwise 404.
export async function assertOwnedDocument(documentId, userId) {
  const rows = await safeExecute(
    "SELECT * FROM documents WHERE document_id = ? AND user_id = ?",
    [documentId, userId]
  );
  if (rows.length === 0) throw new NotFoundError("Document not found.");
  return rows[0];
}

// Embeds the query, scores every chunk of the document, keeps the best k.
async function rankChunks(documentId, queryText, k) {
  const queryVector = await embedText(queryText, "RETRIEVAL_QUERY");

  const rows = await safeExecute(
    `SELECT c.chunk_id, c.chunk_index, c.content, v.embedding
       FROM document_chunk_vectors v
       JOIN document_chunks c ON c.chunk_id = v.chunk_id
      WHERE c.document_id = ? AND v.status = 'ready'`,
    [documentId]
  );

  return rows
    .map((r) => ({
      chunkId: r.chunk_id,
      chunkIndex: r.chunk_index,
      content: r.content,
      score: cosine(queryVector, toArray(r.embedding)),
    }))
    .filter((r) => r.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

async function assertReadyDocument(documentId, userId) {
  const document = await assertOwnedDocument(documentId, userId);
  if (document.status !== "ready") {
    throw new BadRequestError(`Document is not ready yet (status: ${document.status}).`);
  }
  return document;
}

export async function searchInDocumentService({ documentId, userId, query, k = 5 }) {
  await assertReadyDocument(documentId, userId);
  const top = await rankChunks(documentId, query, k);

  return {
    query,
    results: top.map((r) => ({
      chunkId: r.chunkId,
      chunkIndex: r.chunkIndex,
      score: Number(r.score.toFixed(4)),
      excerpt: r.content,
    })),
  };
}

// ---------- T-23: AI query grounded in the document ----------
const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Asks Gemini to answer ONLY from the given chunks, citing them as [1], [2]...
export async function answerFromRagChunksService(query, chunks) {
  const context = chunks.map((c, i) => `[${i + 1}] ${c.content}`).join("\n\n");

  const prompt = `You are a helpful assistant.
Answer using ONLY the PDF excerpts below.
Cite the excerpts you use, like [1] or [2].
If the excerpts do not contain the answer, say so.
If you include code, put it in fenced code blocks.

PDF excerpts:
${context}

Question: ${query}`;

  return generateWithRetry(prompt);
}

const GEMINI_TIMEOUT_MS = 25000;

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Gemini timed out after ${ms} ms`)), ms)
    ),
  ]);

// Gemini sometimes answers 503/429 when busy: retry a few times, then
// return a clean 503 instead of Google's raw error. A call that hangs is
// cut off after GEMINI_TIMEOUT_MS and not retried.
async function generateWithRetry(prompt, attempts = 3) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await withTimeout(
        gemini.models.generateContent({
          model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
          contents: prompt,
        }),
        GEMINI_TIMEOUT_MS
      );
      return response.text;
    } catch (err) {
      const busy = /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED/.test(err.message);
      if (!busy || attempt === attempts) {
        console.error("Gemini generateContent failed:", err.message);
        throw new ServiceUnavailableError(
          "The AI service is busy right now. Please try again in a moment."
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

export async function queryDocumentService({ documentId, userId, query, k = 5 }) {
  await assertReadyDocument(documentId, userId);
  const top = await rankChunks(documentId, query, k);

  if (top.length === 0) {
    return {
      answer: "This document does not seem to cover that.",
      citations: [],
      chunksUsed: [],
    };
  }

  const answer = await answerFromRagChunksService(query, top);

  return {
    answer,
    citations: top.map((c, i) => ({ ref: i + 1, chunkIndex: c.chunkIndex })),
    chunksUsed: top.map((c) => c.chunkId),
  };
}

// ---------- T-24: list my documents ----------
// Public columns only: user_id and storage_path stay on the server.
export async function listDocumentsForUserService(userId) {
  return safeExecute(
    `SELECT document_id, title, mime_type, byte_size, status, error_message,
            created_at, updated_at
       FROM documents
      WHERE user_id = ?
      ORDER BY created_at DESC, document_id DESC`,
    [userId]
  );
}

// ---------- T-24: document metadata ----------
// Same as assertOwnedDocument: 404 when the id doesn't exist OR isn't yours,
// so other users can't even tell whether a document id exists.
export async function getDocumentMetaService(documentId, userId) {
  return assertOwnedDocument(documentId, userId);
}

// ---------- T-24: delete ----------
export async function deleteDocumentService(documentId, userId) {
  // 1. Ownership (404 if not yours)
  const document = await assertOwnedDocument(documentId, userId);

  // 2. Remove the PDF from disk. A file that's already gone is fine.
  //    (Older rows have an empty storage_path: nothing to delete.)
  if (document.storage_path) {
    try {
      await fs.unlink(resolveStoragePath(document.storage_path));
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  }

  // 3. Remove the row; ON DELETE CASCADE removes its chunks and vectors
  await safeExecute("DELETE FROM documents WHERE document_id = ?", [documentId]);

  return { id: documentId };
}
