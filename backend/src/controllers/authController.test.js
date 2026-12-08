import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import {
  loginUser,
  resetPassword,
  verifyResetOtp,
} from './authController.js';
import {
  OTP_EXPIRY_MS,
  hashValue,
} from '../utils/passwordResetOtp.js';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

test('verifyResetOtp -> resetPassword -> loginUser updates password and authenticates new password', async () => {
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests';
  process.env.JWT_EXPIRE = '1d';

  const originalFindOne = User.findOne;

  const initialSalt = await bcrypt.genSalt(10);
  const initialHash = await bcrypt.hash('OldPass123', initialSalt);
  const otp = '654321';

  const storedUser = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Test User',
    email: 'testuser@example.com',
    role: 'user',
    password: initialHash,
    resetPasswordOtpHash: hashValue(otp),
    resetPasswordOtpExpire: new Date(Date.now() + OTP_EXPIRY_MS),
    resetPasswordOtpAttempts: 0,
    async matchPassword(enteredPassword) {
      return bcrypt.compare(enteredPassword, this.password);
    },
    async save() {
      if (this.password && !this.password.startsWith('$2')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
      }
      return this;
    },
  };

  const makeQuery = (result) => ({
    select() {
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  });

  User.findOne = (filter) => {
    if (filter.email) {
      const emailMatch =
        filter.email instanceof RegExp
          ? filter.email.test(storedUser.email)
          : filter.email === storedUser.email;
      return makeQuery(emailMatch ? storedUser : null);
    }

    if (filter.resetPasswordToken) {
      const tokenValid =
        filter.resetPasswordToken === storedUser.resetPasswordToken &&
        storedUser.resetPasswordExpire &&
        storedUser.resetPasswordExpire.getTime() > Date.now();
      return makeQuery(tokenValid ? storedUser : null);
    }

    return makeQuery(null);
  };

  try {
    // 1. Verify OTP
    const verifyRes = createMockRes();
    await verifyResetOtp(
      { body: { email: ' TestUser@Example.com ', otp } },
      verifyRes
    );

    assert.equal(verifyRes.statusCode, 200);
    assert.equal(verifyRes.body.success, true);
    const resetToken = verifyRes.body.data.resetToken;
    assert.ok(resetToken);

    // 2. Update password via resetPassword
    const resetRes = createMockRes();
    await resetPassword(
      { params: {}, body: { resetToken, password: 'NewPassword789' } },
      resetRes
    );

    assert.equal(resetRes.statusCode, 200);
    assert.equal(resetRes.body.success, true);
    assert.equal(resetRes.body.data.email, 'testuser@example.com');
    assert.equal(storedUser.resetPasswordToken, undefined);
    assert.equal(storedUser.resetPasswordOtpHash, undefined);

    // 3. Old password must fail with 401
    const oldLoginRes = createMockRes();
    await loginUser(
      { body: { email: 'testuser@example.com', password: 'OldPass123' } },
      oldLoginRes
    );
    assert.equal(oldLoginRes.statusCode, 401);

    // 4. New password must succeed (even with uppercase/space email)
    const newLoginRes = createMockRes();
    await loginUser(
      { body: { email: '  TestUser@Example.COM ', password: 'NewPassword789' } },
      newLoginRes
    );
    assert.equal(newLoginRes.statusCode, 200);
    assert.equal(newLoginRes.body.success, true);
    assert.ok(newLoginRes.body.data.token);
  } finally {
    User.findOne = originalFindOne;
  }
});
