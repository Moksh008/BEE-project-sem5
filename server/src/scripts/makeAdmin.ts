/**
 * Promote (or create) an admin account.
 *
 * Usage (from server/):
 *   npm run make-admin -- --check                       # show role of ADMIN_EMAIL user(s), no writes
 *   npm run make-admin                                  # promote every ADMIN_EMAIL user to admin
 *   npm run make-admin -- --email someone@gmail.com     # promote a specific existing user
 *   npm run make-admin -- --email a@b.com --password secret123 --name "Admin"
 *                                                       # create the admin if the account doesn't exist
 */
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/User.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function readArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check');
  const password = readArg('password');
  const name = readArg('name');
  const explicitEmail = readArg('email');

  const emails = (explicitEmail || process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (emails.length === 0) {
    throw new Error('No email given. Pass --email or set ADMIN_EMAIL in server/.env.');
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGO_URI is not set in server/.env.');
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });

  for (const email of emails) {
    const user = await User.findOne({ email });

    if (checkOnly) {
      console.log(user ? `${email}: exists, role=${user.role}` : `${email}: no account`);
      continue;
    }

    if (user) {
      if (user.role === 'admin') {
        console.log(`${email}: already admin`);
        continue;
      }
      user.role = 'admin';
      await user.save();
      console.log(`${email}: promoted to admin`);
      continue;
    }

    if (!password) {
      console.log(`${email}: no account. Re-run with --password <min 6 chars> [--name "Name"] to create it.`);
      continue;
    }
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');

    await User.create({
      firebaseUid: `local-${crypto.randomUUID()}`,
      email,
      displayName: (name || email.split('@')[0]).slice(0, 60),
      passwordHash: await bcrypt.hash(password, 10),
      role: 'admin',
      authProvider: 'local',
      isEmailVerified: true,
    });
    console.log(`${email}: admin account created`);
  }
}

main()
  .catch((err) => {
    console.error('make-admin failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
