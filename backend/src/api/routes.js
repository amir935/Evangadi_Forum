import express from 'express';
import authRoutes from './auth/routes/auth.routes.js';
import questionRoutes from '../questions/routes/question.routes.js'

export const mainRouter = express.Router();

// Authentication routes
mainRouter.use('/auth', authRoutes);
mainRouter.use("/questions", authenticateUser, questionRoutes);
mainRouter.use("/rag", authenticateUser, ragRoutes);
mainRouter.use("/ai", authenticateUser, aiRoute);
