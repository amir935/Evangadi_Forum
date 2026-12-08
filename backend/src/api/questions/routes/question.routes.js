import express from "express";
import {
  createQuestionController,
  updateQuestionController,
  deleteQuestionController,
  listQuestionsController,
  getSingleQuestionController,
  assessAnswerFitController,
  getSimilarQuestionsController,
  searchQuestionsSemanticController,
} from "../controller/question.controller.js";
import {
  createQuestionValidation,
  updateQuestionValidation,
  listQuestionValidation,
  getSingleQuestionValidation,
  answerFitValidation,
  similarQuestionsValidation,
  searchQuestionsValidation,
} from "../validations/question.validation.js";

const router = express.Router();

router.get("/", listQuestionValidation, listQuestionsController); // ← list / search / mine
router.post("/", createQuestionValidation, createQuestionController);

// Must stay ABOVE "/:questionHash", otherwise Express treats "search" as a hash
router.get(
  "/search",
  searchQuestionsValidation,
  searchQuestionsSemanticController,
); // T-11 AI search

router.get(
  "/:questionHash/similar",
  similarQuestionsValidation,
  getSimilarQuestionsController,
);
router.post(
  "/:questionHash/answer-fit",
  answerFitValidation,
  assessAnswerFitController,
);
router.get(
  "/:questionHash",
  getSingleQuestionValidation,
  getSingleQuestionController,
);
router.put(
  "/:questionHash",
  updateQuestionValidation,
  updateQuestionController,
);
router.delete(
  "/:questionHash",
  getSingleQuestionValidation,
  deleteQuestionController,
);

export default router;
