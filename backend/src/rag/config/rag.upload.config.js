import multer from "multer";
import { BadRequestError } from "../../utils/errors/index.js";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ragUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new BadRequestError("Only PDF files are allowed."));
  },
});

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
