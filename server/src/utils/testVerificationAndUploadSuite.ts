import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { ApprovedCampusMember } from '../models/ApprovedCampusMember';

const API_BASE = 'http://localhost:5000/api/v1';

async function runTestSuite() {
  console.log('====================================================');
  console.log('🧪 SMARTCAMPUS COMPREHENSIVE VERIFICATION & UPLOAD TEST');
  console.log('====================================================\n');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect('mongodb://127.0.0.1:27017/smart_campus_db');
  }

  // Reset test accounts if present from prior runs so test starts clean
  await User.deleteMany({
    identifier: { $in: ['6176AC21UCS116', 'STAFF-ELEC-001'] },
  });
  await ApprovedCampusMember.updateMany(
    { identifier: { $in: ['6176AC21UCS116', 'STAFF-ELEC-001'] } },
    { $set: { accountCreated: false } }
  );

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, message: string) {
    totalTests++;
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passedTests++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  // ----------------------------------------------------------------------
  // Test 1: Student Identity Verification & Registration
  // ----------------------------------------------------------------------
  console.log('\n--- Test 1: Student Identity Verification & Registration ---');
  const testStudentId = '6176AC21UCS116';
  const testStudentDob = '2002-07-05';
  const testStudentMobile = '9876543210';
  const testStudentPassword = 'SecurePassword@123';

  // 1a: Unapproved Student ID verification rejection
  try {
    await axios.post(`${API_BASE}/auth/verify-identity`, {
      role: 'STUDENT',
      identifier: 'INVALID_REG_99999',
    });
    assert(false, 'Unapproved student ID should be rejected');
  } catch (err: any) {
    assert(err.response?.status === 404, 'Unapproved student ID rejected with 404');
  }

  // 1b: Approved Student ID verification
  const verifyRes = await axios.post(`${API_BASE}/auth/verify-identity`, {
    role: 'STUDENT',
    identifier: testStudentId,
    dob: testStudentDob,
    mobile: testStudentMobile,
  });
  assert(verifyRes.status === 200 && verifyRes.data.success === true, `Approved student ID ${testStudentId} verified successfully`);
  console.log(`     Member identified: ${verifyRes.data.name} (${verifyRes.data.department})`);

  // 1c: Register new student account
  let studentToken = '';
  try {
    const regRes = await axios.post(`${API_BASE}/auth/register`, {
      role: 'STUDENT',
      identifier: testStudentId,
      dob: testStudentDob,
      phone: testStudentMobile,
      password: testStudentPassword,
      confirmPassword: testStudentPassword,
    });
    assert(regRes.status === 201 && !!regRes.data.token, 'Student account successfully registered with bcrypt password hash & token');
    studentToken = regRes.data.token;
  } catch (regErr: any) {
    if (regErr.response?.data?.message?.includes('already exists')) {
      console.log('     Account already exists from prior test, testing login...');
      const loginRes = await axios.post(`${API_BASE}/auth/login`, {
        identifier: testStudentId,
        password: testStudentPassword,
      });
      assert(loginRes.status === 200 && !!loginRes.data.token, 'Existing student logged in successfully');
      studentToken = loginRes.data.token;
    } else {
      throw regErr;
    }
  }

  // ----------------------------------------------------------------------
  // Test 2: Duplicate Registration Rejection
  // ----------------------------------------------------------------------
  console.log('\n--- Test 2: Duplicate Registration Prevention ---');
  try {
    await axios.post(`${API_BASE}/auth/register`, {
      role: 'STUDENT',
      identifier: testStudentId,
      dob: testStudentDob,
      phone: testStudentMobile,
      password: 'AnotherPassword@456',
      confirmPassword: 'AnotherPassword@456',
    });
    assert(false, 'Duplicate registration should have been rejected');
  } catch (dupErr: any) {
    assert(dupErr.response?.status === 400, 'Duplicate registration correctly rejected with 400 Bad Request');
  }

  // ----------------------------------------------------------------------
  // Test 3: Password Authentication & Rejection of Bad Credentials
  // ----------------------------------------------------------------------
  console.log('\n--- Test 3: Password Authentication & Bad Credential Rejection ---');
  try {
    await axios.post(`${API_BASE}/auth/login`, {
      identifier: testStudentId,
      password: 'IncorrectPassword123!',
    });
    assert(false, 'Login with incorrect password should be rejected');
  } catch (badPassErr: any) {
    assert(badPassErr.response?.status === 401, 'Incorrect password rejected with 401 Unauthorized');
  }

  const validLoginRes = await axios.post(`${API_BASE}/auth/login`, {
    identifier: testStudentId,
    password: testStudentPassword,
  });
  assert(validLoginRes.status === 200 && validLoginRes.data.user.role === 'STUDENT', 'Correct credentials granted access to STUDENT role');

  // ----------------------------------------------------------------------
  // Test 4: Admin Self-Registration Prevention & Admin Login
  // ----------------------------------------------------------------------
  console.log('\n--- Test 4: Admin Self-Registration Prevention & Secure Admin Login ---');
  try {
    await axios.post(`${API_BASE}/auth/verify-identity`, {
      role: 'ADMIN',
      identifier: 'ANY_ADMIN_ID',
    });
    assert(false, 'Admin self-registration identity verification should be blocked');
  } catch (adminRegErr: any) {
    assert(adminRegErr.response?.status === 403, 'Admin self-registration blocked with 403 Forbidden');
  }

  // Admin login with secure provisioned credentials
  const adminLoginRes = await axios.post(`${API_BASE}/auth/login`, {
    identifier: 'ADMIN-001',
    password: 'password123',
  });
  assert(adminLoginRes.status === 200 && adminLoginRes.data.user.role === 'ADMIN', 'Provisioned Administrator logged in successfully');
  const adminToken = adminLoginRes.data.token;

  // ----------------------------------------------------------------------
  // Test 5: Faculty & Technician Staff Authentication
  // ----------------------------------------------------------------------
  console.log('\n--- Test 5: Faculty & Technician Staff Authentication ---');
  // Faculty
  const facVerify = await axios.post(`${API_BASE}/auth/verify-identity`, {
    role: 'FACULTY',
    identifier: 'FAC-CSE-002',
    dob: '1987-09-22',
  });
  assert(facVerify.status === 200 && facVerify.data.success === true, 'Faculty record FAC-CSE-002 verified against approved roster');

  // Technician Staff
  const staffVerify = await axios.post(`${API_BASE}/auth/verify-identity`, {
    role: 'STAFF',
    identifier: 'STAFF-ELEC-001',
    dob: '1990-01-01',
  });
  assert(staffVerify.status === 200 && staffVerify.data.success === true, 'Staff record STAFF-ELEC-001 verified against approved roster');

  // Register technician staff
  let staffToken = '';
  try {
    const staffReg = await axios.post(`${API_BASE}/auth/register`, {
      role: 'STAFF',
      identifier: 'STAFF-ELEC-001',
      dob: '1990-01-01',
      phone: '9876500001',
      password: 'StaffPassword@123',
      confirmPassword: 'StaffPassword@123',
    });
    assert(staffReg.status === 201, 'Technician staff successfully registered with verified credentials');
    staffToken = staffReg.data.token;
  } catch (err: any) {
    if (err.response?.data?.message?.includes('already exists')) {
      const staffLogin = await axios.post(`${API_BASE}/auth/login`, {
        identifier: 'STAFF-ELEC-001',
        password: 'StaffPassword@123',
      });
      assert(staffLogin.status === 200 && staffLogin.data.user.role === 'STAFF', 'Technician staff logged in successfully');
      staffToken = staffLogin.data.token;
    } else {
      throw err;
    }
  }

  // ----------------------------------------------------------------------
  // Test 6: Real File & Evidence Upload (Multipart FormData)
  // ----------------------------------------------------------------------
  console.log('\n--- Test 6: Real File & Evidence Upload (Multipart FormData) ---');
  const dummyImagePath = path.join(__dirname, 'test_evidence.png');
  // Create a minimal valid 1x1 PNG image buffer
  const minimalPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  fs.writeFileSync(dummyImagePath, minimalPng);

  const form = new FormData();
  form.append('file', fs.createReadStream(dummyImagePath), {
    filename: 'smartcampus_evidence_test.png',
    contentType: 'image/png',
  });

  const uploadRes = await axios.post(`${API_BASE}/complaints/upload`, form, {
    headers: {
      ...form.getHeaders(),
      Authorization: `Bearer ${studentToken}`,
    },
  });

  assert(uploadRes.status === 200, 'Multipart file upload succeeded');
  const uploadedFileUrl = uploadRes.data.url || uploadRes.data.imageUrl;
  assert(!!uploadedFileUrl && uploadedFileUrl.includes('/uploads/'), `Uploaded file accessible URL generated: ${uploadedFileUrl}`);
  console.log(`     File uploaded: ${uploadRes.data.filename} (${uploadRes.data.size} bytes, ${uploadRes.data.mimetype})`);

  // Verify the uploaded file is accessible via HTTP GET
  const staticUrl = uploadedFileUrl.startsWith('http') ? uploadedFileUrl : `http://localhost:5000${uploadedFileUrl}`;
  const staticCheck = await axios.get(staticUrl);
  assert(staticCheck.status === 200, 'Uploaded file is immediately accessible via static asset route');

  // Clean up temp local file
  if (fs.existsSync(dummyImagePath)) {
    fs.unlinkSync(dummyImagePath);
  }

  // ----------------------------------------------------------------------
  // Test 7: Submit Complaint With Attached Evidence
  // ----------------------------------------------------------------------
  console.log('\n--- Test 7: Submit Complaint With Attached Evidence ---');
  const categoriesRes = await axios.get(`${API_BASE}/categories`);
  const electricalCategory = categoriesRes.data.categories.find((c: any) => c.name.toLowerCase().includes('electrical')) || categoriesRes.data.categories[0];

  const complaintPayload = {
    title: 'Damaged Wall Switch Sparking in Lab',
    description: 'Switch socket is damaged and sparks when toggled. High electrical risk.',
    categoryId: electricalCategory._id,
    buildingName: 'Main Block',
    floor: '1st Floor',
    roomNumber: 'Computer Lab 1',
    priority: 'High',
    incidentTimestamp: new Date().toISOString(),
    beforeImages: [uploadedFileUrl],
    isAnonymous: true,
  };

  const createComplaintRes = await axios.post(`${API_BASE}/complaints`, complaintPayload, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });

  assert(createComplaintRes.status === 201, 'Complaint successfully created with real evidence URL');
  const createdComplaint = createComplaintRes.data.complaint;
  const ticketId = createdComplaint.ticketId;
  const complaintMongoId = createdComplaint._id;
  assert(createdComplaint.beforeImages.length > 0 && createdComplaint.beforeImages[0] === uploadedFileUrl, 'Complaint persists exact uploaded evidence URL in MongoDB');
  console.log(`     Created Ticket: ${ticketId} (ID: ${complaintMongoId})`);

  // ----------------------------------------------------------------------
  // Test 8: Evidence Display Across Authorized Roles & Anonymous Privacy
  // ----------------------------------------------------------------------
  console.log('\n--- Test 8: Evidence Display & Reporter Privacy Across Roles ---');

  // 8a: Reporter Student fetches complaint
  const studentViewRes = await axios.get(`${API_BASE}/complaints/${complaintMongoId}`, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert(studentViewRes.data.complaint.beforeImages.includes(uploadedFileUrl), 'Student reporter can view uploaded evidence');

  // 8b: Admin fetches complaint
  const adminViewRes = await axios.get(`${API_BASE}/complaints/${complaintMongoId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(adminViewRes.data.complaint.beforeImages.includes(uploadedFileUrl), 'Admin can view uploaded evidence');

  // 8c: Technician Staff fetches complaint
  const staffViewRes = await axios.get(`${API_BASE}/complaints/${complaintMongoId}`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert(staffViewRes.data.complaint.beforeImages.includes(uploadedFileUrl), 'Technician Staff can view uploaded evidence');

  // 8d: Anonymous Privacy Check
  const staffComplaint = staffViewRes.data.complaint;
  assert(staffComplaint.isAnonymous === true, 'Anonymous flag correctly preserved');
  assert(staffComplaint.reportedByName === 'Anonymous Reporter' || !staffComplaint.reportedByName?.includes('SANJAIKUMAR'), 'Reporter identity protected for anonymous complaint in staff view');

  // ----------------------------------------------------------------------
  // Test 9: Unauthenticated Access Rejection
  // ----------------------------------------------------------------------
  console.log('\n--- Test 9: Protected Route Authorization Enforcement ---');
  try {
    await axios.get(`${API_BASE}/complaints/${complaintMongoId}`);
    assert(false, 'Unauthenticated user should not access complaint details');
  } catch (noAuthErr: any) {
    assert(noAuthErr.response?.status === 401, 'Unauthenticated access rejected with 401 Unauthorized');
  }

  console.log('\n====================================================');
  console.log(`🎉 ALL TESTS PASSED! (${passedTests}/${totalTests} Passed)`);
  console.log('====================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

runTestSuite().catch((err) => {
  console.error('\n❌ TEST RUN FAILED:', err.message);
  if (err.response) {
    console.error('Response data:', err.response.data);
  }
  process.exit(1);
});
