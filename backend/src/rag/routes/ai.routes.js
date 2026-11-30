import express from "express";
import { askController } from "../controller/ai.controller.js";
import { askValidation } from "../validation/ai.validation.js";

const router = express.Router();
router.post("/ask", askValidation, askController);
export default router;