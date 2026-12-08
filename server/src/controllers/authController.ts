import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Request, Response } from 'express';
import { AuthenticatedRequest, signAppToken } from '../middleware/auth.js';
import { User, IUser, UserRole } from '../models/User.js';
import { PendingRegistration } from '../models/PendingRegistration.js';
import { Score } from '../models/Score.js';
import {
  isEmailConfigured,
  sendLoginOtpEmail,
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail,
  sendWelcomeEmail,
} from '../services/emailService.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const PASSWORD_LOGIN_MAX_ATTEMPTS = 5;
const PASSWORD_LOGIN_LOCK_MS = 15 * 60 * 1000;
const PASSWORD_SALT_ROUNDS = 10;
const OTP_SALT_ROUNDS = 8;
const PENDING_CLEANUP_THROTTLE_MS = 5 * 60 * 1000;

const emailLocks = new Map<string, Promise<void>>();
const registrationCooldowns = new Map<string, number>();
const failedPasswordLogins = new Map<string, { count: number; lockUntil?: number; windowStart: number }>();
let lastPendingCleanupAt = 0;

function getRegistrationCooldownSecondsLeft(email: string, pendingLastSentAt?: Date): number {
  const key = email.trim().toLowerCase();
  const mapLastSent = registrationCooldowns.get(key);
  const effectiveLastSent =
    mapLastSent && (!pendingLastSentAt || mapLastSent > new Date(pendingLastSentAt).getTime())
      ? new Date(mapLastSent)
      : pendingLastSentAt;
  const remaining = getCooldownSecondsLeft(effectiveLastSent);
  if (remaining === 0 && mapLastSent) {
    registrationCooldowns.delete(key);
  }
  return remaining;
}

function getPasswordLoginLockSeconds(email: string): number {
  const key = email.trim().toLowerCase();
  const entry = failedPasswordLogins.get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockUntil && entry.lockUntil > now) {
    return Math.ceil((entry.lockUntil - now) / 1000);
  }
  if (now - entry.windowStart >= PASSWORD_LOGIN_LOCK_MS || (entry.lockUntil && entry.lockUntil <= now)) {
    failedPasswordLogins.delete(key);
  }
  return 0;
}

function recordFailedPasswordLogin(email: string): number {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const prev = failedPasswordLogins.get(key);
  if (!prev || now - prev.windowStart >= PASSWORD_LOGIN_LOCK_MS) {
    failedPasswordLogins.set(key, { count: 1, windowStart: now });
    return 0;
  }
  const nextCount = prev.count + 1;
  if (nextCount >= PASSWORD_LOGIN_MAX_ATTEMPTS) {
    const lockUntil = now + PASSWORD_LOGIN_LOCK_MS;
    failedPasswordLogins.set(key, { count: nextCount, windowStart: prev.windowStart, lockUntil });
    return Math.ceil(PASSWORD_LOGIN_LOCK_MS / 1000);
  }
  failedPasswordLogins.set(key, { count: nextCount, windowStart: prev.windowStart });
  return 0;
}

function clearFailedPasswordLogins(email: string): void {
  failedPasswordLogins.delete(email.trim().toLowerCase());
}

/**
 * Serializes concurrent auth/OTP operations for the same email address within this process.
 * Multi-instance limitation: horizontal scaling across multiple Node processes requires
 * approved database-level unique indexes (`User.email`, `PendingRegistration.email`) and
 * shared distributed locks/rate-limit storage.
 */
async function withEmailLock<T>(email: string, fn: () => Promise<T>): Promise<T> {
  const key = email.trim().toLowerCase();
  const prev = emailLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  emailLocks.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (emailLocks.get(key) === chained) {
      emailLocks.delete(key);
    }
  }
}

/**
 * Removes expired PendingRegistration documents without creating or modifying MongoDB indexes.
 */
export async function cleanupExpiredPendingRegistrations(): Promise<number> {
  try {
    const result = await PendingRegistration.deleteMany({
      otpExpiresAt: { $lt: new Date() },
    });
    return result?.deletedCount ?? 0;
  } catch {
    return 0;
  }
}

