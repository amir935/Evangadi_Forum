import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../middleware/validation-handler.js";

const documentIdRule = param("documentId")
  .isInt({ min: 1 })
  .withMessage("documentId must be a positive integer.");

export const documentIdParamValidation = [documentIdRule, validationErrorHandler];

export const searchDocumentValidation = [
  documentIdRule,
  query("query")
    .isString()
    .withMessage("query is required.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("query is required."),
  query("k")
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage("k must be a number between 1 and 20."),
  validationErrorHandler,
];

export const queryDocumentValidation = [
  documentIdRule,
  body("query")
    .isString()
    .withMessage("query is required.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("query is required.")
    .bail()
    .isLength({ max: 2000 })
    .withMessage("query must be 2000 characters or fewer."),
  validationErrorHandler,
];
