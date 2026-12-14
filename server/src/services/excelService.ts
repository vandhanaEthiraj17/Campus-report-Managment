import path from 'path';
import fs from 'fs';
import * as xlsx from 'xlsx';
import { User, IUser } from '../models/User';

export interface IUserExcelRecord {
  name: string;
  identifier: string;
  role: 'STUDENT' | 'FACULTY' | 'STAFF' | 'ADMIN' | string;
  phone: string;
  email: string;
  department?: string;
  batch?: number;
  dob?: string;
  createdAt?: Date | string;
}

/**
 * Robustly discovers the absolute path to smart_campus_login_dataset.xlsx
 */
export const getPrimaryExcelPath = (): string => {
  const candidatePaths = [
    path.join(process.cwd(), 'server', 'smart_campus_login_dataset.xlsx'),
    path.join(process.cwd(), 'smart_campus_login_dataset.xlsx'),
    path.resolve(__dirname, '../../../server/smart_campus_login_dataset.xlsx'),
    path.resolve(__dirname, '../../smart_campus_login_dataset.xlsx'),
    path.resolve(__dirname, '../smart_campus_login_dataset.xlsx'),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Default to server/smart_campus_login_dataset.xlsx or current working directory
  const fallback = fs.existsSync(path.join(process.cwd(), 'server'))
    ? path.join(process.cwd(), 'server', 'smart_campus_login_dataset.xlsx')
    : path.join(process.cwd(), 'smart_campus_login_dataset.xlsx');

  return fallback;
};

export const getExportExcelPath = (): string => {
  const primary = getPrimaryExcelPath();
  const dir = path.dirname(primary);
  return path.join(dir, 'registered_accounts.xlsx');
};

/**
 * Loads the existing workbook or creates a structured clean default workbook
 */
const loadOrCreateWorkbook = (filePath: string): xlsx.WorkBook => {
  if (fs.existsSync(filePath)) {
    try {
      return xlsx.readFile(filePath);
    } catch (err) {
      console.warn(`[ExcelService] Failed to read existing Excel file at ${filePath}, initializing new workbook:`, err);
    }
  }

  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet([]), 'All_Registered_Accounts');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet([]), 'Students');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet([]), 'Faculty');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet([]), 'Technicians');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet([]), 'Admins');
  return wb;
};

/**
 * Appends or updates a registered user in smart_campus_login_dataset.xlsx
 * Supports all 4 roles: STUDENT, FACULTY, STAFF, ADMIN
 */
