import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Lock,
  Mail,
  KeyRound,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Zap,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GlobalStyles, ChartPatterns, PopCard, SketchButton } from '../components/ui/PaperPop';
import { HandDrawnFilters } from '../components/ui/HandDrawn';

type AuthMode = 'otp' | 'password' | 'register' | 'reset';

export default function LoginPage(): React.ReactElement {
  const navigate = useNavigate();
  const {
    requestRegistrationOtp,
    verifyRegistrationOtp,
    loginWithPassword,
    requestLoginOtp,
    verifyLoginOtp,
    requestPasswordReset,
    confirmPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('otp');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [registerOtpSent, setRegisterOtpSent] = useState(false);
  const [resetOtpSent, setResetOtpSent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorMessage('');
    setInfoMessage('');
    setPassword('');
    setOtp('');
    if (next !== 'otp') setOtpSent(false);
    if (next !== 'register') setRegisterOtpSent(false);
    if (next !== 'reset') setResetOtpSent(false);
  }

  async function handleOtpSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');
    setInfoMessage('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (!otpSent) {
        const msg = await requestLoginOtp(trimmedEmail);
        setOtpSent(true);
        setInfoMessage(msg);
      } else {
        if (!/^\d{6}$/.test(otp.trim())) {
          setErrorMessage('Enter the 6-digit OTP sent to your email.');
          return;
        }
        await verifyLoginOtp(trimmedEmail, otp.trim());
        navigate('/dashboard', { replace: true });
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'OTP authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');
    setInfoMessage('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail) || !password) {
      setErrorMessage('Enter your registered email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithPassword(trimmedEmail, password);
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid email or password.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');
    setInfoMessage('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!registerOtpSent) {
      if (trimmedName.length < 2) {
        setErrorMessage('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }

      setIsSubmitting(true);
      try {
        const msg = await requestRegistrationOtp(trimmedName, trimmedEmail, password);
        setRegisterOtpSent(true);
        setOtp('');
        setInfoMessage(msg);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Could not send registration verification OTP.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMessage('Enter the 6-digit verification OTP sent to your email.');
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyRegistrationOtp(trimmedEmail, otp.trim());
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not verify registration OTP.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResetSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');
    setInfoMessage('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!resetOtpSent) {
      setIsSubmitting(true);
      try {
        const msg = await requestPasswordReset(trimmedEmail);
        setResetOtpSent(true);
        setOtp('');
        setPassword('');
        setInfoMessage(msg);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Could not send password reset OTP.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMessage('Enter the 6-digit password reset OTP sent to your email.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('New password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmPasswordReset(trimmedEmail, otp.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not reset password.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between bg-[#fdfbf7] font-sans text-[#1e1e1e] selection:bg-yellow-300 selection:text-black">
      <GlobalStyles />
      <ChartPatterns />
      <HandDrawnFilters />

      {/* Top Navbar */}
      <header className="sticky top-0 z-50 flex w-full items-center justify-between px-6 md:px-12 py-5 bg-[#fdfbf7]/90 backdrop-blur-md border-b-[3px] border-black">
        <Link to="/" className="flex items-center gap-3">
          <div className="p-2 bg-yellow-300 border-[2.5px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]">
            <Zap className="w-6 h-6 text-black fill-black" />
          </div>
          <span className="text-2xl font-black tracking-tight">
            Quiz<span className="underline decoration-yellow-400 decoration-wavy">Master</span>
          </span>
        </Link>
        <Link to="/" className="text-sm font-bold hover:underline flex items-center gap-1">
          ← Back to Home
        </Link>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-12 flex flex-col justify-center items-center">
        <div className="w-full">
          <div className="mb-6 text-center">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-yellow-200 border-[2.5px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000] font-sketch font-bold text-xs uppercase tracking-widest">
              <Sparkles size={14} className="text-amber-600" /> Student & Admin Portal
            </span>
          </div>

          <PopCard color="bg-white" className="p-8 md:p-12 shadow-[8px_8px_0px_#000]">
            <div className="text-center mb-6">
              <h1 className="text-3xl md:text-5xl font-black tracking-tight mb-2">
                {mode === 'register'
                  ? 'Create Account'
                  : mode === 'reset'
                    ? 'Set New Password'
                    : 'Welcome Back'}
              </h1>
              <p className="font-sketch text-lg text-black/70">
                {mode === 'otp' && 'Sign in securely with a 6-digit OTP sent to your registered email.'}
                {mode === 'password' && 'Sign in with your registered email and password.'}
                {mode === 'register' &&
                  (registerOtpSent
                    ? 'Verify your email with the 6-digit OTP to activate your account.'
                    : 'Register and verify your email via OTP before activating your account.')}
                {mode === 'reset' &&
                  'Recover your account or set a password for an existing account using Email OTP.'}
              </p>
            </div>

            {/* Auth Mode Tabs */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              <button
                type="button"
                onClick={() => switchMode('otp')}
                className={`py-2.5 px-3 border-[2.5px] border-black font-black text-xs sm:text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                  mode === 'otp' ? 'bg-yellow-300 scale-[1.02]' : 'bg-white hover:bg-yellow-50'
                }`}
              >
                Email OTP Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('password')}
                className={`py-2.5 px-3 border-[2.5px] border-black font-black text-xs sm:text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                  mode === 'password' || mode === 'reset'
                    ? 'bg-yellow-300 scale-[1.02]'
                    : 'bg-white hover:bg-yellow-50'
                }`}
              >
                Password Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2.5 px-3 border-[2.5px] border-black font-black text-xs sm:text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                  mode === 'register' ? 'bg-green-300 scale-[1.02]' : 'bg-white hover:bg-green-50'
                }`}
              >
                Register
              </button>
            </div>

            {errorMessage && (
              <div className="mb-6 p-4 bg-red-100 border-[2.5px] border-black shape-wobble-sm text-sm font-bold text-red-900 flex items-center gap-3 shadow-[2px_2px_0px_#000]">
                <AlertCircle size={18} className="shrink-0 text-red-700" />
                <span>{errorMessage}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-6 p-4 bg-green-100 border-[2.5px] border-black shape-wobble-sm text-sm font-bold text-green-900 flex items-center gap-3 shadow-[2px_2px_0px_#000]">
                <CheckCircle2 size={18} className="shrink-0 text-green-700" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* Mode 1: Email OTP Login */}
            {mode === 'otp' && (
              <form className="space-y-5" onSubmit={handleOtpSubmit}>
                <div>
                  <label htmlFor="otp-email" className="block font-black text-sm uppercase tracking-wider mb-2">
                    Registered Email
                  </label>
                  <div className="relative">
                    <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                    <input
                      id="otp-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (otpSent) {
                          setOtpSent(false);
                          setOtp('');
                        }
                      }}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                      required
                    />
                  </div>
                </div>

                {otpSent && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="otp-code" className="block font-black text-sm uppercase tracking-wider">
                        6-Digit Email OTP
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMessage('');
                          setInfoMessage('');
                          setIsSubmitting(true);
                          try {
                            const msg = await requestLoginOtp(email.trim().toLowerCase());
                            setInfoMessage(msg);
                          } catch (err: any) {
                            setErrorMessage(err?.message || 'Could not resend OTP.');
                          } finally {
                            setIsSubmitting(false);
                          }
                        }}
                        className="text-xs font-black underline text-amber-700 hover:text-black"
                      >
                        Resend OTP
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                      <input
                        id="otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 6-digit OTP"
                        className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-black text-xl tracking-[0.35em] shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                        required
                      />
                    </div>
                  </div>
                )}

                <SketchButton
                  type="submit"
                  variant="primary"
                  icon={ArrowRight}
                  disabled={isSubmitting}
                  className="w-full text-lg py-4 bg-yellow-400 hover:bg-yellow-500 text-black"
                >
                  {isSubmitting
                    ? otpSent
                      ? 'Verifying OTP...'
                      : 'Sending OTP...'
                    : otpSent
                      ? 'Verify OTP & Sign In'
                      : 'Send OTP to Email'}
                </SketchButton>
              </form>
            )}

            {/* Mode 2: Password Login */}
            {mode === 'password' && (
              <form className="space-y-5" onSubmit={handlePasswordSubmit}>
                <div>
                  <label htmlFor="pw-email" className="block font-black text-sm uppercase tracking-wider mb-2">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                    <input
                      id="pw-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="pw-pass" className="block font-black text-sm uppercase tracking-wider">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-black underline text-amber-700 hover:text-black"
                    >
                      Forgot / Set Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                    <input
                      id="pw-pass"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                      required
                    />
                  </div>
                </div>

                <SketchButton
                  type="submit"
                  variant="primary"
                  icon={ArrowRight}
                  disabled={isSubmitting}
                  className="w-full text-lg py-4 bg-yellow-400 hover:bg-yellow-500 text-black"
                >
                  {isSubmitting ? 'Signing In...' : 'Sign In to Dashboard'}
                </SketchButton>
              </form>
            )}

            {/* Mode 3: Registration with Mandatory Email OTP */}
            {mode === 'register' && (
              <form className="space-y-5" onSubmit={handleRegisterSubmit}>
                {!registerOtpSent ? (
                  <>
                    <div>
                      <label htmlFor="reg-name" className="block font-black text-sm uppercase tracking-wider mb-2">
                        Full Name
                      </label>
                      <div className="relative">
                        <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                        <input
                          id="reg-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          placeholder="Enter your full name"
                          className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="block font-black text-sm uppercase tracking-wider mb-2">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                        <input
                          id="reg-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          placeholder="you@example.com"
                          className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-pass" className="block font-black text-sm uppercase tracking-wider mb-2">
                        Password (min 6 chars)
                      </label>
                      <div className="relative">
                        <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                        <input
                          id="reg-pass"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Create a password"
                          className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="reg-otp" className="block font-black text-sm uppercase tracking-wider">
                        6-Digit Verification OTP ({email.trim().toLowerCase()})
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMessage('');
                          setInfoMessage('');
                          setIsSubmitting(true);
                          try {
                            const msg = await requestRegistrationOtp(
                              name.trim(),
                              email.trim().toLowerCase(),
                              password
                            );
                            setInfoMessage(msg);
                          } catch (err: any) {
                            setErrorMessage(err?.message || 'Could not resend verification OTP.');
                          } finally {
                            setIsSubmitting(false);
                          }
                        }}
                        className="text-xs font-black underline text-amber-700 hover:text-black"
                      >
                        Resend OTP
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                      <input
                        id="reg-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 6-digit OTP"
                        className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-black text-xl tracking-[0.35em] shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                        required
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterOtpSent(false);
                        setOtp('');
                        setErrorMessage('');
                        setInfoMessage('');
                      }}
                      className="mt-3 text-xs font-bold underline text-black/70 hover:text-black"
                    >
                      Edit registration details
                    </button>
                  </div>
                )}

                <SketchButton
                  type="submit"
                  variant="primary"
                  icon={registerOtpSent ? ShieldCheck : UserPlus}
                  disabled={isSubmitting}
                  className="w-full text-lg py-4 bg-green-400 hover:bg-green-500 text-black"
                >
                  {isSubmitting
                    ? registerOtpSent
                      ? 'Verifying & Creating Account...'
                      : 'Sending Verification OTP...'
                    : registerOtpSent
                      ? 'Verify OTP & Create Account'
                      : 'Send Verification OTP'}
                </SketchButton>
              </form>
            )}

            {/* Mode 4: Forgot / Set Password via Email OTP */}
            {mode === 'reset' && (
              <form className="space-y-5" onSubmit={handleResetSubmit}>
                <div>
                  <label htmlFor="reset-email" className="block font-black text-sm uppercase tracking-wider mb-2">
                    Account Email Address
                  </label>
                  <div className="relative">
                    <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                    <input
                      id="reset-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (resetOtpSent) {
                          setResetOtpSent(false);
                          setOtp('');
                        }
                      }}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                      required
                    />
                  </div>
                </div>

                {resetOtpSent && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label htmlFor="reset-otp" className="block font-black text-sm uppercase tracking-wider">
                          6-Digit Reset OTP
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            setErrorMessage('');
                            setInfoMessage('');
                            setIsSubmitting(true);
                            try {
                              const msg = await requestPasswordReset(email.trim().toLowerCase());
                              setInfoMessage(msg);
                            } catch (err: any) {
                              setErrorMessage(err?.message || 'Could not resend reset OTP.');
                            } finally {
                              setIsSubmitting(false);
                            }
                          }}
                          className="text-xs font-black underline text-amber-700 hover:text-black"
                        >
                          Resend OTP
                        </button>
                      </div>
                      <div className="relative">
                        <KeyRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                        <input
                          id="reset-otp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                          placeholder="Enter 6-digit OTP"
                          className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-black text-xl tracking-[0.35em] shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reset-new-pw" className="block font-black text-sm uppercase tracking-wider mb-2">
                        New Password (min 6 chars)
                      </label>
                      <div className="relative">
                        <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-black/60" />
                        <input
                          id="reset-new-pw"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Enter new password"
                          className="w-full border-[3px] border-black px-4 py-3.5 pl-11 bg-white font-bold text-base shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                <SketchButton
                  type="submit"
                  variant="primary"
                  icon={ArrowRight}
                  disabled={isSubmitting}
                  className="w-full text-lg py-4 bg-yellow-400 hover:bg-yellow-500 text-black"
                >
                  {isSubmitting
                    ? resetOtpSent
                      ? 'Updating Password...'
                      : 'Sending Reset OTP...'
                    : resetOtpSent
                      ? 'Verify OTP & Set Password'
                      : 'Send Password Reset OTP'}
                </SketchButton>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => switchMode('password')}
                    className="text-xs font-black underline text-black/70 hover:text-black"
                  >
                    Back to Password Login
                  </button>
                </div>
              </form>
            )}

            <div className="mt-8 pt-6 border-t-[2px] border-dashed border-black/20 text-center">
              <div className="flex items-center justify-center gap-2 font-sketch font-bold text-sm text-black/70">
                <ShieldCheck size={18} className="text-green-600" />
                Secured with Mandatory Email OTP, JWT Auth & MongoDB Atlas
              </div>
            </div>
          </PopCard>
        </div>
      </main>

      <footer className="border-t-[3px] border-black bg-white py-4 px-6 text-center font-sketch text-sm font-bold text-black/60">
        Quiz Master Platform • BEE Semester 5 Project
      </footer>
    </div>
  );
}
