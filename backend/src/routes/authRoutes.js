import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  registerUser,
  loginUser,
  getMe,
  changePassword,
  forgotPassword,
  resendPasswordResetOtp,
  verifyResetOtp,
  resetPassword,
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many OTP requests. Please try again after 15 minutes.',
  },
});

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.put('/change-password', protect, changePassword);
router.post('/forgot-password', otpLimiter, forgotPassword);
router.post('/resend-otp', otpLimiter, resendPasswordResetOtp);
router.post('/verify-reset-otp', otpLimiter, verifyResetOtp);
router.put('/reset-password', resetPassword);
router.put('/reset-password/:token', resetPassword);

export default router;
