import express from "express";

import {
  createAnswerController,
  updateAnswerController,
  deleteAnswerController,
} from "../controller/answer.controller.js";

import {
  createAnswerValidation,
  updateAnswerValidation,
  deleteAnswerValidation,
} from "../validations/answer.validation.js";

const router = express.Router();

router.post("/", createAnswerValidation, createAnswerController);

router.put("/:answerId", updateAnswerValidation, updateAnswerController);

router.delete("/:answerId", deleteAnswerValidation, deleteAnswerController);

export default router;
