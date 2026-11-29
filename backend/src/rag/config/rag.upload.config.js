import multer from "multer";
import { BadRequestError } from "../../utils/errors/index.js";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Keep the PDF in memory (req.file.buffer); the service writes it to disk.
export const ragUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new BadRequestError("Only PDF files are allowed."));
  },
});

// Runs multer for the "file" field and turns upload errors into clean 400s.
export const createDocumentMulterErrorHandler = (req, res, next) => {
  ragUpload.single("file")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "File is too large. The maximum size is 10 MB."
          : err.message;
      return next(new BadRequestError(message));
    }

    next(err);
  });
};
