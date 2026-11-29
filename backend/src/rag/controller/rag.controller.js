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

export const getDocumentFileController = async (req, res, next) => {
  try {
    const document = await assertOwnedDocument(
      Number(req.params.documentId),
      req.user.id
    );

    const notAvailable = new NotFoundError("The PDF file for this document is not available.");
    if (!document.storage_path) throw notAvailable;

    const absolutePath = resolveStoragePath(document.storage_path);
    const stats = await fs.stat(absolutePath).catch(() => null);
    if (!stats?.isFile()) throw notAvailable;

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
