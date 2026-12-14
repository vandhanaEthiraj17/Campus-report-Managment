import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import twilio from 'twilio';
import { Otp, IOtp, OtpChannel } from '../models/Otp';
import { ApprovedCampusMember } from '../models/ApprovedCampusMember';
import { User } from '../models/User';
import {
  getSmsProvider,
  normalizePhoneNumber,
  normalizeWhatsAppNumber,
} from './twilioSmsService';
import { maskPhoneNumber } from './emergencyNotificationService';

export interface IRequestOtpParams {
  identifier: string; // Register Number or Faculty ID or Staff ID
  mobile: string;
  role: 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';
  channel?: OtpChannel; // 'sms' | 'whatsapp'
}

export interface IRequestOtpResult {
  success: boolean;
  message: string;
  channel: OtpChannel;
  cooldownSeconds: number;
  expiresInSeconds: number;
  maskedPhone: string;
  devOtp?: string; // Provided only in development/test simulation mode
}

export interface IVerifyOtpParams {
  identifier: string;
  mobile: string;
  code: string;
}

export interface IVerifyOtpResult {
  success: boolean;
  message: string;
  verified?: boolean;
}

const OTP_EXPIRY_MINUTES = 10;
const OTP_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

/**
 * Service orchestrating Twilio SMS & WhatsApp OTP Verification with strict Institutional Roster Guard
 */
export class OtpService {
  private client: twilio.Twilio | null = null;
  private verifyServiceSid?: string;

  constructor() {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    this.verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

    if (accountSid && authToken) {
      try {
        this.client = twilio(accountSid, authToken);
      } catch (err) {
        console.warn('[OtpService] Failed to initialize Twilio client:', err);
      }
    }
  }

