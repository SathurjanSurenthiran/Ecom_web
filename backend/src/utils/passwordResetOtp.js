import crypto from 'crypto';

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_RESEND_COOLDOWN_MS = OTP_RESEND_COOLDOWN_SECONDS * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TOKEN_EXPIRY_MS = 10 * 60 * 1000;

/**
 * Generates a cryptographically random 6-digit numeric OTP.
 */
export const generateSixDigitOtp = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Hashes a value with SHA-256 for safe database storage.
 */
export const hashValue = (value) => {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
};

/**
 * Compares a plaintext OTP against its stored SHA-256 hex digest in constant time.
 */
export const verifyHashedOtp = (otp, expectedHash) => {
  if (!otp || !expectedHash) return false;
  const otpHash = hashValue(otp);
  const actualBuf = Buffer.from(otpHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

/**
 * Returns remaining cooldown seconds if an OTP was sent recently, otherwise 0.
 */
export const getResendCooldownRemaining = (lastSentAt, now = Date.now()) => {
  if (!lastSentAt) return 0;
  const elapsed = now - new Date(lastSentAt).getTime();
  if (elapsed >= OTP_RESEND_COOLDOWN_MS) return 0;
  return Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Builds the subject, plain-text, and HTML content for the password reset OTP email.
 */
export const buildPasswordResetOtpEmail = ({
  otp,
  shopName = process.env.SHOP_NAME || 'FitFlex',
  userName = 'Customer',
  expiresInMinutes = OTP_EXPIRY_MINUTES,
}) => {
  const safeShopName = shopName.trim() || 'FitFlex';
  const htmlShopName = escapeHtml(safeShopName);
  const htmlUserName = escapeHtml(userName);
  const htmlOtp = escapeHtml(otp);
  const subject = `${safeShopName} - Password Reset OTP (Expires in ${expiresInMinutes} Minutes)`;

  const text = [
    `Hello ${userName},`,
    '',
    `You requested a password reset for your ${safeShopName} account.`,
    `Your 6-digit verification OTP is: ${otp}`,
    '',
    `This OTP was sent by ${safeShopName} and expires in ${expiresInMinutes} minutes.`,
    'If you did not request a password reset, please ignore this email.',
    '',
    `Regards,`,
    `${safeShopName} Team`,
  ].join('\n');

  const html = `
    <div style="font-family: 'Inter', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background-color: #fbf9fd; border: 1px solid #e4e4e7; border-radius: 16px; color: #18181b;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; color: #09090b;">${htmlShopName}</h1>
        <p style="margin: 6px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.18em; color: #71717a;">Password Reset Verification</p>
      </div>

      <p style="font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
        Hello ${htmlUserName},
      </p>
      <p style="font-size: 15px; line-height: 1.6; margin: 0 0 24px; color: #3f3f46;">
        Use the following 6-digit One-Time Password (OTP) sent by <strong>${htmlShopName}</strong> to verify your account and reset your password:
      </p>

      <div style="background-color: #ffffff; border: 1px solid #d4d4d8; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
        <span style="display: inline-block; font-size: 32px; font-weight: 700; letter-spacing: 10px; color: #09090b; font-family: monospace;">${htmlOtp}</span>
      </div>

      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 12px; color: #18181b;">
        <strong>Important:</strong> This OTP expires in <strong>${expiresInMinutes} minutes</strong>. Please do not share this code with anyone.
      </p>
      <p style="font-size: 13px; line-height: 1.6; margin: 0 0 24px; color: #71717a;">
        If you did not request a password reset from ${htmlShopName}, you can safely ignore this email.
      </p>

      <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 24px 0;" />
      <p style="font-size: 12px; color: #71717a; text-align: center; margin: 0;">
        Sent by ${htmlShopName}
      </p>
    </div>
  `;

  return { subject, text, html, shopName: safeShopName };
};
