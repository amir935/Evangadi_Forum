import express from "express";
import { createDocumentMulterErrorHandler } from "../config/rag.upload.config.js";
import {
  createDocumentController,
  searchInDocumentController,
} from "../controller/rag.controller.js";
import { searchDocumentValidation } from "../validation/rag.validation.js";

const router = express.Router();

router.post("/documents", createDocumentMulterErrorHandler, createDocumentController);
router.get("/documents/:documentId/search", searchDocumentValidation, searchInDocumentController);

export default router;