async function cleanupExpiredPendingRegistrationsIfDue(): Promise<void> {
  if (mongoose.connection.readyState !== 1) return;
  const now = Date.now();
  if (now - lastPendingCleanupAt < PENDING_CLEANUP_THROTTLE_MS) return;
  lastPendingCleanupAt = now;
  await cleanupExpiredPendingRegistrations();
}

function sanitizeUser(user: Partial<IUser> & { _id?: unknown }) {
  return {
    id: user._id ? String(user._id) : undefined,
    firebaseUid: user.firebaseUid,
    email: user.email,
    displayName: user.displayName,
    role: user.role || 'student',
    authProvider: user.authProvider || 'local',
    isEmailVerified: Boolean(user.isEmailVerified),
    hasPassword: Boolean(user.passwordHash),
    avatar: user.avatar,
    quizzesTaken: user.quizzesTaken ?? 0,
    totalScore: user.totalScore ?? 0,
    averagePercentage: user.averagePercentage ?? 0,
    createdAt: user.createdAt,
  };
}

function isValidEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email);
}

function isSyntheticEmail(email: string): boolean {
  return email.toLowerCase().endsWith('@bee-pro.edu');
}

function isConfiguredAdminEmail(email?: string): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  const configured = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(normalized);
}

function getCooldownSecondsLeft(lastSentAt?: Date): number {
  if (!lastSentAt) return 0;
  const elapsed = Date.now() - new Date(lastSentAt).getTime();
  if (elapsed >= OTP_RESEND_COOLDOWN_MS) return 0;
  return Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function issueUserToken(
  user: Pick<IUser, '_id' | 'firebaseUid' | 'email' | 'displayName' | 'role' | 'tokenVersion'>
): string {
  return signAppToken({
    uid: user.firebaseUid,
    userId: String(user._id),
    email: user.email,
    name: user.displayName,
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0,
  });
}

/**
 * Step 1 of Registration: validates inputs, stores a single PendingRegistration per email,
 * and sends a mandatory 6-digit email verification OTP via SMTP.
 * Does NOT create a permanent User or issue a JWT.
 * @route POST /api/auth/register
 */
export async function registerUser(req: Request, res: Response): Promise<void> {
  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawName || rawName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(rawEmail) || isSyntheticEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid, deliverable email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'SMTP email verification is not configured on the server. Set SMTP_* variables in server/.env.',
      });
      return;
    }

    await cleanupExpiredPendingRegistrationsIfDue();

    await withEmailLock(rawEmail, async () => {
      const existingUser = await User.findOne({ email: rawEmail });
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const pendingDocs = await PendingRegistration.find({ email: rawEmail })
        .sort({ updatedAt: -1 });
      const existingPending = pendingDocs[0] || null;

      if (pendingDocs.length > 1 && existingPending) {
        await PendingRegistration.deleteMany({
          email: rawEmail,
          _id: { $ne: existingPending._id },
        });
      }

      const waitSeconds = getRegistrationCooldownSecondsLeft(rawEmail, existingPending?.lastSentAt);
      if (waitSeconds > 0) {
        res.status(429).json({
          error: `Please wait ${waitSeconds} seconds before requesting another verification OTP.`,
          retryAfterSeconds: waitSeconds,
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
      const otp = generateSixDigitOtp();
      const otpCodeHash = await bcrypt.hash(otp, OTP_SALT_ROUNDS);
      const otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      const now = new Date();
      const safeName = rawName.slice(0, 60);

      if (existingPending) {
        existingPending.displayName = safeName;
        existingPending.passwordHash = passwordHash;
        existingPending.otpCodeHash = otpCodeHash;
        existingPending.otpExpiresAt = otpExpiresAt;
        existingPending.otpAttempts = 0;
        existingPending.lastSentAt = now;
        await existingPending.save();
      } else {
        await PendingRegistration.create({
          email: rawEmail,
          displayName: safeName,
          passwordHash,
          otpCodeHash,
          otpExpiresAt,
          otpAttempts: 0,
          lastSentAt: now,
        });
      }

      const emailResult = await sendRegistrationOtpEmail(rawEmail, safeName, otp);
      if (!emailResult.sent) {
        await PendingRegistration.deleteMany({ email: rawEmail });
        res.status(502).json({
          error: emailResult.reason || 'Could not send registration verification email.',
        });
        return;
      }

      registrationCooldowns.set(rawEmail, now.getTime());

      res.status(202).json({
        requiresVerification: true,
        email: rawEmail,
        message: 'A 6-digit verification OTP has been sent to your email. Enter it to activate your account.',
      });
    });
  } catch (error) {
    console.error('Error initiating registration:', error);
    res.status(500).json({ error: 'Failed to process registration.' });
  }
}

/**
 * Step 2 of Registration: atomically verifies & consumes the 6-digit OTP, creates the permanent User,
 * sends a Welcome Email, and issues a signed JWT.
 * @route POST /api/auth/register/verify
 */
export async function verifyRegistrationOtp(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter your email and the 6-digit verification OTP.' });
      return;
    }

    await withEmailLock(rawEmail, async () => {
      const pending = await PendingRegistration.findOne({ email: rawEmail });
      if (!pending) {
        res.status(400).json({ error: 'No pending registration found. Please register again.' });
        return;
      }

      if (pending.otpExpiresAt.getTime() < Date.now()) {
        await PendingRegistration.deleteMany({ email: rawEmail });
        res.status(401).json({ error: 'Verification OTP has expired. Please register again to get a new code.' });
        return;
      }

      if (pending.otpAttempts >= OTP_MAX_ATTEMPTS) {
        await PendingRegistration.deleteMany({ email: rawEmail });
        res.status(429).json({
          error: 'Maximum verification attempts exceeded. Please register again to request a new code.',
        });
        return;
      }

      const valid = await bcrypt.compare(otp, pending.otpCodeHash);
      if (!valid) {
        const incremented = await PendingRegistration.findOneAndUpdate(
          {
            _id: pending._id,
            otpCodeHash: pending.otpCodeHash,
            otpAttempts: { $lt: OTP_MAX_ATTEMPTS },
          },
          { $inc: { otpAttempts: 1 } },
          { new: true }
        );
        const attempts = incremented?.otpAttempts ?? OTP_MAX_ATTEMPTS;
        if (attempts >= OTP_MAX_ATTEMPTS) {
          await PendingRegistration.deleteMany({ email: rawEmail });
          res.status(429).json({
            error: 'Maximum verification attempts exceeded. Please register again to request a new code.',
          });
          return;
        }
        const remaining = OTP_MAX_ATTEMPTS - attempts;
        res.status(401).json({
          error: `Incorrect verification OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        });
        return;
      }

      const claimed = await PendingRegistration.findOneAndDelete({
        _id: pending._id,
        otpCodeHash: pending.otpCodeHash,
        otpExpiresAt: { $gt: new Date() },
        otpAttempts: { $lt: OTP_MAX_ATTEMPTS },
      });

      if (!claimed) {
        res.status(401).json({ error: 'Verification OTP has expired or was already used.' });
        return;
      }

      await PendingRegistration.deleteMany({ email: rawEmail });

      const existingUser = await User.findOne({ email: rawEmail });
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      // Only assign admin if ADMIN_EMAIL matches; never auto-promote the first registered user
      const assignedRole: UserRole = isConfiguredAdminEmail(rawEmail) ? 'admin' : 'student';
      const uid = `local-${crypto.randomUUID()}`;

      const user = await User.create({
        firebaseUid: uid,
        email: rawEmail,
        displayName: claimed.displayName,
        passwordHash: claimed.passwordHash,
        role: assignedRole,
        authProvider: 'local',
        isEmailVerified: true,
        tokenVersion: 0,
        lastLoginAt: new Date(),
      });

      const welcomeResult = await sendWelcomeEmail(user.email, user.displayName);
      const token = issueUserToken(user);

      res.status(201).json({
        message: 'Email verified and account created successfully!',
        token,
        emailSent: welcomeResult.sent,
        emailNotice: welcomeResult.sent ? 'Welcome email sent to your inbox.' : welcomeResult.reason,
        user: sanitizeUser(user),
      });
    });
  } catch (error) {
    console.error('Error verifying registration OTP:', error);
    res.status(500).json({ error: 'Failed to verify registration OTP.' });
  }
}

/**
 * Authenticates a registered user via email and password.
 * @route POST /api/auth/login
 */
export async function loginWithPassword(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(rawEmail) || !password) {
      res.status(400).json({ error: 'Please provide both email and password.' });
      return;
    }

    const lockSeconds = getPasswordLoginLockSeconds(rawEmail);
    if (lockSeconds > 0) {
      res.status(429).json({
        error: `Too many failed login attempts. Try again in ${Math.ceil(lockSeconds / 60)} minute(s).`,
        retryAfterSeconds: lockSeconds,
      });
      return;
    }

    const user = await User.findOne({ email: rawEmail });
    if (!user) {
      recordFailedPasswordLogin(rawEmail);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!user.passwordHash) {
      res.status(401).json({
        error:
          'This account has no password set yet. Sign in with Email OTP or use Forgot / Set Password to create one.',
      });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      const blockedFor = recordFailedPasswordLogin(rawEmail);
      if (blockedFor > 0) {
        res.status(429).json({
          error: `Too many failed login attempts. Try again in ${Math.ceil(blockedFor / 60)} minute(s).`,
          retryAfterSeconds: blockedFor,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    clearFailedPasswordLogins(rawEmail);

    if (isConfiguredAdminEmail(user.email) && user.role !== 'admin') {
      user.role = 'admin';
    }
    user.lastLoginAt = new Date();
    await user.save();

    const token = issueUserToken(user);

    res.json({
      message: 'Login successful!',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Error logging in:', error);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
}

/**
 * Generates and emails a 6-digit one-time login passcode (OTP) to a registered user.
 * Avoids email enumeration by returning a generic 200 message when the email is not registered.
 * @route POST /api/auth/login-otp/request
 */
export async function requestLoginOtp(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (isSyntheticEmail(rawEmail)) {
      res.status(400).json({
        error: 'Synthetic @bee-pro.edu addresses cannot receive OTP emails.',
      });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'SMTP email OTP service is not configured yet. Set SMTP_* variables in server/.env.',
      });
      return;
    }

    await withEmailLock(rawEmail, async () => {
      const user = await User.findOne({ email: rawEmail });
      if (!user) {
        res.json({
          message: 'If an account exists for this email, a 6-digit login OTP has been sent.',
        });
        return;
      }

      const waitSeconds = getCooldownSecondsLeft(user.otpLastSentAt);
      if (waitSeconds > 0) {
        res.status(429).json({
          error: `Please wait ${waitSeconds} seconds before requesting another login OTP.`,
          retryAfterSeconds: waitSeconds,
        });
        return;
      }

      const otp = generateSixDigitOtp();
      user.otpCodeHash = await bcrypt.hash(otp, OTP_SALT_ROUNDS);
      user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      user.otpAttempts = 0;
      user.otpLastSentAt = new Date();
      await user.save();

      const emailResult = await sendLoginOtpEmail(user.email, user.displayName, otp);
      if (!emailResult.sent) {
        user.otpCodeHash = undefined;
        user.otpExpiresAt = undefined;
        user.otpAttempts = 0;
        user.otpLastSentAt = undefined;
        await user.save();
        res.status(502).json({
          error: emailResult.reason || 'Could not deliver OTP email.',
        });
        return;
      }

      res.json({
        message: 'If an account exists for this email, a 6-digit login OTP has been sent.',
      });
    });
  } catch (error) {
    console.error('Error requesting login OTP:', error);
    res.status(500).json({ error: 'Failed to send login OTP.' });
  }
}

/**
 * Atomically verifies and consumes the 6-digit email login OTP and issues a signed JWT.
 * @route POST /api/auth/login-otp/verify
 */
export async function verifyLoginOtp(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter your email and the 6-digit OTP code.' });
      return;
    }

    await withEmailLock(rawEmail, async () => {
      const user = await User.findOne({ email: rawEmail });
      if (!user || !user.otpCodeHash || !user.otpExpiresAt) {
        res.status(401).json({ error: 'No active login OTP found. Please request a new code.' });
        return;
      }

      if (user.otpExpiresAt.getTime() < Date.now()) {
        await User.findOneAndUpdate(
          { _id: user._id, otpCodeHash: user.otpCodeHash },
          { $unset: { otpCodeHash: 1, otpExpiresAt: 1 }, $set: { otpAttempts: 0 } }
        );
        res.status(401).json({ error: 'Login OTP has expired. Please request a new code.' });
        return;
      }

      if ((user.otpAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
        await User.findOneAndUpdate(
          { _id: user._id, otpCodeHash: user.otpCodeHash },
          { $unset: { otpCodeHash: 1, otpExpiresAt: 1 }, $set: { otpAttempts: 0 } }
        );
        res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new code.' });
        return;
      }

      const valid = await bcrypt.compare(otp, user.otpCodeHash);
      if (!valid) {
        const updated = await User.findOneAndUpdate(
          {
            _id: user._id,
            otpCodeHash: user.otpCodeHash,
            otpAttempts: { $lt: OTP_MAX_ATTEMPTS },
          },
          { $inc: { otpAttempts: 1 } },
          { new: true }
        );
        const attempts = updated?.otpAttempts ?? OTP_MAX_ATTEMPTS;
        if (attempts >= OTP_MAX_ATTEMPTS) {
          await User.findOneAndUpdate(
            { _id: user._id, otpCodeHash: user.otpCodeHash },
            { $unset: { otpCodeHash: 1, otpExpiresAt: 1 }, $set: { otpAttempts: 0 } }
          );
          res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new code.' });
          return;
        }
        const remaining = OTP_MAX_ATTEMPTS - attempts;
        res.status(401).json({
          error: `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        });
        return;
      }

      const elevateAdmin = isConfiguredAdminEmail(user.email) && user.role !== 'admin';
      const consumed = await User.findOneAndUpdate(
        {
          _id: user._id,
          otpCodeHash: user.otpCodeHash,
          otpExpiresAt: { $gt: new Date() },
          otpAttempts: { $lt: OTP_MAX_ATTEMPTS },
        },
        {
          $unset: { otpCodeHash: 1, otpExpiresAt: 1 },
          $set: {
            otpAttempts: 0,
            isEmailVerified: true,
            lastLoginAt: new Date(),
            ...(elevateAdmin ? { role: 'admin' as UserRole } : {}),
          },
        },
        { new: true }
      );

      if (!consumed) {
        res.status(401).json({ error: 'Login OTP has expired or was already used.' });
        return;
      }

      clearFailedPasswordLogins(consumed.email);
      const token = issueUserToken(consumed);

      res.json({
        message: 'OTP verified! Login successful.',
        token,
        user: sanitizeUser(consumed),
      });
    });
  } catch (error) {
    console.error('Error verifying login OTP:', error);
    res.status(500).json({ error: 'Failed to verify OTP.' });
  }
}

