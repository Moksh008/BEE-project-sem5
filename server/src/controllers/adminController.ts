import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { User, UserRole } from '../models/User.js';

const ADMIN_SAFE_PROJECTION =
  '-passwordHash -otpCodeHash -otpExpiresAt -otpAttempts -otpLastSentAt -resetOtpHash -resetOtpExpiresAt -resetAttempts -resetLastSentAt';

function toSafeRole(role: unknown): UserRole {
  return role === 'admin' ? 'admin' : 'student';
}

/**
 * Lists all users in MongoDB (excluding sensitive hash fields).
 * @route GET /api/admin/users
 */
export async function listUsers(_req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const users = await User.find()
      .sort({ createdAt: -1 })
      .select(ADMIN_SAFE_PROJECTION)
      .lean();

    const adminCount = users.filter((u) => u.role === 'admin').length;

    res.json({
      users,
      summary: {
        total: users.length,
        admins: adminCount,
        students: users.length - adminCount,
      },
    });
  } catch (error) {
    console.error('Error listing users:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
}

/**
 * Admin: Creates a new user record.
 * @route POST /api/admin/users
 */
export async function createUserByAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = toSafeRole(req.body?.role);

    if (!displayName || displayName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email) || email.endsWith('@bee-pro.edu')) {
      res.status(400).json({ error: 'Please provide a valid, non-synthetic email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = await User.findOne({ email });
    if (existing) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      firebaseUid: `local-${crypto.randomUUID()}`,
      email,
      displayName: displayName.slice(0, 60),
      passwordHash,
      role,
      authProvider: 'local',
      isEmailVerified: true,
    });

    const sanitized = await User.findById(created._id)
      .select(ADMIN_SAFE_PROJECTION)
      .lean();

    res.status(201).json({ message: 'User created successfully.', user: sanitized });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Failed to create user.' });
  }
}

/**
 * Admin: Updates an existing user's name, email, role, or password.
 * @route PUT /api/admin/users/:id
 */
export async function updateUserByAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : undefined;
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : undefined;
    const password = typeof req.body?.password === 'string' ? req.body.password : undefined;
    const nextRole = req.body?.role !== undefined ? toSafeRole(req.body.role) : undefined;

    if (displayName !== undefined) {
      if (displayName.length < 2) {
        res.status(400).json({ error: 'Display name must be at least 2 characters.' });
        return;
      }
      user.displayName = displayName.slice(0, 60);
    }

    if (email !== undefined && email !== user.email) {
      if (!/^\S+@\S+\.\S+$/.test(email) || email.endsWith('@bee-pro.edu')) {
        res.status(400).json({ error: 'Please provide a valid, non-synthetic email address.' });
        return;
      }
      const conflict = await User.findOne({ email, _id: { $ne: user._id } });
      if (conflict) {
        res.status(409).json({ error: 'Another user already uses this email address.' });
        return;
      }
      user.email = email;
    }

    let shouldBumpTokenVersion = false;

    if (nextRole !== undefined) {
      if (user.firebaseUid === req.user?.uid && nextRole !== 'admin') {
        res.status(400).json({ error: 'You cannot remove your own admin role.' });
        return;
      }
      if (user.role !== nextRole) {
        shouldBumpTokenVersion = true;
      }
      user.role = nextRole;
    }

    if (password && password.length > 0) {
      if (password.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      user.passwordHash = await bcrypt.hash(password, 10);
      shouldBumpTokenVersion = true;
    }

    if (shouldBumpTokenVersion) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }

    await user.save();

    const sanitized = await User.findById(user._id)
      .select(ADMIN_SAFE_PROJECTION)
      .lean();

    res.json({ message: 'User updated successfully.', user: sanitized });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
}

/**
 * Admin: Deletes a user account from MongoDB.
 * @route DELETE /api/admin/users/:id
 */
export async function deleteUserByAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const target = await User.findById(id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (target.firebaseUid === req.user?.uid) {
      res.status(400).json({ error: 'You cannot delete your own currently logged-in admin account.' });
      return;
    }

    await User.deleteOne({ _id: target._id });
    res.json({ message: 'User deleted successfully.', deletedId: id });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
}
