import express from "express";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./questions/routes/question.routes.js";
import answerRoutes from "./answers/routes/answer.routes.js";
import ragRoutes from "../rag/routes/rag.routes.js";
import { authenticateUser } from "./../middleware/authentication.js";
import telegramRoutes from "./telegram/routes/telegram.routes.js";
import adminRoutes from "./admin/routes/admin.routes.js";
import { requireAdmin } from "../middleware/require-admin.js";
import { telegramWebhookController } from "./telegram/controller/telegram.controller.js";
export const mainRouter = express.Router();

// Authentication routes
mainRouter.use("/auth", authRoutes);
mainRouter.use("/questions", authenticateUser, questionRoutes);
mainRouter.use("/answers", authenticateUser, answerRoutes);
mainRouter.use("/rag", authenticateUser, ragRoutes);

// Admin console: logged in AND users.is_admin = 1 (checked on every request)
mainRouter.use("/admin", authenticateUser, requireAdmin, adminRoutes);

// Telegram calls the webhook itself (no user login), so it is registered
// BEFORE the protected /telegram routes. It checks a secret header instead.
mainRouter.post("/telegram/webhook", telegramWebhookController);
mainRouter.use("/telegram", authenticateUser, telegramRoutes);
