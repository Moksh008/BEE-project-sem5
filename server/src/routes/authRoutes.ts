import { Router } from 'express';
import {
  registerUser,
  loginWithPassword,
  requestLoginOtp,
  verifyLoginOtp,
  syncUser,
  getUserProfile,
} from '../controllers/authController.js';
import { verifyAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', registerUser);
router.post('/login', loginWithPassword);
router.post('/login-otp/request', requestLoginOtp);
router.post('/login-otp/verify', verifyLoginOtp);
router.post('/sync', verifyAuth, syncUser);
router.get('/me', verifyAuth, getUserProfile);

export default router;
