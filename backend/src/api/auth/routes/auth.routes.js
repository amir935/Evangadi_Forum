import express from 'express';
import {
  registerController,
  loginController,
  requestPasswordResetController,
  resetPasswordController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
} from '../validations/auth.validation.js';
import { rateLimit } from 'express-rate-limit';

const router = express.Router();

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    msg: 'Too many reset requests. Please try again later.',
  },
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    msg: 'Too many reset attempts. Please try again later.',
  },
});

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', registerValidation, registerController);

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and get token
 * @access Public
 */
router.post('/login', loginValidation, loginController);

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  forgotPasswordValidation,
  requestPasswordResetController,
);

router.post(
  '/reset-password',
  resetPasswordLimiter,
  resetPasswordValidation,
  resetPasswordController,
);

export default router;
