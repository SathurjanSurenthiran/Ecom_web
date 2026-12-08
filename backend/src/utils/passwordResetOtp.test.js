import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_SECONDS,
  buildPasswordResetOtpEmail,
  generateSixDigitOtp,
  getResendCooldownRemaining,
  hashValue,
  verifyHashedOtp,
} from './passwordResetOtp.js';

test('generateSixDigitOtp produces a 6-digit numeric string', () => {
  for (let i = 0; i < 50; i += 1) {
    const otp = generateSixDigitOtp();
    assert.match(otp, /^\d{6}$/);
    const numeric = Number(otp);
    assert.ok(numeric >= 100000 && numeric <= 999999);
  }
});

test('verifyHashedOtp validates matching OTP and rejects wrong OTP', () => {
  const otp = '482910';
  const storedHash = hashValue(otp);

  assert.equal(verifyHashedOtp('482910', storedHash), true);
  assert.equal(verifyHashedOtp('482911', storedHash), false);
  assert.equal(verifyHashedOtp('', storedHash), false);
});

test('OTP expiry constants are set to 5 minutes', () => {
  assert.equal(OTP_EXPIRY_MINUTES, 5);
  assert.equal(OTP_EXPIRY_MS, 5 * 60 * 1000);
});

test('getResendCooldownRemaining returns remaining seconds within cooldown window', () => {
  const now = 1_700_000_000_000;
  const sent15sAgo = new Date(now - 15_000);
  const sent65sAgo = new Date(now - 65_000);

  assert.equal(
    getResendCooldownRemaining(sent15sAgo, now),
    OTP_RESEND_COOLDOWN_SECONDS - 15
  );
  assert.equal(getResendCooldownRemaining(sent65sAgo, now), 0);
  assert.equal(getResendCooldownRemaining(null, now), 0);
});

test('buildPasswordResetOtpEmail includes shop name, 6-digit OTP, and 5-minute expiry', () => {
  const result = buildPasswordResetOtpEmail({
    otp: '123456',
    shopName: 'FitFlex',
    userName: 'Sathu',
  });

  assert.match(result.subject, /FitFlex/);
  assert.match(result.subject, /5 Minutes/i);
  assert.match(result.text, /123456/);
  assert.match(result.text, /FitFlex/);
  assert.match(result.text, /5 minutes/i);
  assert.match(result.html, /123456/);
  assert.match(result.html, /FitFlex/);
  assert.match(result.html, /5 minutes/i);
});
