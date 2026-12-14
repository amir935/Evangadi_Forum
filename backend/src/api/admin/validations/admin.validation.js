import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

const pageRule = query("page").optional().isInt({ min: 1, max: 10000 }).withMessage("page must be a positive number");

const questionHashRule = param("questionHash")
  .matches(/^[a-f0-9]{16}$/)
  .withMessage("Invalid question id");

export const listUsersValidation = [
  query("search").optional().isString().trim().isLength({ max: 100 }),
  query("filter").optional().isIn(["all", "mentors", "telegram"]).withMessage("filter must be all, mentors or telegram"),
  pageRule,
  validationErrorHandler,
];

export const userIdValidation = [
  param("userId").isInt({ min: 1 }).withMessage("Invalid user id"),
  validationErrorHandler,
];

export const setMentorValidation = [
  param("userId").isInt({ min: 1 }).withMessage("Invalid user id"),
  body("isMentor").isBoolean({ strict: true }).withMessage("isMentor must be true or false"),
  validationErrorHandler,
];

// ?search=...&page=... (stuck questions, documents)
export const searchPageValidation = [
  query("search").optional().isString().trim().isLength({ max: 100 }).withMessage("search is too long"),
  pageRule,
  validationErrorHandler,
];

export const questionHashValidation = [questionHashRule, validationErrorHandler];

export const stuckDetectorValidation = [
  body("enabled").isBoolean({ strict: true }).withMessage("enabled must be true or false"),
  validationErrorHandler,
];

export const documentIdValidation = [
  param("documentId").isInt({ min: 1 }).withMessage("Invalid document id"),
  validationErrorHandler,
];
