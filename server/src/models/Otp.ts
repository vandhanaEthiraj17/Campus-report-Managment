import { Schema, model, Document } from 'mongoose';

export type OtpChannel = 'sms' | 'whatsapp';

export interface IOtp extends Document {
  identifier: string; // Student Register Number / Faculty ID / Staff ID / Mobile
  phone: string; // Normalized E.164 phone
  email?: string;
  role: 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';
  channel: OtpChannel;
  otpHash: string; // Secure bcrypt hash of OTP code
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  cooldownExpiry: Date;
  verified: boolean;
  verifiedAt?: Date;
  pendingUserData?: {
    name?: string;
    department?: string;
    passwordHash?: string;
    role?: string;
    phone?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const otpSchema = new Schema<IOtp>(
  {
    identifier: { type: String, required: true, uppercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    role: {
      type: String,
      enum: ['STUDENT', 'FACULTY', 'STAFF', 'ADMIN'],
      required: true,
      default: 'STUDENT',
    },
    channel: {
      type: String,
      enum: ['sms', 'whatsapp'],
      required: true,
      default: 'sms',
    },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    cooldownExpiry: { type: Date, required: true },
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date },
    pendingUserData: {
      name: { type: String },
      department: { type: String },
      passwordHash: { type: String },
      role: { type: String },
      phone: { type: String },
    },
  },
  { timestamps: true }
);

// Indexes
otpSchema.index({ identifier: 1, phone: 1 });
// TTL index: MongoDB automatically purges documents once expiresAt has passed
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Otp = model<IOtp>('Otp', otpSchema);

// Drop legacy unique index on email if present in database
Otp.collection.dropIndex('email_1').catch(() => {
  // Ignore if index doesn't exist
});

