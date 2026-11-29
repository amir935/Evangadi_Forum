import fs from "node:fs/promises";
import { StatusCodes } from "http-status-codes";
import { NotFoundError } from "../../utils/errors/index.js";
import {
  assertOwnedDocument,
  resolveStoragePath,
  createDocumentFromUploadService,
  searchInDocumentService,
  queryDocumentService,
  listDocumentsForUserService,
  getDocumentMetaService,
  deleteDocumentService,
} from "../service/rag.service.js";

// POST /api/rag/documents
export const createDocumentController = async (req, res, next) => {
  try {
    const document = await createDocumentFromUploadService({
      userId: req.user.id,
      file: req.file,
    });
    res.status(StatusCodes.CREATED).json({
      success: true,
      message:
        document.status === "ready"
          ? "Document uploaded and processed."
          : "Document uploaded but processing failed.",
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/rag/documents/:documentId/search?query=...&k=5
export const searchInDocumentController = async (req, res, next) => {
  try {
    const data = await searchInDocumentService({
      documentId: Number(req.params.documentId),
      userId: req.user.id,
      query: String(req.query.query).trim(),
      k: req.query.k ? Number(req.query.k) : 5,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Ranked chunk excerpts",
      data,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/rag/documents/:documentId/query
export const queryDocumentController = async (req, res, next) => {
  try {
    const data = await queryDocumentService({
      documentId: Number(req.params.documentId),
      userId: req.user.id,
      query: req.body.query,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer and citations",
      data,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/rag/documents
export const listDocumentsController = async (req, res, next) => {
  try {
    const documents = await listDocumentsForUserService(req.user.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Documents fetched successfully.",
      data: documents,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/rag/documents/:documentId
export const getDocumentMetaController = async (req, res, next) => {
  try {
    const document = await getDocumentMetaService(
      Number(req.params.documentId),
      req.user.id
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Document fetched successfully.",
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/rag/documents/:documentId/file  → the PDF itself, shown inline
export const getDocumentFileController = async (req, res, next) => {
  try {
    // 1. Ownership: 404 if the document isn't this user's
    const document = await assertOwnedDocument(
      Number(req.params.documentId),
      req.user.id
    );

    // 2. Resolve the file on disk and make sure it's really there
    const notAvailable = new NotFoundError("The PDF file for this document is not available.");
    if (!document.storage_path) throw notAvailable;

    const absolutePath = resolveStoragePath(document.storage_path);
    const stats = await fs.stat(absolutePath).catch(() => null);
    if (!stats?.isFile()) throw notAvailable;

    // 3. Stream it; "inline" lets the browser preview it instead of downloading
    res.sendFile(
      absolutePath,
      {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(document.title)}`,
        },
      },
      (err) => {
        if (err && !res.headersSent) next(err);
      }
    );
  } catch (error) {
    next(error);
  }
};

// DELETE /api/rag/documents/:documentId
export const deleteDocumentController = async (req, res, next) => {
  try {
    const data = await deleteDocumentService(
      Number(req.params.documentId),
      req.user.id
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Document deleted successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};
