import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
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

type AuthMode = 'otp' | 'password' | 'register';

export default function LoginPage(): React.ReactElement {
  const navigate = useNavigate();
  const { registerUser, loginWithPassword, requestLoginOtp, verifyLoginOtp, loginWithGoogle } =
    useAuth();

  const [mode, setMode] = useState<AuthMode>('otp');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const hasFirebaseClient = Boolean(import.meta.env.VITE_FIREBASE_API_KEY);

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorMessage('');
    setInfoMessage('');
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
      const result = await registerUser(trimmedName, trimmedEmail, password);
      if (result.emailSent) {
        setInfoMessage('Account created and Welcome email sent!');
      }
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not complete registration.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setIsLoadingGoogle(true);
    setErrorMessage('');
    try {
      await loginWithGoogle();
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setErrorMessage(
        err?.code === 'auth/popup-closed-by-user'
          ? 'Google sign-in was cancelled. Please try again.'
          : err?.message || 'Google sign-in failed. Please check popup permissions and try again.'
      );
    } finally {
      setIsLoadingGoogle(false);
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
                {mode === 'register' ? 'Create Account' : 'Welcome Back'}
              </h1>
              <p className="font-sketch text-lg text-black/70">
                {mode === 'otp' && 'Sign in securely with a 6-digit OTP sent to your registered email.'}
                {mode === 'password' && 'Sign in with your registered email and password.'}
                {mode === 'register' && 'Register a new account and receive a welcome email.'}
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
                  mode === 'password' ? 'bg-yellow-300 scale-[1.02]' : 'bg-white hover:bg-yellow-50'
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
                  <label htmlFor="pw-pass" className="block font-black text-sm uppercase tracking-wider mb-2">
                    Password
                  </label>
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

            {/* Mode 3: Registration */}
            {mode === 'register' && (
              <form className="space-y-5" onSubmit={handleRegisterSubmit}>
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

                <SketchButton
                  type="submit"
                  variant="primary"
                  icon={UserPlus}
                  disabled={isSubmitting}
                  className="w-full text-lg py-4 bg-green-400 hover:bg-green-500 text-black"
                >
                  {isSubmitting ? 'Creating Account...' : 'Register & Send Welcome Email'}
                </SketchButton>
              </form>
            )}

            {hasFirebaseClient && (
              <>
                <div className="relative my-6 text-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t-[2px] border-dashed border-black/30" />
                  </div>
                  <span className="relative bg-white px-3 font-sketch font-bold text-sm text-black/60 uppercase tracking-widest">
                    or continue with Google
                  </span>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={handleGoogleLogin}
                  disabled={isLoadingGoogle}
                  className="w-full flex items-center justify-center gap-3 bg-white border-[3px] border-black py-3.5 px-6 font-bold text-base shape-wobble-sm shadow-[4px_4px_0px_#000] hover:bg-yellow-50 transition-all disabled:opacity-50"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>{isLoadingGoogle ? 'Signing in with Google...' : 'Continue with Google OAuth'}</span>
                </motion.button>
              </>
            )}

            <div className="mt-8 pt-6 border-t-[2px] border-dashed border-black/20 text-center">
              <div className="flex items-center justify-center gap-2 font-sketch font-bold text-sm text-black/70">
                <ShieldCheck size={18} className="text-green-600" />
                Secured with Email OTP, JWT Auth & MongoDB Atlas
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
