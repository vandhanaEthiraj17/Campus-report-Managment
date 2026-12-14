import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, UserRole } from '../models/User';
import { ApprovedCampusMember } from '../models/ApprovedCampusMember';
import { generateToken, AuthRequest } from '../middlewares/authMiddleware';
import { formatDob } from '../utils/importCampusData';
import { recordNewUserInExcel, getRegisteredUsersExcelBuffer } from '../services/excelService';

import { otpService } from '../services/otpService';
import { Otp } from '../models/Otp';

export const getAuthConfig = async (req: Request, res: Response): Promise<void> => {
  res.status(200).json({
    enableDemoLogin: false,
    collegeDomain: '@campus.edu',
    otpChannels: ['sms', 'whatsapp'],
  });
};

/**
 * Request SMS or WhatsApp OTP with Institutional Campus Roster Pre-Verification
 */
export const requestOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, mobile, phone, role, channel } = req.body;
    const contactNumber = (mobile || phone || '').toString().trim();
    const rawRole = (role || 'STUDENT').toString().trim().toUpperCase();

    if (!identifier || !identifier.toString().trim()) {
      res.status(400).json({ message: 'Please enter a valid Register Number or Faculty ID.' });
      return;
    }

    if (!contactNumber) {
      res.status(400).json({ message: 'Please enter your Mobile Number to receive the verification code.' });
      return;
    }

    const normalizedRole = (['STUDENT', 'FACULTY', 'STAFF', 'ADMIN'].includes(rawRole)
      ? rawRole
      : 'STUDENT') as 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';

    const result = await otpService.requestOtp({
      identifier: identifier.toString().trim().toUpperCase(),
      mobile: contactNumber,
      role: normalizedRole,
      channel: channel === 'whatsapp' ? 'whatsapp' : 'sms',
    });

    res.status(200).json(result);
  } catch (error: any) {
    console.error('Request OTP Error:', error.message || error);
    const msg = error.message || 'Failed to request OTP code.';
    const isNotFound = msg.includes('not found') || msg.includes('records');
    const isRateLimit = msg.includes('wait') || msg.includes('seconds');
    const isConflict = msg.includes('already exists');

    const statusCode = isNotFound ? 404 : isRateLimit ? 429 : isConflict ? 400 : 400;
    res.status(statusCode).json({ message: msg });
  }
};

/**
 * Verify SMS or WhatsApp OTP code submitted by Student or Faculty
 */
export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, mobile, phone, code, otp } = req.body;
    const contactNumber = (mobile || phone || '').toString().trim();
    const otpCode = (code || otp || '').toString().trim();

    if (!identifier || !identifier.toString().trim()) {
      res.status(400).json({ message: 'Register Number or Faculty ID is required.' });
      return;
    }

    if (!otpCode) {
      res.status(400).json({ message: 'Please enter the 6-digit verification code.' });
      return;
    }

    const result = await otpService.verifyOtp({
      identifier: identifier.toString().trim().toUpperCase(),
      mobile: contactNumber,
      code: otpCode,
    });

    res.status(200).json(result);
  } catch (error: any) {
    console.error('Verify OTP Error:', error.message || error);
    res.status(400).json({ message: error.message || 'OTP verification failed.' });
  }
};

/**
 * Step 1 (Legacy / Alternative Verification): Verify Student or Faculty identity against approved campus records
 */
export const verifyIdentity = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, dob, mobile, role } = req.body;

    if (!identifier || !role) {
      res.status(400).json({ message: 'Please enter a valid Register Number, Faculty ID, or Staff ID.' });
      return;
    }

    const normalizedRole = role.toString().trim().toUpperCase() as 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';

    if (normalizedRole === 'ADMIN') {
      res.status(403).json({
        message: 'Admin accounts cannot be self-registered. Administrators are provisioned securely by campus authority.',
      });
      return;
    }

    if (normalizedRole !== 'STUDENT' && normalizedRole !== 'FACULTY' && normalizedRole !== 'STAFF') {
      res.status(400).json({ message: 'Invalid role specified for account verification.' });
      return;
    }

    const normalizedIdentifier = identifier.toString().trim().toUpperCase();
    if (!normalizedIdentifier) {
      res.status(400).json({
        message:
          normalizedRole === 'STUDENT'
            ? 'Please enter a valid Student Register Number.'
            : normalizedRole === 'FACULTY'
            ? 'Please enter a valid Faculty ID.'
            : 'Please enter a valid Technician Staff ID.',
      });
      return;
    }

    // Search approved campus dataset (Excel imports + authorized staff records)
    const member = await ApprovedCampusMember.findOne({
      identifier: normalizedIdentifier,
      role: normalizedRole,
    });

    if (!member) {
      const roleLabel =
        normalizedRole === 'STUDENT'
          ? 'approved student'
          : normalizedRole === 'FACULTY'
          ? 'approved faculty'
          : 'authorized campus technician';
      res.status(404).json({ message: `Your details were not found in the ${roleLabel} records.` });
      return;
    }

    // Verify Date of Birth if member record requires it
    if (member.dob && dob) {
      const normalizedDob = formatDob(dob);
      if (member.dob !== normalizedDob) {
        res.status(400).json({ message: 'The Date of Birth does not match our approved records.' });
        return;
      }
    }

    // Check if account already created in User database
    const existingUser = await User.findOne({
      $or: [
        { identifier: normalizedIdentifier },
        { registerNumber: normalizedIdentifier },
        { facultyId: normalizedIdentifier },
      ],
    });

    if (existingUser || member.accountCreated) {
      res.status(400).json({
        message: `An account already exists for ${normalizedIdentifier}. Please sign in with your password.`,
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Identity Verified Successfully ✓',
      name: member.name,
      department: member.department,
      identifier: member.identifier,
      role: member.role,
      phone: member.phone || mobile || '',
    });
  } catch (error: any) {
    console.error('Verify Identity Error:', error);
    res.status(500).json({ message: error.message || 'Server error during identity verification.' });
  }
};

