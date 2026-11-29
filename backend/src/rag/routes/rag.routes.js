import express from "express";
import { createDocumentMulterErrorHandler } from "../config/rag.upload.config.js";
import { createDocumentController } from "../controller/rag.controller.js";

const router = express.Router();

router.post("/documents", createDocumentMulterErrorHandler, createDocumentController);

export default router;
