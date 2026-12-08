import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, UserRole } from '../models/User.js';

export interface AuthTokenPayload {
  uid: string;
  userId?: string;
  email?: string;
  name?: string;
  role?: UserRole;
  tokenVersion?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

const WEAK_DEFAULT_SECRETS = new Set([
  'quizmaster-dev-jwt-secret-change-in-prod',
  'change_this_to_a_strong_random_secret',
]);

function getJwtSecret(): string {
  const secret = (process.env.JWT_SECRET || '').trim();
  const isProd = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

  if (secret && (!isProd || !WEAK_DEFAULT_SECRETS.has(secret))) {
    return secret;
  }

  if (isProd) {
    throw new Error('A strong JWT_SECRET must be configured in production.');
  }

  return 'quizmaster-dev-jwt-secret-change-in-prod';
}

export function isUsingDefaultJwtSecret(): boolean {
  const secret = (process.env.JWT_SECRET || '').trim();
  return !secret || WEAK_DEFAULT_SECRETS.has(secret);
}

export function signAppToken(payload: AuthTokenPayload): string {
  return jwt.sign(
    {
      ...payload,
      tokenVersion: payload.tokenVersion ?? 0,
    },
    getJwtSecret(),
    { expiresIn: '7d', algorithm: 'HS256' }
  );
}

export function verifyAppToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    }) as AuthTokenPayload;
    if (decoded && typeof decoded.uid === 'string' && decoded.uid.trim().length > 0) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveActiveTokenUser(
  jwtUser: AuthTokenPayload
): Promise<{ ok: true; role: UserRole } | { ok: false; status: number; error: string }> {
  try {
    const dbUser = await User.findOne({ firebaseUid: jwtUser.uid })
      .select('role tokenVersion')
      .lean();
    if (!dbUser) {
      return { ok: false, status: 401, error: 'Authentication invalid: account no longer exists.' };
    }

    const currentVersion = dbUser.tokenVersion ?? 0;
    const tokenVersion = typeof jwtUser.tokenVersion === 'number' ? jwtUser.tokenVersion : 0;
    if (tokenVersion !== currentVersion) {
      return { ok: false, status: 401, error: 'Session expired or revoked. Please sign in again.' };
    }

    return { ok: true, role: dbUser.role === 'admin' ? 'admin' : 'student' };
  } catch {
    return { ok: false, status: 500, error: 'Failed to validate authentication session.' };
  }
}

/**
 * Optional/Flexible Auth Middleware (used on quiz submission & profile reads where guest mode is allowed).
 * Allows guest context only when no Authorization header is sent; any invalid/revoked Bearer token returns 401.
 */
export async function verifyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    const headerName = typeof req.headers['x-user-name'] === 'string' ? req.headers['x-user-name'].trim() : '';
    req.user = {
      uid: 'guest-player-uid',
      name: headerName || 'Guest Scholar',
      email: 'guest@bee-pro.edu',
      role: 'student',
    };
    return next();
  }

  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Invalid authorization header format.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty Bearer token.' });
    return;
  }

  const jwtUser = verifyAppToken(token);
  if (!jwtUser) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
    return;
  }

  const resolved = await resolveActiveTokenUser(jwtUser);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }

  req.user = { ...jwtUser, role: resolved.role };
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

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  const jwtUser = verifyAppToken(token);
  if (!jwtUser) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }

  const resolved = await resolveActiveTokenUser(jwtUser);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }

  req.user = { ...jwtUser, role: resolved.role };
  return next();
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