/**
 * Register Student or Faculty account with Name, Mobile Number, Email, Password, and Identifier.
 * Automatically recorded directly into the Excel database roster.
 * Admin and Technician accounts are permanent and pre-provisioned.
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, mobile, phone, email, password, confirmPassword, role, identifier } = req.body;
    const contactNumber = (mobile || phone || '').toString().trim();

    const rawRole = (role || 'STUDENT').toString().trim().toUpperCase();
    const normalizedRole = (['STUDENT', 'FACULTY', 'STAFF', 'ADMIN'].includes(rawRole)
      ? rawRole
      : 'STUDENT') as 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';

    // Disallow self-registration for ADMIN and STAFF (technicians)
    if (normalizedRole === 'ADMIN' || normalizedRole === 'STAFF') {
      res.status(400).json({
        message: 'Admin and Technician accounts are pre-provisioned. Please sign in directly with your permanent credentials.',
      });
      return;
    }

    if (!password) {
      res.status(400).json({ message: 'Password is required.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ message: 'Password must be at least 6 characters long.' });
      return;
    }

    if (confirmPassword && password !== confirmPassword) {
      res.status(400).json({ message: 'Passwords do not match.' });
      return;
    }

    // Determine unique user identifier
    const normalizedIdentifier = (identifier || contactNumber).toString().trim().toUpperCase();

    if (!normalizedIdentifier) {
      res.status(400).json({
        message: normalizedRole === 'STUDENT' ? 'Student Register Number is required.' : 'Faculty ID is required.',
      });
      return;
    }

    if (!contactNumber) {
      res.status(400).json({ message: 'Mobile Number is required.' });
      return;
    }

    const fullName = (name || normalizedIdentifier).toString().trim();
    if (!fullName) {
      res.status(400).json({ message: 'Full Name is required for creating an account.' });
      return;
    }

    // Check if account already exists by identifier, phone, or email
    const cleanDigits = contactNumber.replace(/\D/g, '');
    const phoneQueries = [
      contactNumber,
      cleanDigits,
      `+91${cleanDigits.slice(-10)}`,
      `+91 ${cleanDigits.slice(-10)}`,
      cleanDigits.slice(-10),
    ].filter(Boolean);

    const existingUser = await User.findOne({
      $or: [
        { identifier: normalizedIdentifier },
        { registerNumber: normalizedIdentifier },
        { facultyId: normalizedIdentifier },
        ...phoneQueries.map((p) => ({ phone: p })),
        ...(email ? [{ email: email.toString().trim().toLowerCase() }] : []),
      ],
    });

    if (existingUser) {
      res.status(400).json({
        message: `An account already exists for ${normalizedIdentifier} or phone ${contactNumber}. Please sign in with your password.`,
      });
      return;
    }

    // Institutional Pre-Roster Verification & Auto-Provisioning
    let approvedMember = await ApprovedCampusMember.findOne({
      identifier: normalizedIdentifier,
    });

    const defaultDept = normalizedRole === 'FACULTY' ? 'CSE' : 'General Campus';
    if (!approvedMember) {
      approvedMember = await ApprovedCampusMember.create({
        name: fullName,
        identifier: normalizedIdentifier,
        identifierType: normalizedRole,
        registerNumber: normalizedRole === 'STUDENT' ? normalizedIdentifier : undefined,
        facultyId: normalizedRole === 'FACULTY' ? normalizedIdentifier : undefined,
        department: (req.body.department || defaultDept).toString().trim(),
        role: normalizedRole,
        phone: contactNumber,
        accountCreated: true,
      });
      console.log(`[Register] Auto-provisioned roster entry for ${normalizedRole}: ${normalizedIdentifier}`);
    } else {
      approvedMember.accountCreated = true;
      approvedMember.phone = contactNumber;
      await approvedMember.save();
    }

    // Hash user password using bcrypt
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const userEmail = email && email.toString().trim()
      ? email.toString().trim().toLowerCase()
      : `${normalizedIdentifier.toLowerCase()}@campus.edu`;

    const newUser = await User.create({
      name: fullName,
      identifier: normalizedIdentifier,
      registerNumber: normalizedRole === 'STUDENT' ? normalizedIdentifier : undefined,
      facultyId: normalizedRole === 'FACULTY' ? normalizedIdentifier : undefined,
      email: userEmail,
      passwordHash,
      role: normalizedRole,
      department: approvedMember.department || defaultDept,
      phone: contactNumber,
      isActive: true,
      isEmailVerified: true,
      isVerified: true,
      avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fullName)}`,
    });

    // Automatically record newly created user into the Excel database roster
    await recordNewUserInExcel({
      name: newUser.name,
      identifier: newUser.identifier,
      role: newUser.role,
      phone: newUser.phone || contactNumber,
      email: newUser.email,
      department: newUser.department,
      createdAt: newUser.createdAt,
    });

    // Generate JWT auth token
    const token = generateToken(newUser);

    res.status(201).json({
      message: 'Account created and saved to Excel roster successfully ✓',
      token,
      user: {
        id: newUser._id,
        _id: newUser._id,
        name: newUser.name,
        identifier: newUser.identifier,
        email: newUser.email,
        role: newUser.role,
        department: newUser.department,
        phone: newUser.phone,
        avatarUrl: newUser.avatarUrl,
      },
    });
  } catch (error: any) {
    console.error('Registration Error:', error);
    res.status(500).json({
      message: error.message || 'Server error during account registration.',
    });
  }
};

/**
 * Login flow using exact Mobile Number / Identifier / Email & Password
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, email, phone, mobile, password, role } = req.body;
    const rawId = (identifier || email || phone || mobile || '').toString().trim();

    if (!rawId || !password) {
      res.status(400).json({ message: 'Please enter your Mobile Number or ID, and password.' });
      return;
    }

    const normalizedIdentifier = rawId.toUpperCase();
    const normalizedEmail = rawId.toLowerCase();
    const cleanDigits = rawId.replace(/\D/g, '');

    const phoneVariants = [
      rawId,
      cleanDigits,
      `+91${cleanDigits.slice(-10)}`,
      `+91 ${cleanDigits.slice(-10)}`,
      `91${cleanDigits.slice(-10)}`,
      cleanDigits.slice(-10),
    ].filter(Boolean);

    // Lookup by mobile phone variants, exact identifier, registerNumber, facultyId, or email
    const user = await User.findOne({
      $or: [
        ...phoneVariants.map((p) => ({ phone: p })),
        { identifier: normalizedIdentifier },
        { registerNumber: normalizedIdentifier },
        { facultyId: normalizedIdentifier },
        { email: normalizedEmail },
      ],
    });

    if (!user) {
      res.status(401).json({ message: 'Invalid ID, Register Number, or password.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ message: 'Your account is currently inactive. Please contact the administrator.' });
      return;
    }

    // Enforce real bcrypt password comparison - no shortcuts or bypasses
    const isMatch = await bcrypt.compare(password, user.passwordHash);

    if (!isMatch) {
      res.status(401).json({ message: 'Invalid ID, Register Number, or password.' });
      return;
    }

    // Role-specific check if role was selected on the login portal
    if (role && user.role !== role) {
      const roleNames: Record<string, string> = {
        STUDENT: 'Student',
        FACULTY: 'Faculty',
        STAFF: 'Technician Staff',
        ADMIN: 'Admin',
      };
      res.status(401).json({
        message: `This account is registered as ${roleNames[user.role] || user.role}. Please select the ${roleNames[user.role] || user.role} tab to log in.`,
      });
      return;
    }

    // Backend retrieves real user role from database and signs JWT
    const token = generateToken(user);

    res.status(200).json({
      message: 'Login successful.',
      token,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        identifier: user.identifier,
        email: user.email,
        role: user.role,
        department: user.department,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error: any) {
    console.error('Login Error:', error);
    res.status(500).json({ message: error.message || 'Server error during login.' });
  }
};
/**
 * Get authenticated user profile
 */
export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Not authenticated.' });
      return;
    }

    const user = await User.findById(req.user.userId).select('-passwordHash');
    if (!user) {
      res.status(404).json({ message: 'User profile not found.' });
      return;
    }

    res.status(200).json({ user });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error fetching profile.' });
  }
};

/**
 * GET /api/v1/auth/export-users-excel
 * Downloads the live Microsoft Excel spreadsheet containing all registered user accounts
 */
export const exportUsersExcel = async (req: Request, res: Response): Promise<void> => {
  try {
    const buffer = getRegisteredUsersExcelBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="smart_campus_login_dataset.xlsx"');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(buffer);
  } catch (error: any) {
    console.error('Export Users Excel Error:', error);
    res.status(500).json({ message: error.message || 'Failed to export user accounts Excel spreadsheet.' });
  }
};

