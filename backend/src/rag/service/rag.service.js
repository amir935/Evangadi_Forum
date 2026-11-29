import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { safeExecute } from "../../../db/config.js";
import { BadRequestError } from "../../utils/errors/index.js";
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
