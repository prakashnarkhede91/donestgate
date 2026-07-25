import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as ctrl from './auth.controller';
import { authMiddleware } from '../../middleware/auth.middleware';
import { env } from '../../config/env';

const router = Router();

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: env.rateLimit.authWindowMs,   // 10 minutes
  max:      env.rateLimit.authMax,        // 5 attempts
  message:  { success: false, message: 'Too many auth attempts. Try again in 10 minutes.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

/**
 * POST /api/v1/auth/send-otp
 * Send OTP to a phone number
 */
router.post('/send-otp', authLimiter, ctrl.sendOtp);

/**
 * POST /api/v1/auth/verify-otp
 * Verify OTP and issue JWT tokens
 */
router.post('/verify-otp', authLimiter, ctrl.verifyOtp);

/**
 * POST /api/v1/auth/refresh-token
 * Issue new access + refresh tokens
 */
router.post('/refresh-token', ctrl.refreshToken);

/**
 * POST /api/v1/auth/logout
 * Revoke refresh token (requires auth)
 */
router.post('/logout', authMiddleware, ctrl.logout);

/**
 * GET /api/v1/auth/me
 * Get current user profile
 */
router.get('/me', authMiddleware, ctrl.getMe);

export default router;
