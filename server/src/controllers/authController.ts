import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { AuthenticatedRequest, signAppToken } from '../middleware/auth.js';
import { User, IUser, UserRole } from '../models/User.js';
import { Score } from '../models/Score.js';
import { isEmailConfigured, sendLoginOtpEmail, sendWelcomeEmail } from '../services/emailService.js';

function sanitizeUser(user: Pick<IUser, '_id' | 'firebaseUid' | 'email' | 'displayName' | 'role' | 'authProvider' | 'avatar' | 'quizzesTaken' | 'totalScore' | 'averagePercentage' | 'createdAt'>) {
  return {
    id: String(user._id),
    firebaseUid: user.firebaseUid,
    email: user.email,
    displayName: user.displayName,
    role: user.role || 'student',
    authProvider: user.authProvider || 'local',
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

function isConfiguredAdminEmail(email?: string): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  const configured = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(normalized);
}

/**
 * Registers a new user in MongoDB, sends a Welcome Email, and returns a signed JWT.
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
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const existing = await User.findOne({ email: rawEmail });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    // Bootstrap the very first account (or configured ADMIN_EMAIL) as admin; all others default to student
    const adminCount = await User.countDocuments({ role: 'admin' });
    const assignedRole: UserRole =
      adminCount === 0 || isConfiguredAdminEmail(rawEmail) ? 'admin' : 'student';

    const passwordHash = await bcrypt.hash(password, 10);
    const uid = `local-${crypto.randomUUID()}`;

    const user = await User.create({
      firebaseUid: uid,
      email: rawEmail,
      displayName: rawName.slice(0, 60),
      passwordHash,
      role: assignedRole,
      authProvider: 'local',
    });

    const emailResult = await sendWelcomeEmail(user.email, user.displayName);

    const token = signAppToken({
      uid: user.firebaseUid,
      userId: String(user._id),
      email: user.email,
      name: user.displayName,
      role: user.role,
    });

    res.status(201).json({
      message: 'Registration successful!',
      token,
      emailSent: emailResult.sent,
      emailNotice: emailResult.sent
        ? 'Welcome email sent to your inbox.'
        : emailResult.reason,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({ error: 'Failed to register account.' });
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

    const user = await User.findOne({ email: rawEmail });
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (isConfiguredAdminEmail(user.email) && user.role !== 'admin') {
      user.role = 'admin';
      await user.save();
    }

    const token = signAppToken({
      uid: user.firebaseUid,
      userId: String(user._id),
      email: user.email,
      name: user.displayName,
      role: user.role,
    });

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
 * @route POST /api/auth/login-otp/request
 */
export async function requestLoginOtp(req: Request, res: Response): Promise<void> {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid registered email address.' });
      return;
    }

    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'Email OTP service is not configured yet. Set BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials in server/.env.',
      });
      return;
    }

    const user = await User.findOne({ email: rawEmail });
    if (!user) {
      res.status(404).json({ error: 'No account found with this email. Please register first.' });
      return;
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.otpCodeHash = await bcrypt.hash(otp, 8);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    const emailResult = await sendLoginOtpEmail(user.email, user.displayName, otp);
    if (!emailResult.sent) {
      res.status(502).json({
        error: `Could not deliver OTP email: ${emailResult.reason || 'Email delivery failed.'}`,
      });
      return;
    }

    res.json({
      message: 'A 6-digit login OTP has been sent to your email address.',
    });
  } catch (error) {
    console.error('Error requesting login OTP:', error);
    res.status(500).json({ error: 'Failed to send login OTP.' });
  }
}

/**
 * Verifies the 6-digit email OTP and issues a signed JWT session token.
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

    const user = await User.findOne({ email: rawEmail });
    if (!user || !user.otpCodeHash || !user.otpExpiresAt) {
      res.status(401).json({ error: 'No active OTP found. Please request a new code.' });
      return;
    }

    if (user.otpExpiresAt.getTime() < Date.now()) {
      user.otpCodeHash = undefined;
      user.otpExpiresAt = undefined;
      await user.save();
      res.status(401).json({ error: 'OTP has expired. Please request a new code.' });
      return;
    }

    const valid = await bcrypt.compare(otp, user.otpCodeHash);
    if (!valid) {
      res.status(401).json({ error: 'Incorrect OTP code. Please check your email and try again.' });
      return;
    }

    user.otpCodeHash = undefined;
    user.otpExpiresAt = undefined;
    if (isConfiguredAdminEmail(user.email) && user.role !== 'admin') {
      user.role = 'admin';
    }
    await user.save();

    const token = signAppToken({
      uid: user.firebaseUid,
      userId: String(user._id),
      email: user.email,
      name: user.displayName,
      role: user.role,
    });

    res.json({
      message: 'OTP verified! Login successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Error verifying login OTP:', error);
    res.status(500).json({ error: 'Failed to verify OTP.' });
  }
}

/**
 * Synchronizes Firebase / Google OAuth user account with MongoDB.
 * @route POST /api/auth/sync
 */
export async function syncUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { uid, email, name } = req.user || {};
    if (!uid) {
      res.status(400).json({ error: 'User UID missing.' });
      return;
    }

    const bodyAvatar =
      typeof req.body?.avatar === 'string' && req.body.avatar.trim()
        ? req.body.avatar.trim()
        : undefined;
    const bodyName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim()
        : undefined;

    const normalizedEmail = (email || `${uid}@bee-pro.edu`).toLowerCase();
    const updateFields: Record<string, unknown> = {
      email: normalizedEmail,
      displayName: bodyName || name || 'Scholar Player',
    };
    if (bodyAvatar) {
      updateFields.avatar = bodyAvatar;
    }

    const adminCount = await User.countDocuments({ role: 'admin' });
    const shouldBeAdmin = adminCount === 0 || isConfiguredAdminEmail(normalizedEmail);
    if (shouldBeAdmin) {
      updateFields.role = 'admin';
    }

    const user = await User.findOneAndUpdate(
      { firebaseUid: uid },
      {
        $set: updateFields,
        $setOnInsert: {
          firebaseUid: uid,
          ...(shouldBeAdmin ? {} : { role: 'student' }),
          authProvider: 'google',
          quizzesTaken: 0,
          totalScore: 0,
          averagePercentage: 0,
        },
      },
      { upsert: true, new: true }
    );

    res.json({ message: 'User synced successfully', user: sanitizeUser(user) });
  } catch (error) {
    console.error('Error syncing user:', error);
    res.status(500).json({ error: 'Failed to sync user profile' });
  }
}

/**
 * Returns user profile stats (quizzes taken, score totals, role, recent attempts).
 * @route GET /api/auth/me
 */
export async function getUserProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { uid } = req.user || {};
    const user = uid
      ? await User.findOne({ firebaseUid: uid }).select('-passwordHash -otpCodeHash -otpExpiresAt').lean()
      : null;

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
        quizzesTaken,
        totalScore: 0,
        averagePercentage: avgPercentage,
        bestPercentage,
        recentScores,
      });
      return;
    }

    res.json({
      ...user,
      quizzesTaken,
      averagePercentage: avgPercentage,
      bestPercentage,
      recentScores,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
}
