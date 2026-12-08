import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import axios from '../api/axios';
import { clearAuthState } from '../features/auth/authSlice';
import { shopDetails } from '../data/shopDetails';

const OTP_LENGTH = 6;
const DEFAULT_OTP_EXPIRY_SECONDS = 5 * 60;
const DEFAULT_RESEND_COOLDOWN_SECONDS = 60;

const formatTime = (totalSeconds) => {
  const safeSeconds = Math.max(0, totalSeconds);
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const ForgotPassword = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [step, setStep] = useState('email'); // 'email' | 'otp' | 'password' | 'success'
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [resetToken, setResetToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [otpExpiresIn, setOtpExpiresIn] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const otpInputRefs = useRef([]);

  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
    formState: { errors: emailErrors },
  } = useForm();

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    getValues,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors },
  } = useForm();

  useEffect(() => {
    if (step !== 'otp' || otpExpiresIn <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, otpExpiresIn]);

  useEffect(() => {
    if (step !== 'otp' || resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 50);
    }
  }, [step]);

  useEffect(() => {
    if (step !== 'success') return undefined;
    const timer = setTimeout(() => {
      navigate('/login', { state: { email } });
    }, 2500);
    return () => clearTimeout(timer);
  }, [step, navigate, email]);

  const handleSendOtp = async (data) => {
    const normalizedEmail = data.email.trim().toLowerCase();
    setLoading(true);
    try {
      const response = await axios.post('/auth/forgot-password', {
        email: normalizedEmail,
      });
      const payload = response.data?.data || {};
      setEmail(normalizedEmail);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpExpiresIn(payload.expiresInSeconds || DEFAULT_OTP_EXPIRY_SECONDS);
      setResendCooldown(
        payload.resendCooldownSeconds || DEFAULT_RESEND_COOLDOWN_SECONDS
      );
      setStep('otp');
      toast.success(
        response.data?.message || 'A 6-digit OTP has been sent to your email'
      );
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfter;
      if (retryAfter) {
        setEmail(normalizedEmail);
        setResendCooldown(retryAfter);
        setStep('otp');
      }
      toast.error(error.response?.data?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending || !email) return;
    setResending(true);
    try {
      const response = await axios.post('/auth/resend-otp', { email });
      const payload = response.data?.data || {};
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpExpiresIn(payload.expiresInSeconds || DEFAULT_OTP_EXPIRY_SECONDS);
      setResendCooldown(
        payload.resendCooldownSeconds || DEFAULT_RESEND_COOLDOWN_SECONDS
      );
      toast.success(response.data?.message || 'A new 6-digit OTP has been sent');
      otpInputRefs.current[0]?.focus();
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfter;
      if (retryAfter) {
        setResendCooldown(retryAfter);
      }
      toast.error(error.response?.data?.message || 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  const handleOtpChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const updated = [...otpDigits];
    updated[index] = digit;
    setOtpDigits(updated);

    if (digit && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedDigits = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, OTP_LENGTH)
      .split('');

    if (pastedDigits.length === 0) return;

    const updated = Array(OTP_LENGTH).fill('');
    pastedDigits.forEach((digit, idx) => {
      updated[idx] = digit;
    });
    setOtpDigits(updated);

    const nextFocusIndex = Math.min(pastedDigits.length, OTP_LENGTH - 1);
    otpInputRefs.current[nextFocusIndex]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const otp = otpDigits.join('');

    if (otp.length !== OTP_LENGTH) {
      toast.error('Please enter the complete 6-digit OTP');
      return;
    }

    if (otpExpiresIn <= 0) {
      toast.error('This OTP has expired. Please request a new OTP.');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post('/auth/verify-reset-otp', {
        email,
        otp,
      });
      const token = response.data?.data?.resetToken;
      if (!token) {
        throw new Error('Missing verification token');
      }
      setResetToken(token);
      resetPasswordForm();
      setStep('password');
      toast.success(response.data?.message || 'OTP verified successfully');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (data) => {
    setLoading(true);
    try {
      const response = await axios.put('/auth/reset-password', {
        resetToken,
        password: data.password,
      });
      localStorage.removeItem('token');
      dispatch(clearAuthState());
      setStep('success');
      toast.success(response.data?.message || 'Password updated successfully!');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const stepIndex =
    step === 'email' ? 1 : step === 'otp' ? 2 : step === 'password' ? 3 : 3;

  return (
    <main className="auth-page min-h-screen w-full bg-[#fbf9fd] text-black grid lg:grid-cols-2 overflow-hidden">
      {/* Left Editorial Brand Panel */}
      <section className="relative hidden h-full overflow-hidden bg-zinc-200 lg:block">
        <motion.div
          animate={{ scale: [1, 1.04, 1] }}
          transition={{
            duration: 24,
            ease: 'linear',
            repeat: Infinity,
            repeatType: 'reverse',
          }}
          className="absolute inset-0 w-full h-full"
        >
          <img
            src="/src/assets/images/img5.png"
            alt="Editorial Brand Spotlight"
            className="h-full w-full object-cover grayscale brightness-95"
          />
        </motion.div>

        <div className="absolute inset-0 bg-black/25 pointer-events-none" />
        <div className="absolute left-12 top-12 text-white z-10">
          <p className="font-poppins text-7xl font-bold leading-none tracking-normal drop-shadow-lg xl:text-8xl">
            {shopDetails.name}
          </p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-white/90">
            Account Recovery & Security
          </p>
        </div>
      </section>

      {/* Right Recovery Form Section */}
      <section className="relative flex min-h-screen items-center justify-center bg-[#fbf9fd] px-6 py-12 sm:px-12 lg:px-16 overflow-y-auto">
        <div className="absolute left-6 top-6 sm:left-12 sm:top-10 z-10">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-600 hover:text-black transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Login</span>
          </Link>
        </div>

        <div className="absolute right-6 top-6 sm:right-12 sm:top-10 z-10">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-black transition-all hover:border-black hover:shadow-sm"
          >
            <span>Sign In</span>
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="w-full max-w-[460px] my-auto pt-10">
          {/* Progress Indicator */}
          {step !== 'success' && (
            <div className="mb-6 flex items-center gap-2">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    item <= stepIndex ? 'bg-zinc-950' : 'bg-zinc-200'
                  }`}
                />
              ))}
            </div>
          )}

          {step === 'email' && (
            <motion.div
              key="email-step"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="mb-8">
                <span className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-600 mb-4">
                  <Mail className="h-3.5 w-3.5" />
                  Step 1 of 3
                </span>
                <h1 className="text-3xl font-poppins font-bold text-black tracking-tight sm:text-4xl">
                  Forgot Password
                </h1>
                <p className="mt-3 text-sm sm:text-base text-zinc-600">
                  Enter your account email address and we will send a 6-digit
                  verification OTP from {shopDetails.name}.
                </p>
              </div>

              <form
                onSubmit={handleEmailSubmit(handleSendOtp)}
                className="space-y-6"
              >
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-700">
                    Email Address
                  </label>
                  <input
                    {...registerEmail('email', {
                      required: 'Email is required',
                      pattern: {
                        value: /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/,
                        message: 'Invalid email address',
                      },
                    })}
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3.5 text-sm text-black placeholder-zinc-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-all"
                  />
                  {emailErrors.email && (
                    <p className="text-red-600 text-xs mt-1.5 font-medium">
                      {emailErrors.email.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-zinc-950 py-4 text-white font-semibold hover:bg-black transition-all uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
                >
                  {loading ? 'Sending OTP...' : 'Send 6-Digit OTP'}
                </button>
              </form>
            </motion.div>
          )}

          {step === 'otp' && (
            <motion.div
              key="otp-step"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="mb-8">
                <span className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-600 mb-4">
                  <KeyRound className="h-3.5 w-3.5" />
                  Step 2 of 3
                </span>
                <h1 className="text-3xl font-poppins font-bold text-black tracking-tight sm:text-4xl">
                  Verify 6-Digit OTP
                </h1>
                <p className="mt-3 text-sm sm:text-base text-zinc-600">
                  Enter the 6-digit code sent by{' '}
                  <span className="font-semibold text-black">
                    {shopDetails.name}
                  </span>{' '}
                  to <span className="font-semibold text-black">{email}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setStep('email')}
                  className="mt-2 text-xs font-semibold text-zinc-600 hover:text-black underline underline-offset-4"
                >
                  Change email address
                </button>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-6">
                <div>
                  <label className="mb-3 block text-sm font-medium text-zinc-700">
                    Verification Code
                  </label>
                  <div
                    className="grid grid-cols-6 gap-2.5 sm:gap-3"
                    onPaste={handleOtpPaste}
                  >
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          otpInputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        aria-label={`OTP digit ${index + 1}`}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className="h-12 sm:h-14 w-full rounded-xl border border-zinc-300 bg-white text-center text-lg sm:text-xl font-bold text-black focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-all"
                      />
                    ))}
                  </div>
                </div>

                {/* 5-minute expiry & resend controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <Clock
                      className={`h-4 w-4 ${
                        otpExpiresIn > 0 ? 'text-zinc-600' : 'text-red-600'
                      }`}
                    />
                    {otpExpiresIn > 0 ? (
                      <span className="text-zinc-700">
                        OTP expires in{' '}
                        <strong className="font-mono text-black">
                          {formatTime(otpExpiresIn)}
                        </strong>
                      </span>
                    ) : (
                      <span className="font-medium text-red-600">
                        OTP expired. Please resend a new code.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || resending}
                    className="inline-flex items-center gap-1.5 font-semibold text-black hover:underline underline-offset-4 disabled:text-zinc-400 disabled:no-underline disabled:cursor-not-allowed"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`}
                    />
                    {resending
                      ? 'Sending...'
                      : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend OTP'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={
                    loading ||
                    otpDigits.join('').length !== OTP_LENGTH ||
                    otpExpiresIn <= 0
                  }
                  className="w-full rounded-xl bg-zinc-950 py-4 text-white font-semibold hover:bg-black transition-all uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
                >
                  {loading ? 'Verifying OTP...' : 'Verify OTP'}
                </button>
              </form>
            </motion.div>
          )}

          {step === 'password' && (
            <motion.div
              key="password-step"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div className="mb-8">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700 mb-4">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Step 3 of 3 — OTP Verified
                </span>
                <h1 className="text-3xl font-poppins font-bold text-black tracking-tight sm:text-4xl">
                  Set New Password
                </h1>
                <p className="mt-3 text-sm sm:text-base text-zinc-600">
                  Create a strong new password for{' '}
                  <span className="font-semibold text-black">{email}</span>.
                </p>
              </div>

              <form
                onSubmit={handlePasswordSubmit(handleUpdatePassword)}
                className="space-y-5"
              >
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-700">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      {...registerPassword('password', {
                        required: 'New password is required',
                        minLength: {
                          value: 6,
                          message: 'Password must be at least 6 characters',
                        },
                      })}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Enter new password"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3.5 pr-12 text-sm text-black placeholder-zinc-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-black"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordErrors.password && (
                    <p className="text-red-600 text-xs mt-1.5 font-medium">
                      {passwordErrors.password.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-700">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      {...registerPassword('confirmPassword', {
                        required: 'Please confirm your new password',
                        validate: (value) =>
                          value === getValues('password') ||
                          'Passwords do not match',
                      })}
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Confirm new password"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3.5 pr-12 text-sm text-black placeholder-zinc-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-black"
                      aria-label={
                        showConfirmPassword ? 'Hide password' : 'Show password'
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordErrors.confirmPassword && (
                    <p className="text-red-600 text-xs mt-1.5 font-medium">
                      {passwordErrors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-zinc-950 py-4 text-white font-semibold hover:bg-black transition-all uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
                >
                  {loading ? 'Updating Password...' : 'Update Password'}
                </button>
              </form>
            </motion.div>
          )}

          {step === 'success' && (
            <motion.div
              key="success-step"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm"
            >
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-poppins font-bold text-black">
                Password Updated
              </h2>
              <p className="mt-2 text-sm text-zinc-600">
                Your {shopDetails.name} password has been reset successfully.
                Redirecting you to the login page...
              </p>
              <Link
                to="/login"
                state={{ email }}
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-zinc-950 py-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-black transition-all"
              >
                Go to Login Now
              </Link>
            </motion.div>
          )}
        </div>
      </section>
    </main>
  );
};

export default ForgotPassword;