  /**
   * Generates a cryptographically strong 6-digit numeric OTP code
   */
  public generateOtpCode(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Request an OTP via Twilio SMS or WhatsApp with Institutional Roster Pre-Verification
   */
  public async requestOtp(params: IRequestOtpParams): Promise<IRequestOtpResult> {
    const { identifier, mobile, role, channel = 'sms' } = params;

    // 1. Basic validation
    if (!identifier || !identifier.trim()) {
      throw new Error('Register Number or Faculty ID is required.');
    }

    if (!mobile || !mobile.trim()) {
      throw new Error('Mobile number is required to receive verification code.');
    }

    const normalizedIdentifier = identifier.trim().toUpperCase();
    const normalizedPhone = normalizePhoneNumber(mobile);
    const maskedPhone = maskPhoneNumber(normalizedPhone);

    if (!normalizedPhone || normalizedPhone.length < 8) {
      throw new Error('Invalid mobile phone number format.');
    }

    // 2. Role validation: Disallow public Admin self-registration
    if (role === 'ADMIN') {
      throw new Error('Admin accounts cannot be self-registered. Administrators are provisioned by campus authority.');
    }

    // 3. Institutional Roster Verification: Must exist in ApprovedCampusMember
    const approvedMember = await ApprovedCampusMember.findOne({
      identifier: normalizedIdentifier,
      role,
    });

    if (!approvedMember) {
      const roleLabel =
        role === 'STUDENT'
          ? 'approved student'
          : role === 'FACULTY'
          ? 'approved faculty'
          : 'authorized technician';
      throw new Error(`Your ID (${normalizedIdentifier}) was not found in ${roleLabel} records. Contact administration.`);
    }

    // 4. Check if account already exists
    const existingUser = await User.findOne({
      $or: [
        { identifier: normalizedIdentifier },
        { registerNumber: normalizedIdentifier },
        { facultyId: normalizedIdentifier },
      ],
    });

    if (existingUser || approvedMember.accountCreated) {
      throw new Error(`An account already exists for ${normalizedIdentifier}. Please sign in with your password.`);
    }

    // 5. Rate limiting & Cooldown check on recent OTPs
    const existingOtp = await Otp.findOne({
      identifier: normalizedIdentifier,
      phone: normalizedPhone,
    }).sort({ createdAt: -1 });

    const now = new Date();

    if (existingOtp && existingOtp.cooldownExpiry > now) {
      const remainingSeconds = Math.ceil((existingOtp.cooldownExpiry.getTime() - now.getTime()) / 1000);
      throw new Error(`Please wait ${remainingSeconds} seconds before requesting a new verification code.`);
    }

    // 6. Generate OTP and expiration dates
    const plainOtpCode = this.generateOtpCode();
    const salt = await bcrypt.genSalt(10);
    const otpHash = await bcrypt.hash(plainOtpCode, salt);

    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
    const cooldownExpiry = new Date(now.getTime() + OTP_COOLDOWN_SECONDS * 1000);

    // Save/update OTP record in database
    await Otp.findOneAndUpdate(
      { identifier: normalizedIdentifier, phone: normalizedPhone },
      {
        identifier: normalizedIdentifier,
        phone: normalizedPhone,
        role,
        channel,
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: MAX_OTP_ATTEMPTS,
        cooldownExpiry,
        verified: false,
        pendingUserData: {
          name: approvedMember.name,
          department: approvedMember.department,
          role,
          phone: normalizedPhone,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // 7. Dispatch via Twilio Verify API (if configured) or Twilio Messaging API (SMS / WhatsApp)
    let dispatchedSuccessfully = false;
    let devOtp: string | undefined;

    if (this.client && this.verifyServiceSid) {
      try {
        const verifyChannel = channel === 'whatsapp' ? 'whatsapp' : 'sms';
        await this.client.verify.v2.services(this.verifyServiceSid).verifications.create({
          to: normalizedPhone,
          channel: verifyChannel,
        });
        dispatchedSuccessfully = true;
      } catch (err: any) {
        console.warn(`[OtpService] Twilio Verify API error: ${err.message}. Falling back to Twilio Messaging Provider.`);
      }
    }

    if (!dispatchedSuccessfully) {
      const smsProvider = getSmsProvider();
      const institutionName = 'SmartCampus';
      const channelLabel = channel === 'whatsapp' ? 'WhatsApp' : 'SMS';
      const messageBody = `[${institutionName}] Your verification code is: ${plainOtpCode}. Valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code with anyone.`;
      const otpEventId = `OTP_${normalizedIdentifier}_${Date.now()}`;

      if (channel === 'whatsapp') {
        const result = await smsProvider.sendWhatsApp(normalizedPhone, messageBody, otpEventId);
        if (!result.success) {
          throw new Error(result.error || 'Failed to dispatch WhatsApp verification code.');
        }
      } else {
        const result = await smsProvider.sendSms(normalizedPhone, messageBody, otpEventId);
        if (!result.success) {
          throw new Error(result.error || 'Failed to dispatch SMS verification code.');
        }
      }

      // In local development or testing without active Twilio keys, expose devOtp for automated tests & smooth demo
      if (process.env.NODE_ENV !== 'production' || !process.env.TWILIO_ACCOUNT_SID) {
        devOtp = plainOtpCode;
        console.log(`\n======================================================`);
        console.log(`🔑 [OTP Simulator] Channel: ${channel.toUpperCase()} | Phone: ${maskedPhone}`);
        console.log(`🔑 [OTP Code]: ${plainOtpCode} (Expires in 10 mins)`);
        console.log(`======================================================\n`);
      }
    }

    return {
      success: true,
      message: `Verification code dispatched successfully via ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} to ${maskedPhone}.`,
      channel,
      cooldownSeconds: OTP_COOLDOWN_SECONDS,
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      maskedPhone,
      devOtp,
    };
  }

  /**
   * Verify submitted OTP code against Twilio Verify API or hashed MongoDB record
   */
  public async verifyOtp(params: IVerifyOtpParams): Promise<IVerifyOtpResult> {
    const { identifier, mobile, code } = params;

    if (!identifier || !identifier.trim()) {
      throw new Error('Register Number or Faculty ID is required.');
    }

    if (!code || !code.trim()) {
      throw new Error('Please enter the 6-digit verification code.');
    }

    const normalizedIdentifier = identifier.trim().toUpperCase();
    const normalizedPhone = normalizePhoneNumber(mobile);
    const trimmedCode = code.trim();

    // 1. Try Twilio Verify API if configured
    if (this.client && this.verifyServiceSid) {
      try {
        const check = await this.client.verify.v2.services(this.verifyServiceSid).verificationChecks.create({
          to: normalizedPhone,
          code: trimmedCode,
        });

        if (check.status === 'approved') {
          await Otp.updateOne(
            { identifier: normalizedIdentifier, phone: normalizedPhone },
            { $set: { verified: true, verifiedAt: new Date() } }
          );
          return { success: true, message: 'OTP verified successfully ✓', verified: true };
        } else {
          throw new Error('Invalid verification code entered.');
        }
      } catch (err: any) {
        if (!err.message?.includes('Falling back')) {
          console.warn('[OtpService] Twilio Verify check error, falling back to database verification:', err.message);
        }
      }
    }

    // 2. Database verification against hashed OTP record
    const otpRecord = await Otp.findOne({
      identifier: normalizedIdentifier,
      phone: normalizedPhone,
    }).sort({ createdAt: -1 });

    if (!otpRecord) {
      throw new Error('No active verification code found for this ID. Please request an OTP first.');
    }

    const now = new Date();
    if (otpRecord.expiresAt < now) {
      await Otp.deleteOne({ _id: otpRecord._id });
      throw new Error('Verification code has expired. Please request a new OTP.');
    }

    if (otpRecord.attempts >= otpRecord.maxAttempts) {
      await Otp.deleteOne({ _id: otpRecord._id });
      throw new Error('Maximum failed attempts exceeded. Please request a new verification code.');
    }

    const isMatch = await bcrypt.compare(trimmedCode, otpRecord.otpHash);
    if (!isMatch) {
      otpRecord.attempts += 1;
      const remaining = otpRecord.maxAttempts - otpRecord.attempts;
      await otpRecord.save();
      throw new Error(`Invalid verification code. ${remaining > 0 ? `${remaining} attempts remaining.` : 'Code invalidated.'}`);
    }

    // Mark as verified
    otpRecord.verified = true;
    otpRecord.verifiedAt = new Date();
    await otpRecord.save();

    return {
      success: true,
      message: 'OTP verified successfully ✓',
      verified: true,
    };
  }
}

export const otpService = new OtpService();
