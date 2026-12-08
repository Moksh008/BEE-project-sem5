import mongoose, { Schema, Document } from 'mongoose';

export interface IPendingRegistration extends Document {
  email: string;
  displayName: string;
  passwordHash: string;
  otpCodeHash: string;
  otpExpiresAt: Date;
  otpAttempts: number;
  lastSentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PendingRegistrationSchema: Schema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    otpCodeHash: { type: String, required: true },
    otpExpiresAt: { type: Date, required: true },
    otpAttempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
  },
  { timestamps: true, autoIndex: false }
);

/**
 * Temporary pending registration storage prior to mandatory email OTP verification.
 * Note: autoIndex is disabled to avoid modifying database indexes without approval.
 * Multi-instance deployments require an approved unique index on `email` and TTL index on `otpExpiresAt`.
 */
export const PendingRegistration = mongoose.model<IPendingRegistration>(
  'PendingRegistration',
  PendingRegistrationSchema
);
