import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env without modifying it
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

interface RawUserDoc {
  _id: unknown;
  firebaseUid?: string;
  email?: string;
  displayName?: string;
  passwordHash?: string;
  role?: string;
  authProvider?: string;
  otpCodeHash?: string;
  otpExpiresAt?: Date;
  quizzesTaken?: number;
  totalScore?: number;
  averagePercentage?: number;
  createdAt?: Date;
}

interface RawScoreDoc {
  _id: unknown;
  userUid?: string;
  username?: string;
  category?: string;
  score?: number;
  percentage?: number;
  createdAt?: Date;
}

function maskEmail(email?: string): string {
  return (email || '').trim().toLowerCase() || '<missing>';
}

function isSyntheticEmail(email?: string): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return !normalized || normalized.endsWith('@bee-pro.edu') || !/^\S+@\S+\.\S+$/.test(normalized);
}

async function runReadOnlyAudit(): Promise<void> {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('❌ MONGO_URI is not set in server/.env. Cannot run database audit.');
    process.exitCode = 1;
    return;
  }

  // Connect strictly with autoIndex: false & autoCreate: false so zero schema/index writes occur
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: false,
    autoCreate: false,
  });

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection established without db handle.');
  }

  console.log('============================================================');
  console.log('BEE QUIZ GENERATOR — READ-ONLY DATABASE MIGRATION AUDIT');
  console.log('============================================================');
  console.log(`Database Name : ${db.databaseName}`);

  const collections = await db.listCollections().toArray();
  const collectionNames = collections.map((c) => c.name).sort();
  console.log(`Collections   : ${collectionNames.join(', ') || '<none>'}`);

  const usersCol = db.collection<RawUserDoc>('users');
  const scoresCol = db.collection<RawScoreDoc>('scores');
  const questionsCol = db.collection('questions');

  const [users, scores, questionCount, userIndexes, scoreIndexes] = await Promise.all([
    usersCol.find({}).toArray(),
    scoresCol.find({}).toArray(),
    collectionNames.includes('questions') ? questionsCol.countDocuments() : Promise.resolve(0),
    collectionNames.includes('users') ? usersCol.indexes() : Promise.resolve([]),
    collectionNames.includes('scores') ? scoresCol.indexes() : Promise.resolve([]),
  ]);

  console.log(`Questions     : ${questionCount}`);
  console.log(`Users         : ${users.length}`);
  console.log(`Scores        : ${scores.length}`);
  console.log('');

  console.log('--- Existing Indexes ---');
  console.log(
    'users :',
    userIndexes
      .map(
        (idx) =>
          `${idx.name}(${JSON.stringify(idx.key)}${idx.unique ? ', unique' : ''}${idx.sparse ? ', sparse' : ''})`
      )
      .join(' | ')
  );
  console.log(
    'scores:',
    scoreIndexes
      .map(
        (idx) =>
          `${idx.name}(${JSON.stringify(idx.key)}${idx.unique ? ', unique' : ''}${idx.sparse ? ', sparse' : ''})`
      )
      .join(' | ')
  );
  console.log('');

  // Score counts grouped by userUid
  const scoreCountByUid = new Map<string, number>();
  for (const s of scores) {
    const uidKey = typeof s.userUid === 'string' && s.userUid.trim() ? s.userUid.trim() : '<missing>';
    scoreCountByUid.set(uidKey, (scoreCountByUid.get(uidKey) || 0) + 1);
  }

  // User breakdowns
  const byRole = new Map<string, number>();
  const byProvider = new Map<string, number>();
  const byEmail = new Map<string, RawUserDoc[]>();
  const uidSet = new Set<string>();
  const missingFirebaseUid: RawUserDoc[] = [];
  const admins: RawUserDoc[] = [];
  const legacyOrPasswordless: RawUserDoc[] = [];
  const syntheticEmails: RawUserDoc[] = [];

  for (const u of users) {
    const role = u.role || '<unset>';
    byRole.set(role, (byRole.get(role) || 0) + 1);

    const provider = u.authProvider || '<unset>';
    byProvider.set(provider, (byProvider.get(provider) || 0) + 1);

    const emailKey = maskEmail(u.email);
    const list = byEmail.get(emailKey) || [];
    list.push(u);
    byEmail.set(emailKey, list);

    if (typeof u.firebaseUid === 'string' && u.firebaseUid.trim()) {
      uidSet.add(u.firebaseUid);
    } else {
      missingFirebaseUid.push(u);
    }

    if (u.role === 'admin') {
      admins.push(u);
    }

    if (!u.passwordHash || u.authProvider === 'google' || u.authProvider === 'firebase') {
      legacyOrPasswordless.push(u);
    }

    if (isSyntheticEmail(u.email)) {
      syntheticEmails.push(u);
    }
  }

  console.log('--- User Breakdown ---');
  console.log('By role        :', Object.fromEntries(byRole.entries()));
  console.log('By authProvider:', Object.fromEntries(byProvider.entries()));
  console.log(`Missing firebaseUid   : ${missingFirebaseUid.length}`);
  console.log(`Synthetic/invalid mail: ${syntheticEmails.length}`);
  console.log('');

  console.log('--- Existing Admin Accounts ---');
  const configuredAdminEmails = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  console.log(`Configured ADMIN_EMAIL entries: ${configuredAdminEmails.length}`);
  if (admins.length === 0) {
    console.log('No admin accounts currently exist in MongoDB.');
  } else {
    for (const a of admins) {
      const uid = a.firebaseUid || '<missing>';
      console.log(
        `  • _id=${String(a._id)} | email=${maskEmail(a.email)} | name=${a.displayName || '<unset>'} | firebaseUid=${uid} | provider=${a.authProvider || '<unset>'} | hasPassword=${Boolean(a.passwordHash)} | linkedScores=${scoreCountByUid.get(uid) || 0}`
      );
    }
  }
  console.log('');

  console.log('--- Duplicate Email Audit ---');
  const duplicates = Array.from(byEmail.entries()).filter(([, docs]) => docs.length > 1);
  if (duplicates.length === 0) {
    console.log('No duplicate email records found.');
  } else {
    console.log(`Found ${duplicates.length} duplicate email group(s):`);
    for (const [email, docs] of duplicates) {
      console.log(`  Email: ${email} (${docs.length} records)`);
      for (const d of docs) {
        const uid = d.firebaseUid || '<missing>';
        console.log(
          `    - _id=${String(d._id)} | firebaseUid=${uid} | role=${d.role || '<unset>'} | provider=${d.authProvider || '<unset>'} | hasPassword=${Boolean(d.passwordHash)} | linkedScores=${scoreCountByUid.get(uid) || 0} | createdAt=${d.createdAt ? new Date(d.createdAt).toISOString() : '<unset>'}`
        );
      }
    }
  }
  console.log('');

  console.log('--- Legacy Google / Firebase or Passwordless Users ---');
  if (legacyOrPasswordless.length === 0) {
    console.log('None found.');
  } else {
    for (const u of legacyOrPasswordless) {
      const uid = u.firebaseUid || '<missing>';
      console.log(
        `  • _id=${String(u._id)} | email=${maskEmail(u.email)} | firebaseUid=${uid} | role=${u.role || '<unset>'} | provider=${u.authProvider || '<unset>'} | hasPassword=${Boolean(u.passwordHash)} | canReceiveOtp=${!isSyntheticEmail(u.email)} | linkedScores=${scoreCountByUid.get(uid) || 0}`
      );
    }
  }
  console.log('');

  console.log('--- All Users Summary (No Secrets) ---');
  for (const u of users) {
    const uid = u.firebaseUid || '<missing>';
    console.log(
      `  • _id=${String(u._id)} | email=${maskEmail(u.email)} | name=${u.displayName || '<unset>'} | role=${u.role || '<unset>'} | provider=${u.authProvider || '<unset>'} | firebaseUid=${uid} | hasPassword=${Boolean(u.passwordHash)} | linkedScores=${scoreCountByUid.get(uid) || 0}`
    );
  }
  console.log('');

  console.log('--- Score & Quiz History Linkage Audit ---');
  let matchedToUser = 0;
  let guestScores = 0;
  let devFallbackScores = 0;
  let missingUidScores = 0;
  const orphanedByUid = new Map<string, number>();

  for (const s of scores) {
    const uid = typeof s.userUid === 'string' ? s.userUid.trim() : '';
    if (!uid) {
      missingUidScores += 1;
    } else if (uid === 'guest-player-uid') {
      guestScores += 1;
    } else if (uid === 'dev-user-uid') {
      devFallbackScores += 1;
    } else if (uidSet.has(uid)) {
      matchedToUser += 1;
    } else {
      orphanedByUid.set(uid, (orphanedByUid.get(uid) || 0) + 1);
    }
  }

  console.log(`Matched to existing User.firebaseUid : ${matchedToUser}`);
  console.log(`Guest scores (guest-player-uid)      : ${guestScores}`);
  console.log(`Dev fallback scores (dev-user-uid)   : ${devFallbackScores}`);
  console.log(`Scores missing userUid               : ${missingUidScores}`);
  console.log(`Orphaned scores (unknown userUid)    : ${Array.from(orphanedByUid.values()).reduce((a, b) => a + b, 0)}`);
  if (orphanedByUid.size > 0) {
    for (const [uid, count] of orphanedByUid.entries()) {
      console.log(`  • unknown userUid=${uid} -> ${count} score(s)`);
    }
  }
  console.log('');
  console.log('READ-ONLY AUDIT COMPLETE — 0 documents created, modified, or deleted.');
}

runReadOnlyAudit()
  .catch((err) => {
    console.error('❌ Audit failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
