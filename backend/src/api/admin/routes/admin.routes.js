import express from "express";
import * as c from "../controller/admin.controller.js";
import * as v from "../validations/admin.validation.js";

// Mounted at /api/admin behind authenticateUser + requireAdmin (see routes.js),
// so every route here is admins-only.
const router = express.Router();

router.get("/me", c.meController);
router.get("/overview", c.overviewController);

router.get("/users", v.listUsersValidation, c.listUsersController);
router.patch("/users/:userId/mentor", v.setMentorValidation, c.setMentorController);

router.get("/moderation", v.listModerationValidation, c.listModerationController);
router.delete("/questions/:questionHash", v.removeQuestionValidation, c.removeQuestionController);
router.delete("/answers/:answerId", v.removeAnswerValidation, c.removeAnswerController);

router.get("/stuck", c.listStuckController);
router.post("/stuck/:questionHash/answer", v.postDraftValidation, c.postDraftController);
router.post("/stuck/:questionHash/dismiss", v.questionHashValidation, c.dismissStuckController);
router.patch("/settings/stuck-detector", v.stuckDetectorValidation, c.stuckDetectorController);

router.get("/documents", c.listDocumentsController);
router.delete("/documents/:documentId", v.documentIdValidation, c.deleteDocumentController);

router.get("/health", c.healthController);

export default router;
