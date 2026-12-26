const express = require('express');
const {
  registerUser,
  loginUser,
  getMe,
  logoutUser,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const {
  otpRequestLimiter,
  otpVerifyLimiter,
  resetPasswordLimiter,
} = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.post('/logout', protect, logoutUser);

router.post('/forgot-password', otpRequestLimiter, forgotPassword);
router.post('/verify-reset-otp', otpVerifyLimiter, verifyResetOtp);
router.post('/reset-password', resetPasswordLimiter, resetPassword);

module.exports = router;
