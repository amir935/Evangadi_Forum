import express from "express";
import {
  createQuestionController,
  updateQuestionController,
  deleteQuestionController,
  listQuestionsController,
  getSingleQuestionController,
  assessAnswerFitController,
  generateQuestionDraftCoachController,
  getSimilarQuestionsController,
  searchQuestionsSemanticController,
  questionStatsController,
} from "../controller/question.controller.js";
import {
  createQuestionValidation,
  updateQuestionValidation,
  listQuestionValidation,
  getSingleQuestionValidation,
  answerFitValidation,
  generateQuestionDraftCoachValidation,
  similarQuestionsValidation,
  searchQuestionsValidation,
} from "../validations/question.validation.js";

const router = express.Router();

router.get("/", listQuestionValidation, listQuestionsController); // ← list / search / mine
router.post("/", createQuestionValidation, createQuestionController);
router.post(
  "/draft-coach",
  generateQuestionDraftCoachValidation,
  generateQuestionDraftCoachController,
);

// Must stay ABOVE "/:questionHash", otherwise Express treats "search"/"stats" as a hash
router.get("/stats", questionStatsController); // dashboard numbers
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
