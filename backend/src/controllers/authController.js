import User from '../models/User.js';
import generateToken from '../utils/generateToken.js';
import sendEmail from '../utils/sendEmail.js';
import crypto from 'crypto';
import {
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  RESET_TOKEN_EXPIRY_MS,
  buildPasswordResetOtpEmail,
  generateSixDigitOtp,
  getResendCooldownRemaining,
  hashValue,
  verifyHashedOtp,
} from '../utils/passwordResetOtp.js';

const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

const escapeRegExp = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findUserByEmail = async (rawEmail, selectClause = '') => {
  const email = normalizeEmail(rawEmail);
  if (!email) return null;

  let query = User.findOne({ email });
  if (selectClause) query = query.select(selectClause);
  let user = await query;

  if (!user) {
    let fallbackQuery = User.findOne({
      email: new RegExp(`^${escapeRegExp(email)}$`, 'i'),
    });
    if (selectClause) fallbackQuery = fallbackQuery.select(selectClause);
    user = await fallbackQuery;
  }

  return user;
};

export const registerUser = async (req, res) => {
  try {
    const { name, password } = req.body;
    const email = normalizeEmail(req.body.email);

    const userExists = await findUserByEmail(email);
    if (userExists) {
      return res
        .status(400)
        .json({ success: false, message: 'User already exists' });
    }

    const user = await User.create({
      name,
      email,
      password,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const user = await findUserByEmail(email, '+password');
    if (!user || !user.password) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid email or password' });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Current password and a new password (min 6 characters) are required',
      });
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: 'User not found' });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: 'Password updated successfully',
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const clearPasswordResetState = (user) => {
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  user.resetPasswordOtpHash = undefined;
  user.resetPasswordOtpExpire = undefined;
  user.resetPasswordOtpAttempts = 0;
  user.resetPasswordOtpLastSentAt = undefined;
};

const issueAndSendPasswordResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) {
      return res
        .status(400)
        .json({ success: false, message: 'Email address is required' });
    }

    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email address',
      });
    }

    const retryAfter = getResendCooldownRemaining(user.resetPasswordOtpLastSentAt);
    if (retryAfter > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${retryAfter} seconds before requesting a new OTP.`,
        retryAfter,
      });
    }

    const otp = generateSixDigitOtp();
    user.resetPasswordOtpHash = hashValue(otp);
    user.resetPasswordOtpExpire = new Date(Date.now() + OTP_EXPIRY_MS);
    user.resetPasswordOtpAttempts = 0;
    user.resetPasswordOtpLastSentAt = new Date();
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save({ validateBeforeSave: false });

    const { subject, text, html, shopName } = buildPasswordResetOtpEmail({
      otp,
      userName: user.name,
    });

    try {
      await sendEmail({
        email: user.email,
        subject,
        text,
        html,
        fromName: shopName,
      });
    } catch (emailError) {
      clearPasswordResetState(user);
      await user.save({ validateBeforeSave: false });
      return res.status(500).json({
        success: false,
        message:
          emailError.message ||
          'Failed to send OTP email. Please try again later.',
      });
    }

    res.json({
      success: true,
      message: 'A 6-digit verification OTP has been sent to your email.',
      data: {
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const forgotPassword = async (req, res) => {
  return issueAndSendPasswordResetOtp(req, res);
};

export const resendPasswordResetOtp = async (req, res) => {
  return issueAndSendPasswordResetOtp(req, res);
};

export const verifyResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = String(req.body.otp || '').trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email and 6-digit OTP.',
      });
    }

    const user = await findUserByEmail(email);
    if (
      !user ||
      !user.resetPasswordOtpHash ||
      !user.resetPasswordOtpExpire ||
      user.resetPasswordOtpExpire.getTime() <= Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: 'OTP has expired or is invalid. Please request a new OTP.',
      });
    }

    if ((user.resetPasswordOtpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      clearPasswordResetState(user);
      await user.save({ validateBeforeSave: false });
      return res.status(429).json({
        success: false,
        message: 'Too many failed OTP attempts. Please request a new OTP.',
      });
    }

    const isValid = verifyHashedOtp(otp, user.resetPasswordOtpHash);
    if (!isValid) {
      user.resetPasswordOtpAttempts = (user.resetPasswordOtpAttempts || 0) + 1;
      const attemptsLeft = OTP_MAX_ATTEMPTS - user.resetPasswordOtpAttempts;

      if (attemptsLeft <= 0) {
        clearPasswordResetState(user);
        await user.save({ validateBeforeSave: false });
        return res.status(429).json({
          success: false,
          message: 'Too many failed OTP attempts. Please request a new OTP.',
        });
      }

      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: `Invalid OTP. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`,
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = hashValue(resetToken);
    user.resetPasswordExpire = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);
    user.resetPasswordOtpHash = undefined;
    user.resetPasswordOtpExpire = undefined;
    user.resetPasswordOtpAttempts = 0;
    user.resetPasswordOtpLastSentAt = undefined;

    await user.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: 'OTP verified successfully. You can now set a new password.',
      data: {
        resetToken,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const token = req.params.token || req.body.resetToken || req.body.token;
    const { password } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Reset verification token is required.',
      });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    const resetPasswordToken = hashValue(token);

    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    }).select('+password');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired verification session. Please verify OTP again.',
      });
    }

    user.password = password;
    clearPasswordResetState(user);
    await user.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: 'Password updated successfully. Please log in with your new password.',
      data: {
        email: user.email,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};