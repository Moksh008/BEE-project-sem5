import { Router } from 'express';
import {
  registerUser,
  verifyRegistrationOtp,
  loginWithPassword,
  requestLoginOtp,
  verifyLoginOtp,
  requestPasswordReset,
  confirmPasswordReset,
  changePassword,
  getUserProfile,
} from '../controllers/authController.js';
import { requireAuth, verifyAuth } from '../middleware/auth.js';
import { createIpRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

const authOtpRequestLimiter = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many OTP or registration requests from this IP. Please try again later.',
});

const authVerifyAndLoginLimiter = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many authentication attempts from this IP. Please try again later.',
});

router.post('/register', authOtpRequestLimiter, registerUser);
router.post('/register/verify', authVerifyAndLoginLimiter, verifyRegistrationOtp);
router.post('/login', authVerifyAndLoginLimiter, loginWithPassword);
router.post('/login-otp/request', authOtpRequestLimiter, requestLoginOtp);
router.post('/login-otp/verify', authVerifyAndLoginLimiter, verifyLoginOtp);
router.post('/password-reset/request', authOtpRequestLimiter, requestPasswordReset);
router.post('/password-reset/confirm', authVerifyAndLoginLimiter, confirmPasswordReset);
router.post('/change-password', authVerifyAndLoginLimiter, requireAuth, changePassword);
router.get('/me', verifyAuth, getUserProfile);

export default router;
