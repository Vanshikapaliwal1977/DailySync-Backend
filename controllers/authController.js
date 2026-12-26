const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const PasswordResetOtp = require('../models/PasswordResetOtp');
const { isSmtpConfigured, sendPasswordResetOtp } = require('../utils/mailer');

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const GENERIC_OTP_SENT_MESSAGE =
  'If an account with that email exists, a 6-digit verification code has been sent.';

const hashResetToken = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

/**
 * Generates a signed JWT for the given user ID.
 */
const generateToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

const formatUserResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
});

/**
 * POST /api/auth/register
 * Registers a new user account and returns a JWT.
 */
const registerUser = async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const trimmedName = String(name).trim();
    const normalizedEmail = String(email).trim().toLowerCase();
    const rawPassword = String(password);

    if (trimmedName.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters' });
    }

    if (rawPassword.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: rawPassword,
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstMessage = Object.values(error.errors)[0]?.message || 'Invalid user data';
      return res.status(400).json({ message: firstMessage });
    }
    return next(error);
  }
};

/**
 * POST /api/auth/login
 * Authenticates an existing user and returns a JWT.
 */
const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(String(password));
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/auth/me
 * Returns the currently authenticated user profile.
 */
const getMe = async (req, res) => {
  return res.status(200).json({
    user: formatUserResponse(req.user),
  });
};

/**
 * POST /api/auth/logout
 * Confirms logout; JWT invalidation is handled client-side by removing the token.
 */
const logoutUser = async (req, res) => {
  return res.status(200).json({ message: 'Logged out successfully' });
};

/**
 * POST /api/auth/forgot-password
 * Generates a 6-digit OTP, stores its hash with 10-minute expiry, and emails it.
 * Never reveals whether the email address is registered.
 */
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    if (!isSmtpConfigured()) {
      return res.status(503).json({
        message: 'Email service is not configured. Please contact support.',
      });
    }

    const user = await User.findOne({ email: normalizedEmail }).select('_id name email').lean();
    if (!user) {
      return res.status(200).json({ message: GENERIC_OTP_SENT_MESSAGE });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const now = new Date();

    await PasswordResetOtp.updateMany(
      { email: normalizedEmail, usedAt: null },
      { $set: { usedAt: now } }
    );

    const otpRecord = await PasswordResetOtp.create({
      userId: user._id,
      email: normalizedEmail,
      otpHash,
      expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    });

    try {
      await sendPasswordResetOtp({
        to: user.email,
        name: user.name,
        otp,
      });
    } catch (mailErr) {
      await PasswordResetOtp.updateOne(
        { _id: otpRecord._id },
        { $set: { usedAt: new Date() } }
      );
      console.error('Failed to send password reset email:', mailErr.message);
      return res.status(500).json({
        message: 'Could not send verification email. Please try again later.',
      });
    }

    return res.status(200).json({ message: GENERIC_OTP_SENT_MESSAGE });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/verify-reset-otp
 * Verifies the 6-digit OTP and returns a short-lived single-use resetToken.
 */
const verifyResetOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Please enter the 6-digit verification code' });
    }

    const record = await PasswordResetOtp.findOne({
      email: normalizedEmail,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!record || record.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(400).json({ message: 'Invalid or expired verification code' });
    }

    const isMatch = await bcrypt.compare(cleanOtp, record.otpHash);
    if (!isMatch) {
      record.attempts += 1;
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        record.usedAt = new Date();
      }
      await record.save();
      return res.status(400).json({ message: 'Invalid or expired verification code' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    record.verifiedAt = new Date();
    record.resetTokenHash = hashResetToken(resetToken);
    await record.save();

    return res.status(200).json({
      message: 'Verification code confirmed',
      resetToken,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/reset-password
 * Resets the user's password after OTP verification and prevents token/OTP reuse.
 */
const resetPassword = async (req, res, next) => {
  try {
    const { email, resetToken, newPassword, confirmPassword } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawToken = String(resetToken || '').trim();
    const rawPassword = String(newPassword || '');

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail) || !rawToken) {
      return res.status(400).json({ message: 'Invalid reset request. Please start over.' });
    }

    if (rawPassword.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    if (confirmPassword !== undefined && rawPassword !== String(confirmPassword)) {
      return res.status(400).json({ message: 'Passwords do not match' });
    }

    const resetTokenHash = hashResetToken(rawToken);
    const now = new Date();

    const record = await PasswordResetOtp.findOneAndUpdate(
      {
        email: normalizedEmail,
        resetTokenHash,
        usedAt: null,
        verifiedAt: { $ne: null },
        expiresAt: { $gt: now },
      },
      {
        $set: { usedAt: now, resetTokenHash: null },
      },
      { new: true }
    );

    if (!record) {
      return res.status(400).json({
        message: 'Invalid or expired reset session. Please request a new code.',
      });
    }

    const user = await User.findById(record.userId).select('+password');
    if (!user) {
      return res.status(400).json({
        message: 'Invalid or expired reset session. Please request a new code.',
      });
    }

    user.password = rawPassword;
    await user.save();

    await PasswordResetOtp.updateMany(
      { email: normalizedEmail, usedAt: null },
      { $set: { usedAt: now, resetTokenHash: null } }
    );

    return res.status(200).json({
      message: 'Password reset successful. You can now log in.',
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstMessage = Object.values(error.errors)[0]?.message || 'Invalid password';
      return res.status(400).json({ message: firstMessage });
    }
    return next(error);
  }
};

module.exports = {
  registerUser,
  loginUser,
  getMe,
  logoutUser,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
};
