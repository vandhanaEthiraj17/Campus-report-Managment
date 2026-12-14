import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { ApprovedCampusMember } from '../models/ApprovedCampusMember';
import { recordNewUserInExcel } from '../services/excelService';

/**
 * Ensures permanent Campus Administrators and authorized Technicians exist in MongoDB and Excel roster.
 * Pre-configured permanent Admin accounts:
 * 1. Chief Admin: ADMIN-001 / +91 9123456791 / admin@campus.edu
 * 2. Vice Admin:  ADMIN-002 / 919952912177 / admin2@campus.edu
 */
export const ensurePermanentUsers = async (): Promise<void> => {
  try {
    const salt = await bcrypt.genSalt(10);
    const defaultPasswordHash = await bcrypt.hash('password123', salt);

    // 1. Permanent Admins as specified in Excel / campus records
    const permanentAdmins = [
      {
        identifier: 'ADMIN-001',
        name: 'Chief Admin (Campus Director)',
        email: 'admin@campus.edu',
        phone: '+91 9123456791',
        department: 'Estate Management',
      },
      {
        identifier: 'ADMIN-002',
        name: 'Vice Admin',
        email: 'admin2@campus.edu',
        phone: '919952912177',
        department: 'All over Management',
      },
    ];

    for (const adm of permanentAdmins) {
      // Ensure in ApprovedCampusMember
      await ApprovedCampusMember.findOneAndUpdate(
        { identifier: adm.identifier },
        {
          name: adm.name,
          identifier: adm.identifier,
          identifierType: 'ADMIN',
          adminId: adm.identifier,
          department: adm.department,
          phone: adm.phone,
          role: 'ADMIN',
          accountCreated: true,
        },
        { upsert: true, new: true }
      );

      // Ensure in User collection
      const existingUser = await User.findOne({
        $or: [
          { identifier: adm.identifier },
          { email: adm.email },
          { phone: adm.phone },
          { phone: `+${adm.phone}` },
          { phone: adm.phone.replace(/^\+91/, '') },
        ],
      });

      if (!existingUser) {
        await User.create({
          name: adm.name,
          identifier: adm.identifier,
          email: adm.email,
          passwordHash: defaultPasswordHash,
          role: 'ADMIN',
          department: adm.department,
          phone: adm.phone,
          isActive: true,
          isEmailVerified: true,
          isVerified: true,
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(adm.name)}`,
        });
        console.log(`[PermanentUsers] Created permanent Admin account: ${adm.identifier} (${adm.name})`);
      } else {
        // Guarantee admin role, active state, and phone
        existingUser.role = 'ADMIN';
        existingUser.isActive = true;
        existingUser.isEmailVerified = true;
        existingUser.isVerified = true;
        if (!existingUser.phone) existingUser.phone = adm.phone;
        await existingUser.save();
      }

      // Record in Excel
      await recordNewUserInExcel({
        name: adm.name,
        identifier: adm.identifier,
        role: 'ADMIN',
        phone: adm.phone,
        email: adm.email,
        department: adm.department,
      });
    }

    // 2. Pre-provisioned Technicians
    const permanentStaff = [
      {
        identifier: 'STAFF-PLUMB-001',
        name: 'Michael Scott (Plumbing Supervisor)',
        email: 'plumb.staff@campus.edu',
        phone: '+91 9123456793',
        department: 'Electrical',
      },
      {
        identifier: 'STAFF-IT-001',
        name: 'David Chen (IT Specialist)',
        email: 'it.staff@campus.edu',
        phone: '+91 9123456794',
        department: 'IT & Multimedia Support',
      },
      {
        identifier: 'STAFF-ELEC-001',
        name: 'Robert Miles',
        email: 'staff-elec-001@campus.edu',
        phone: '9876500001',
        department: 'Electrical Maintenance',
      },
      {
        identifier: '9952912177',
        name: 'ananya',
        email: '9952912177@campus.edu',
        phone: '9952912177',
        department: 'General Campus',
      },
    ];

    for (const st of permanentStaff) {
      await ApprovedCampusMember.findOneAndUpdate(
        { identifier: st.identifier },
        {
          name: st.name,
          identifier: st.identifier,
          identifierType: 'STAFF',
          staffId: st.identifier,
          department: st.department,
          phone: st.phone,
          role: 'STAFF',
          accountCreated: true,
        },
        { upsert: true, new: true }
      );

      const existingStaffUser = await User.findOne({
        $or: [
          { identifier: st.identifier },
          { email: st.email },
          { phone: st.phone },
        ],
      });

      if (!existingStaffUser) {
        await User.create({
          name: st.name,
          identifier: st.identifier,
          email: st.email,
          passwordHash: defaultPasswordHash,
          role: 'STAFF',
          department: st.department,
          phone: st.phone,
          isActive: true,
          isEmailVerified: true,
          isVerified: true,
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(st.name)}`,
        });
        console.log(`[PermanentUsers] Created Technician account: ${st.identifier} (${st.name})`);
      } else {
        existingStaffUser.role = 'STAFF';
        existingStaffUser.isActive = true;
        existingStaffUser.isEmailVerified = true;
        existingStaffUser.isVerified = true;
        await existingStaffUser.save();
      }

      await recordNewUserInExcel({
        name: st.name,
        identifier: st.identifier,
        role: 'STAFF',
        phone: st.phone,
        email: st.email,
        department: st.department,
      });
    }

    console.log('[PermanentUsers] Permanent Admins and Technicians verified and synced successfully.');
  } catch (error) {
    console.error('[PermanentUsers] Error ensuring permanent users:', error);
  }
};

