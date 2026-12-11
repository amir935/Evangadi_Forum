import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

const pageRule = query("page").optional().isInt({ min: 1, max: 10000 }).withMessage("page must be a positive number");

const questionHashRule = param("questionHash")
  .matches(/^[a-f0-9]{16}$/)
  .withMessage("Invalid question id");

const reasonRule = body("reason")
  .isString()
  .withMessage("A reason is required")
  .bail()
  .trim()
  .isLength({ min: 5, max: 500 })
  .withMessage("Reason must be between 5 and 500 characters");

export const listUsersValidation = [
  query("search").optional().isString().trim().isLength({ max: 100 }),
  query("filter").optional().isIn(["all", "mentors", "telegram"]).withMessage("filter must be all, mentors or telegram"),
  pageRule,
  validationErrorHandler,
];

export const setMentorValidation = [
  param("userId").isInt({ min: 1 }).withMessage("Invalid user id"),
  body("isMentor").isBoolean({ strict: true }).withMessage("isMentor must be true or false"),
  validationErrorHandler,
];

export const listModerationValidation = [
  query("type").optional().isIn(["questions", "answers"]).withMessage("type must be questions or answers"),
  pageRule,
  validationErrorHandler,
];

export const removeQuestionValidation = [questionHashRule, reasonRule, validationErrorHandler];

export const removeAnswerValidation = [
  param("answerId").isInt({ min: 1 }).withMessage("Invalid answer id"),
  reasonRule,
  validationErrorHandler,
];

export const postDraftValidation = [
  questionHashRule,
  body("content")
    .isString()
    .withMessage("Answer text is required")
    .bail()
    .trim()
    .isLength({ min: 20, max: 10000 })
    .withMessage("Answer must be between 20 and 10000 characters"),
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
