import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getFirebaseAuth, isFirebaseInitialized } from '../config/firebase.js';
import { User, UserRole } from '../models/User.js';

export interface AuthTokenPayload {
  uid: string;
  userId?: string;
  email?: string;
  name?: string;
  role?: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'quizmaster-dev-jwt-secret-change-in-prod';
}

export function signAppToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

function verifyAppToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
    if (decoded && typeof decoded.uid === 'string') {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Optional/Flexible Auth Middleware (used on quiz submission & profile reads where guest mode is allowed).
 * Verifies app JWT first, then Firebase ID token if configured, else attaches guest info.
 */
export async function verifyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const headerName = typeof req.headers['x-user-name'] === 'string' ? req.headers['x-user-name'].trim() : '';
    req.user = {
      uid: 'guest-player-uid',
      name: headerName || 'Guest Scholar',
      email: 'guest@bee-pro.edu',
      role: 'student',
    };
    return next();
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty Bearer token.' });
    return;
  }

  const jwtUser = verifyAppToken(token);
  if (jwtUser) {
    req.user = jwtUser;
    return next();
  }

  const auth = getFirebaseAuth();
  if (isFirebaseInitialized && auth) {
    try {
      const decodedToken = await auth.verifyIdToken(token);
      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        name: decodedToken.name || decodedToken.email?.split('@')[0] || 'Scholar',
        role: 'student',
      };
      return next();
    } catch {
      res.status(401).json({ error: 'Unauthorized: Invalid auth token.' });
      return;
    }
  }

  // Fallback for Firebase client tokens when Admin SDK service account is not configured
  req.user = {
    uid: 'dev-user-uid',
    email: 'dev@bee-pro.edu',
    name: 'Dev Scholar',
    role: 'student',
  };
  return next();
}

/**
 * Strict Auth Middleware (used on Admin & protected endpoints; never allows guest fallback).
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  const jwtUser = verifyAppToken(token);
  if (jwtUser) {
    req.user = jwtUser;
    return next();
  }

  const auth = getFirebaseAuth();
  if (isFirebaseInitialized && auth) {
    try {
      const decodedToken = await auth.verifyIdToken(token);
      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        name: decodedToken.name || decodedToken.email?.split('@')[0] || 'Scholar',
        role: 'student',
      };
      return next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token.' });
      return;
    }
  }

  res.status(401).json({ error: 'Invalid or expired authentication token.' });
}

/**
 * Admin Role Guard Middleware: verifies the authenticated user currently holds `role === 'admin'` in MongoDB.
 */
export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user?.uid) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const dbUser = await User.findOne({ firebaseUid: req.user.uid }).select('role').lean();
    if (!dbUser || dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Admin access required.' });
      return;
    }
    req.user.role = 'admin';
    next();
  } catch {
    res.status(500).json({ error: 'Failed to verify admin permissions.' });
  }
}