/**
 * Generates and emails a 6-digit password reset / setup OTP.
 * Avoids email enumeration by returning a generic 200 message when the email is not registered.
 * @route POST /api/auth/password-reset/request
 */
export async function requestPasswordReset(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (isSyntheticEmail(rawEmail)) {
      res.status(400).json({
        error: 'Synthetic @bee-pro.edu addresses cannot receive password reset emails.',
      });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'SMTP email service is not configured yet. Set SMTP_* variables in server/.env.',
      });
      return;
    }

    await withEmailLock(rawEmail, async () => {
      const user = await User.findOne({ email: rawEmail });
      if (!user) {
        res.json({
          message: 'If an account exists for this email, a 6-digit password reset OTP has been sent.',
        });
        return;
      }

      const waitSeconds = getCooldownSecondsLeft(user.resetLastSentAt);
      if (waitSeconds > 0) {
        res.status(429).json({
          error: `Please wait ${waitSeconds} seconds before requesting another reset OTP.`,
          retryAfterSeconds: waitSeconds,
        });
        return;
      }

      const otp = generateSixDigitOtp();
      user.resetOtpHash = await bcrypt.hash(otp, OTP_SALT_ROUNDS);
      user.resetOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      user.resetAttempts = 0;
      user.resetLastSentAt = new Date();
      await user.save();

      const emailResult = await sendPasswordResetOtpEmail(user.email, user.displayName, otp);
      if (!emailResult.sent) {
        user.resetOtpHash = undefined;
        user.resetOtpExpiresAt = undefined;
        user.resetAttempts = 0;
        user.resetLastSentAt = undefined;
        await user.save();
        res.status(502).json({
          error: emailResult.reason || 'Could not deliver password reset OTP.',
        });
        return;
      }

      res.json({
        message: 'If an account exists for this email, a 6-digit password reset OTP has been sent.',
      });
    });
  } catch (error) {
    console.error('Error requesting password reset:', error);
    res.status(500).json({ error: 'Failed to send password reset OTP.' });
  }
}

