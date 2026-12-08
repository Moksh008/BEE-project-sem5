import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'student' | 'admin';

export interface IUser extends Document {
  firebaseUid: string;
  email: string;
  displayName: string;
  passwordHash?: string;
  role: UserRole;
  authProvider: 'local' | 'google' | 'firebase';
  isEmailVerified?: boolean;
  otpCodeHash?: string;
  otpExpiresAt?: Date;
  otpAttempts?: number;
  otpLastSentAt?: Date;
  resetOtpHash?: string;
  resetOtpExpiresAt?: Date;
  resetAttempts?: number;
  resetLastSentAt?: Date;
  tokenVersion?: number;
  lastLoginAt?: Date;
  avatar?: string;
  quizzesTaken: number;
  totalScore: number;
  averagePercentage: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema: Schema = new Schema(
  {
    firebaseUid: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    displayName: { type: String, required: true, trim: true },
    passwordHash: { type: String },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    authProvider: { type: String, enum: ['local', 'google', 'firebase'], default: 'local' },
    isEmailVerified: { type: Boolean, default: false },
    otpCodeHash: { type: String },
    otpExpiresAt: { type: Date },
    otpAttempts: { type: Number, default: 0 },
    otpLastSentAt: { type: Date },
    resetOtpHash: { type: String },
    resetOtpExpiresAt: { type: Date },
    resetAttempts: { type: Number, default: 0 },
    resetLastSentAt: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    avatar: { type: String },
    quizzesTaken: { type: Number, default: 0 },
    totalScore: { type: Number, default: 0 },
    averagePercentage: { type: Number, default: 0 },
  },
  { timestamps: true, autoIndex: false }
);

export const User = mongoose.model<IUser>('User', UserSchema);