export const recordNewUserInExcel = async (userData: IUserExcelRecord): Promise<void> => {
  try {
    const filePath = getPrimaryExcelPath();
    const mirrorPath = getExportExcelPath();
    const wb = loadOrCreateWorkbook(filePath);

    const normRole = (userData.role || 'STUDENT').toUpperCase();
    const registeredDate = userData.createdAt
      ? new Date(userData.createdAt).toLocaleString()
      : new Date().toLocaleString();

    // 1. Maintain Master "All_Registered_Accounts" Sheet
    const masterSheetName = 'All_Registered_Accounts';
    let masterRows: any[] = [];
    if (wb.Sheets[masterSheetName]) {
      masterRows = xlsx.utils.sheet_to_json(wb.Sheets[masterSheetName]);
    }

    const masterRow = {
      'Registered At': registeredDate,
      'Role': normRole,
      'Full Name': userData.name,
      'ID / Register Number': userData.identifier,
      'Mobile Number': userData.phone || 'N/A',
      'Campus Email': userData.email || `${userData.identifier.toLowerCase()}@campus.edu`,
      'Department': userData.department || 'General',
      'Account Status': 'ACTIVE',
    };

    const existingMasterIdx = masterRows.findIndex(
      (r) => (r['ID / Register Number'] || '').toString().toUpperCase() === userData.identifier.toUpperCase()
    );

    if (existingMasterIdx >= 0) {
      masterRows[existingMasterIdx] = masterRow;
    } else {
      masterRows.push(masterRow);
    }

    const newMasterSheet = xlsx.utils.json_to_sheet(masterRows);
    wb.Sheets[masterSheetName] = newMasterSheet;
    if (!wb.SheetNames.includes(masterSheetName)) {
      wb.SheetNames.unshift(masterSheetName);
    }

    // 2. Maintain Role-Specific Sheets
    if (normRole === 'STUDENT') {
      const sheetName = 'Students';
      let rows: any[] = [];
      if (wb.Sheets[sheetName]) {
        rows = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
      }

      const row = {
        name: userData.name,
        regno: userData.identifier,
        dept: userData.department || 'General',
        batch: userData.batch || new Date().getFullYear(),
        phone: userData.phone || '',
        role: 'Student',
        demo_dob: userData.dob || '',
        registered_at: registeredDate,
      };

      const idx = rows.findIndex((r) => (r.regno || '').toString().toUpperCase() === userData.identifier.toUpperCase());
      if (idx >= 0) rows[idx] = row;
      else rows.push(row);

      wb.Sheets[sheetName] = xlsx.utils.json_to_sheet(rows);
      if (!wb.SheetNames.includes(sheetName)) wb.SheetNames.push(sheetName);
    } else if (normRole === 'FACULTY') {
      const sheetName = 'Faculty';
      let rows: any[] = [];
      if (wb.Sheets[sheetName]) {
        rows = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
      }

      const row = {
        faculty_name: userData.name,
        faculty_id: userData.identifier,
        dept: userData.department || 'General',
        phone: userData.phone || '',
        role: 'Faculty',
        demo_dob: userData.dob || '',
        registered_at: registeredDate,
      };

      const idx = rows.findIndex((r) => (r.faculty_id || '').toString().toUpperCase() === userData.identifier.toUpperCase());
      if (idx >= 0) rows[idx] = row;
      else rows.push(row);

      wb.Sheets[sheetName] = xlsx.utils.json_to_sheet(rows);
      if (!wb.SheetNames.includes(sheetName)) wb.SheetNames.push(sheetName);
    } else if (normRole === 'STAFF') {
      const sheetName = 'Technicians';
      let rows: any[] = [];
      if (wb.Sheets[sheetName]) {
        rows = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
      }

      const row = {
        staff_name: userData.name,
        staff_id: userData.identifier,
        dept: userData.department || 'Campus Maintenance',
        phone: userData.phone || '',
        role: 'Technician',
        registered_at: registeredDate,
      };

      const idx = rows.findIndex((r) => (r.staff_id || '').toString().toUpperCase() === userData.identifier.toUpperCase());
      if (idx >= 0) rows[idx] = row;
      else rows.push(row);

      wb.Sheets[sheetName] = xlsx.utils.json_to_sheet(rows);
      if (!wb.SheetNames.includes(sheetName)) wb.SheetNames.push(sheetName);
    } else if (normRole === 'ADMIN') {
      const sheetName = 'Admins';
      let rows: any[] = [];
      if (wb.Sheets[sheetName]) {
        rows = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
      }

      const row = {
        admin_name: userData.name,
        admin_id: userData.identifier,
        dept: userData.department || 'Campus Administration',
        phone: userData.phone || '',
        role: 'Admin',
        registered_at: registeredDate,
      };

      const idx = rows.findIndex((r) => (r.admin_id || '').toString().toUpperCase() === userData.identifier.toUpperCase());
      if (idx >= 0) rows[idx] = row;
      else rows.push(row);

      wb.Sheets[sheetName] = xlsx.utils.json_to_sheet(rows);
      if (!wb.SheetNames.includes(sheetName)) wb.SheetNames.push(sheetName);
    }

    // 3. Write back to primary file
    xlsx.writeFile(wb, filePath);

    // 4. Also write mirror file for standalone export
    xlsx.writeFile(wb, mirrorPath);

    console.log(`[ExcelService] ✅ User ${userData.identifier} (${normRole} - ${userData.name}) successfully recorded in Excel at: ${filePath}`);
  } catch (error) {
    console.error('[ExcelService] ❌ Error writing user to Excel file:', error);
  }
};

/**
 * Returns binary buffer of the updated Excel roster for client direct download
 */
export const getRegisteredUsersExcelBuffer = (): Buffer => {
  const filePath = getPrimaryExcelPath();
  const wb = loadOrCreateWorkbook(filePath);
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

/**
 * Automatically syncs all existing MongoDB users into the Excel roster
 */
export const syncDatabaseUsersToExcel = async (): Promise<number> => {
  try {
    const users = await User.find({}).sort({ createdAt: 1 }).lean();
    let syncedCount = 0;
    for (const u of users) {
      await recordNewUserInExcel({
        name: u.name,
        identifier: u.identifier,
        role: u.role,
        phone: u.phone || '',
        email: u.email,
        department: u.department,
        createdAt: u.createdAt,
      });
      syncedCount++;
    }
    console.log(`[ExcelService] Synchronized ${syncedCount} users from database into Excel roster.`);
    return syncedCount;
  } catch (err) {
    console.error('[ExcelService] Error syncing database users to Excel:', err);
    return 0;
  }
};