/**
 * Atomically verifies and consumes the password reset OTP, rejects reusing the same password,
 * bumps tokenVersion to revoke all older JWTs, and issues a fresh JWT.
 * @route POST /api/auth/password-reset/confirm
 */
export async function confirmPasswordReset(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter your email and the 6-digit reset OTP.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }

    await withEmailLock(rawEmail, async () => {
      const user = await User.findOne({ email: rawEmail });
      if (!user || !user.resetOtpHash || !user.resetOtpExpiresAt) {
        res.status(401).json({ error: 'No active password reset OTP found. Please request a new code.' });
        return;
      }

      if (user.resetOtpExpiresAt.getTime() < Date.now()) {
        await User.findOneAndUpdate(
          { _id: user._id, resetOtpHash: user.resetOtpHash },
          { $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1 }, $set: { resetAttempts: 0 } }
        );
        res.status(401).json({ error: 'Password reset OTP has expired. Please request a new code.' });
        return;
      }

      if ((user.resetAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
        await User.findOneAndUpdate(
          { _id: user._id, resetOtpHash: user.resetOtpHash },
          { $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1 }, $set: { resetAttempts: 0 } }
        );
        res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new code.' });
        return;
      }

      const valid = await bcrypt.compare(otp, user.resetOtpHash);
      if (!valid) {
        const updated = await User.findOneAndUpdate(
          {
            _id: user._id,
            resetOtpHash: user.resetOtpHash,
            resetAttempts: { $lt: OTP_MAX_ATTEMPTS },
          },
          { $inc: { resetAttempts: 1 } },
          { new: true }
        );
        const attempts = updated?.resetAttempts ?? OTP_MAX_ATTEMPTS;
        if (attempts >= OTP_MAX_ATTEMPTS) {
          await User.findOneAndUpdate(
            { _id: user._id, resetOtpHash: user.resetOtpHash },
            { $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1 }, $set: { resetAttempts: 0 } }
          );
          res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new code.' });
          return;
        }
        const remaining = OTP_MAX_ATTEMPTS - attempts;
        res.status(401).json({
          error: `Incorrect reset OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        });
        return;
      }

      if (user.passwordHash && (await bcrypt.compare(newPassword, user.passwordHash))) {
        res.status(400).json({ error: 'New password must be different from your current password.' });
        return;
      }

      const nextPasswordHash = await bcrypt.hash(newPassword, PASSWORD_SALT_ROUNDS);
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;
      const elevateAdmin = isConfiguredAdminEmail(user.email) && user.role !== 'admin';

      const consumed = await User.findOneAndUpdate(
        {
          _id: user._id,
          resetOtpHash: user.resetOtpHash,
          resetOtpExpiresAt: { $gt: new Date() },
          resetAttempts: { $lt: OTP_MAX_ATTEMPTS },
        },
        {
          $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1, otpCodeHash: 1, otpExpiresAt: 1 },
          $set: {
            passwordHash: nextPasswordHash,
            resetAttempts: 0,
            otpAttempts: 0,
            isEmailVerified: true,
            lastLoginAt: new Date(),
            tokenVersion: nextTokenVersion,
            ...(elevateAdmin ? { role: 'admin' as UserRole } : {}),
          },
        },
        { new: true }
      );

      if (!consumed) {
        res.status(401).json({ error: 'Password reset OTP has expired or was already used.' });
        return;
      }

      clearFailedPasswordLogins(consumed.email);
      const token = issueUserToken(consumed);

      res.json({
        message: 'Password updated successfully! You are now signed in.',
        token,
        user: sanitizeUser(consumed),
      });
    });
  } catch (error) {
    console.error('Error confirming password reset:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
}

/**
 * Allows an authenticated user to change or set their password.
 * Bumps tokenVersion to invalidate older JWTs and returns a fresh session token.
 * @route POST /api/auth/change-password
 */
export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }

    const user = await User.findOne({ firebaseUid: uid });
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Please enter your current password.' });
        return;
      }
      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (await bcrypt.compare(newPassword, user.passwordHash)) {
        res.status(400).json({ error: 'New password must be different from your current password.' });
        return;
      }
    }

    user.passwordHash = await bcrypt.hash(newPassword, PASSWORD_SALT_ROUNDS);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.otpCodeHash = undefined;
    user.otpExpiresAt = undefined;
    user.otpAttempts = 0;
    user.resetOtpHash = undefined;
    user.resetOtpExpiresAt = undefined;
    user.resetAttempts = 0;
    await user.save();
    clearFailedPasswordLogins(user.email);

    const token = issueUserToken(user);

    res.json({
      message: 'Password updated successfully.',
      hasPassword: true,
      token,
    });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ error: 'Failed to change password.' });
  }
}

/**
 * Returns user profile stats (quizzes taken, score totals, role, recent attempts).
 * @route GET /api/auth/me
 */
export async function getUserProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { uid } = req.user || {};
    const user = uid ? await User.findOne({ firebaseUid: uid }).lean() : null;

    let recentScores: any[] = [];
    let bestPercentage = 0;
    let avgPercentage = user?.averagePercentage ?? 0;
    let quizzesTaken = user?.quizzesTaken ?? 0;

    if (uid && uid !== 'guest-player-uid') {
      try {
        recentScores = await Score.find({ userUid: uid })
          .sort({ createdAt: -1 })
          .limit(20)
          .select('username category difficulty score totalQuestions percentage timeSpentSeconds createdAt')
          .lean();

        if (recentScores.length > 0) {
          const [agg] = await Score.aggregate([
            { $match: { userUid: uid } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                avgPct: { $avg: '$percentage' },
                bestPct: { $max: '$percentage' },
              },
            },
          ]);
          if (agg) {
            quizzesTaken = agg.count;
            avgPercentage = Math.round(agg.avgPct);
            bestPercentage = agg.bestPct;
          }
        }
      } catch {
        recentScores = [];
      }
    }

    if (!user) {
      res.json({
        firebaseUid: uid || 'guest',
        displayName: req.user?.name || 'Guest Scholar',
        email: req.user?.email,
        role: req.user?.role || 'student',
        isEmailVerified: false,
        hasPassword: false,
        quizzesTaken,
        totalScore: 0,
        averagePercentage: avgPercentage,
        bestPercentage,
        recentScores,
      });
      return;
    }

    res.json({
      ...sanitizeUser(user),
      quizzesTaken,
      averagePercentage: avgPercentage,
      bestPercentage,
      recentScores,
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
}
