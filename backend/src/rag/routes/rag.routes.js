import express from "express";
import { createDocumentMulterErrorHandler } from "../config/rag.upload.config.js";
import {
  createDocumentController,
  searchInDocumentController,
  queryDocumentController,
  listDocumentsController,
  getDocumentMetaController,
  getDocumentFileController,
  deleteDocumentController,
} from "../controller/rag.controller.js";
import {
  documentIdParamValidation,
  searchDocumentValidation,
  queryDocumentValidation,
} from "../validation/rag.validation.js";

const router = express.Router();

router.post("/documents", createDocumentMulterErrorHandler, createDocumentController);
router.get("/documents", listDocumentsController);
router.get("/documents/:documentId", documentIdParamValidation, getDocumentMetaController);
router.get("/documents/:documentId/file", documentIdParamValidation, getDocumentFileController);
router.delete("/documents/:documentId", documentIdParamValidation, deleteDocumentController);
router.get("/documents/:documentId/search", searchDocumentValidation, searchInDocumentController);
router.post("/documents/:documentId/query", queryDocumentValidation, queryDocumentController);

export default router;
