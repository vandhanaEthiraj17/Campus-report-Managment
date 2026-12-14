import { Schema, model, Document } from 'mongoose';

export interface IApprovedCampusMember extends Document {
  name: string;
  identifier: string; // Trimmed & Uppercase (e.g. 6176AC21UCS143, FAC-CSE-001, STAFF-ELEC-001, ADM-001)
  identifierType: 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';
  registerNumber?: string;
  facultyId?: string;
  staffId?: string;
  adminId?: string;
  department: string;
  batch?: number;
  dob?: string; // Format: YYYY-MM-DD
  phone?: string;
  role: 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN';
  accountCreated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const approvedCampusMemberSchema = new Schema<IApprovedCampusMember>(
  {
    name: { type: String, required: true, trim: true },
    identifier: { type: String, required: true, unique: true, uppercase: true, trim: true },
    identifierType: { type: String, enum: ['STUDENT', 'FACULTY', 'STAFF', 'ADMIN'], required: true },
    registerNumber: { type: String, uppercase: true, trim: true },
    facultyId: { type: String, uppercase: true, trim: true },
    staffId: { type: String, uppercase: true, trim: true },
    adminId: { type: String, uppercase: true, trim: true },
    department: { type: String, required: true, trim: true },
    batch: { type: Number },
    dob: { type: String, trim: true }, // Format: YYYY-MM-DD
    phone: { type: String, trim: true },
    role: { type: String, enum: ['STUDENT', 'FACULTY', 'STAFF', 'ADMIN'], required: true },
    accountCreated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const ApprovedCampusMember = model<IApprovedCampusMember>(
  'ApprovedCampusMember',
  approvedCampusMemberSchema
);
