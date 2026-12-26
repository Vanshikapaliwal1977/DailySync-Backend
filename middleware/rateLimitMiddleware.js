const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const emailAndIpKey = (req) => {
  const ip = ipKeyGenerator(req.ip || '');
  const email = String(req.body?.email || '').trim().toLowerCase();
  return email ? `${ip}:${email}` : ip;
};

/**
 * Limits OTP requests per IP + email to prevent spam/abuse while keeping responses uniform.
 */
const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: emailAndIpKey,
  message: {
    message: 'Too many reset code requests. Please wait a few minutes and try again.',
  },
});

/**
 * Limits OTP verification attempts per IP + email to block brute-force guessing.
 */
const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: emailAndIpKey,
  message: {
    message: 'Too many verification attempts. Please request a new code later.',
  },
});

/**
 * Limits password reset submissions per IP + email.
 */
const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: emailAndIpKey,
  message: {
    message: 'Too many password reset attempts. Please try again later.',
  },
});

module.exports = {
  otpRequestLimiter,
  otpVerifyLimiter,
  resetPasswordLimiter,
};

