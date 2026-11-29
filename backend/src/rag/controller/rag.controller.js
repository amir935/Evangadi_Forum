import { StatusCodes } from "http-status-codes";
import { createDocumentFromUploadService } from "../service/rag.service.js";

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
