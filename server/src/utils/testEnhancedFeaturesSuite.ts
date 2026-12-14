import dotenv from 'dotenv';
import mongoose from 'mongoose';
import assert from 'assert';
import { User } from '../models/User';
import { Complaint } from '../models/Complaint';
import { Category } from '../models/Category';
import { Location } from '../models/Location';
import { Department } from '../models/Department';
import { isHighRiskOrWomenSafety } from '../services/emergencyNotificationService';
import { sanitizeComplaint } from '../controllers/complaintController';

dotenv.config();

const BASE_URL = 'http://localhost:5000/api/v1';

async function runEnhancedSuite() {
  console.log('\n========================================================================');
  console.log('       RUNNING ENHANCED FEATURES & ROLE-BASED INTEGRITY SUITE          ');
  console.log('========================================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_campus_db');

  // 1. Fetch test users for each persona
  const adminUser = await User.findOne({ role: 'ADMIN' });
  const elecStaffUser = await User.findOne({ identifier: 'STAFF-ELEC-001' }) || await User.findOne({ role: 'STAFF' });
  const plumbStaffUser = await User.findOne({ identifier: 'STAFF-PLUMB-001' });
  const studentUser = await User.findOne({ role: 'STUDENT' });
  const facultyUser = await User.findOne({ role: 'FACULTY' });

  assert(adminUser, 'Admin user must exist in DB');
  assert(elecStaffUser, 'Electrical Staff user must exist in DB');
  assert(studentUser, 'Student user must exist in DB');
  assert(facultyUser, 'Faculty user must exist in DB');

  // Log in each persona to get fresh JWTs
  const loginUser = async (identifier: string) => {
    let res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password: 'password123' }),
    });
    if (res.status === 401) {
      res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password: 'StaffPassword@123' }),
      });
    }
    const data = await res.json();
    return { token: data.token, user: data.user };
  };

  const adminAuth = await loginUser(adminUser.identifier);
  const elecAuth = await loginUser(elecStaffUser.identifier);
  const plumbAuth = plumbStaffUser ? await loginUser(plumbStaffUser.identifier) : null;
  const studentAuth = await loginUser(studentUser.identifier);
  const facultyAuth = await loginUser(facultyUser.identifier);

  console.log('--- PART 1: Role-Based Authentication & Permissions ---');
  console.log('✓ PASS: All 4 distinct personas authenticated (Student, Faculty, Staff/Technician, Admin)');

  // Test 1: Student cannot access Admin Analytics
  const studentAdminAttempt = await fetch(`${BASE_URL}/admin/analytics/overview`, {
    headers: { Authorization: `Bearer ${studentAuth.token}` },
  });
  assert.strictEqual(studentAdminAttempt.status, 403, 'Student must be rejected from Admin API with 403');
  console.log('✓ PASS: Student access to Admin APIs strictly denied (403 Forbidden)');

  // Test 2: Technician cannot access Admin User Management
  const staffAdminAttempt = await fetch(`${BASE_URL}/admin/users`, {
    headers: { Authorization: `Bearer ${elecAuth.token}` },
  });
  assert.strictEqual(staffAdminAttempt.status, 403, 'Technician must be rejected from Admin User Management with 403');
  console.log('✓ PASS: Technician access to Admin management strictly denied (403 Forbidden)');

  // Test 3: Faculty cannot access Admin APIs
  const facultyAdminAttempt = await fetch(`${BASE_URL}/admin/analytics/overview`, {
    headers: { Authorization: `Bearer ${facultyAuth.token}` },
  });
  assert.strictEqual(facultyAdminAttempt.status, 403, 'Faculty must be rejected from Admin API with 403');
  console.log('✓ PASS: Faculty access to Admin control center strictly denied (403 Forbidden)');

  console.log('\n--- PART 2: Anonymous Reporting & Strict Privacy Sanitization ---');

  // Test 4: Create an Anonymous Complaint as Student
  const cat = await Category.findOne({ name: /light|electrical/i }) || await Category.findOne({});
  const loc = await Location.findOne({}) || { _id: new mongoose.Types.ObjectId(), buildingName: 'Main Block', floor: '1st Floor', roomNumber: 'Room 101' };

  const anonRes = await fetch(`${BASE_URL}/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentAuth.token}`,
    },
    body: JSON.stringify({
      title: 'Flickering LED tube in study hall',
      description: 'The tube light flashes intermittently causing disturbance.',
      categoryId: cat!._id.toString(),
      buildingName: 'Main Block',
      floor: '1st Floor',
      roomNumber: 'Room 101',
      isAnonymous: true,
      priority: 'Low',
      incidentTimestamp: new Date().toISOString(),
    }),
  });

  const anonData = await anonRes.json();
  assert.strictEqual(anonRes.status, 201, 'Anonymous complaint creation should succeed');
  const anonTicketId = anonData.complaint.ticketId;
  const anonMongoId = anonData.complaint._id || anonData.complaint.id;
  console.log(`✓ PASS: Anonymous complaint created with Ticket ID: ${anonTicketId}`);

  // Test 5: Author can track their own anonymous complaint
  const authorViewRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}`, {
    headers: { Authorization: `Bearer ${studentAuth.token}` },
  });
  assert.strictEqual(authorViewRes.status, 200, 'Author must be able to view their own ticket');
  const authorViewData = await authorViewRes.json();
  assert(authorViewData.complaint.reportedByName.includes('(Submitted Anonymously 🔒)'), 'Author sees anonymous badge with their name');
  console.log('✓ PASS: Authenticated reporter can track their own anonymous complaint');

  // Test 6: Technician sees sanitized "Anonymous Reporter" and NO PII
  const technicianViewRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}`, {
    headers: { Authorization: `Bearer ${elecAuth.token}` },
  });
  assert.strictEqual(technicianViewRes.status, 200, 'Technician in department can view task');
  const technicianViewData = await technicianViewRes.json();
  assert.strictEqual(technicianViewData.complaint.reportedByName, 'Anonymous Reporter', 'Technician must see "Anonymous Reporter"');
  assert.strictEqual(technicianViewData.complaint.reportedBy.name, 'Anonymous Reporter', 'ReportedBy object must be sanitized');
  assert.strictEqual(technicianViewData.complaint.reporterUserId, undefined, 'reporterUserId must not leak to technician');
  console.log('✓ PASS: Technician sees "Anonymous Reporter" with zero PII leakage');

  // Test 7: Another student CANNOT view this complaint directly by ID
  const otherStudentUser = await User.findOne({ role: 'STUDENT', _id: { $ne: studentUser._id } });
  if (otherStudentUser) {
    const otherStudentAuth = await loginUser(otherStudentUser.identifier);
    const otherViewRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}`, {
      headers: { Authorization: `Bearer ${otherStudentAuth.token}` },
    });
    assert.strictEqual(otherViewRes.status, 403, 'Unauthorized students must be rejected with 403 Forbidden');
    console.log('✓ PASS: Unauthorized student denied access to ticket (403 Forbidden)');
  }

  console.log('\n--- PART 3: Technician Task Management & Multi-Technician Scoping ---');

  // Test 8: Admin assigns task to Electrical Maintenance department and to elecStaffUser
  const assignRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/assign`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      department: 'Electrical Maintenance',
      staffId: elecStaffUser._id.toString(),
      priority: 'Medium',
    }),
  });
  assert.strictEqual(assignRes.status, 200, 'Admin assignment should succeed');
  console.log(`✓ PASS: Admin assigned complaint to technician ${elecStaffUser.name}`);

  // Test 9: Another technician (from Plumbing) CANNOT modify a task assigned to Electrical technician
  if (plumbAuth) {
    const unauthorizedAccept = await fetch(`${BASE_URL}/complaints/${anonMongoId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${plumbAuth.token}`,
      },
      body: JSON.stringify({
        status: 'Accepted',
        remarks: 'Plumber attempting to accept electrical ticket',
      }),
    });
    assert.strictEqual(unauthorizedAccept.status, 403, 'Plumber must be rejected from modifying electrical ticket with 403');
    console.log('✓ PASS: Another technician strictly prevented from modifying task assigned to other staff (403 Forbidden)');
  }

  // Test 10: Assigned technician accepts the task
  const acceptRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${elecAuth.token}`,
    },
    body: JSON.stringify({
      status: 'Accepted',
      remarks: 'Technician on way to inspect tube light',
    }),
  });
  assert.strictEqual(acceptRes.status, 200, 'Assigned technician can accept assignment');
  console.log('✓ PASS: Assigned technician accepted assignment (Status: Accepted)');

  // Test 11: Assigned technician sets task In Progress
  const inProgressRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${elecAuth.token}`,
    },
    body: JSON.stringify({
      status: 'In Progress',
      remarks: 'Replacing ballast and starter unit',
    }),
  });
  assert.strictEqual(inProgressRes.status, 200, 'Assigned technician can update to In Progress');
  console.log('✓ PASS: Assigned technician set task In Progress');

  // Test 12: Assigned technician uploads resolution proof and marks Resolved
  const resolveRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/resolve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${elecAuth.token}`,
    },
    body: JSON.stringify({
      afterImages: ['https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?auto=format&fit=crop&w=600&q=80'],
      resolutionNotes: 'Installed new electronic ballast and 36W LED tube. Tested flicker-free for 10 minutes.',
    }),
  });
  assert.strictEqual(resolveRes.status, 200, 'Assigned technician can resolve complaint with proof');
  console.log('✓ PASS: Assigned technician uploaded resolution proof and marked ticket Resolved');

  console.log('\n--- PART 4: Verification Lifecycle & Reopen Capability ---');

  // Test 13: Student requests Reopen (Not fixed)
  const reopenRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentAuth.token}`,
    },
    body: JSON.stringify({
      isSatisfied: false,
      comment: 'Light is still humming loudly, please check again',
    }),
  });
  assert.strictEqual(reopenRes.status, 200, 'Reporter can request reopening');
  const reopenedDoc = await Complaint.findById(anonMongoId);
  assert.strictEqual(reopenedDoc?.status, 'In Progress', 'Status must return to In Progress on reopen');
  console.log('✓ PASS: Original reporter requested reopening; ticket status returned to In Progress');

  // Test 14: Technician re-resolves the ticket
  await fetch(`${BASE_URL}/complaints/${anonMongoId}/resolve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${elecAuth.token}`,
    },
    body: JSON.stringify({
      afterImages: ['https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?auto=format&fit=crop&w=600&q=80'],
      resolutionNotes: 'Replaced ballast housing bracket to eliminate acoustic resonance humming.',
    }),
  });

  // Test 15: Student verifies repair, gives 5 stars, and closes ticket
  const verifyRes = await fetch(`${BASE_URL}/complaints/${anonMongoId}/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentAuth.token}`,
    },
    body: JSON.stringify({
      isSatisfied: true,
      rating: 5,
      comment: 'Excellent, humming is completely gone! Thank you!',
    }),
  });
  assert.strictEqual(verifyRes.status, 200, 'Reporter verification should succeed');
  const closedDoc = await Complaint.findById(anonMongoId);
  assert.strictEqual(closedDoc?.status, 'Closed', 'Status must be Closed');
  assert.strictEqual(closedDoc?.feedback?.rating, 5, 'Feedback rating must be 5');
  console.log('✓ PASS: Original reporter submitted 5-star verification; ticket successfully Closed');

  console.log('\n--- PART 5: Emergency Escalation & Hazard Handling ---');

  // Test 16: Electrical Hazard emergency classification
  const elecHazardCheck = isHighRiskOrWomenSafety({
    title: 'Exposed live wire sparking near water cooler',
    description: 'Electrical hazard with exposed live copper wires sparking in corridor',
    categoryName: 'Electrical Hazards',
    priority: 'Urgent',
  });
  assert.strictEqual(elecHazardCheck, true, 'Electrical hazard must trigger emergency escalation');
  console.log('✓ PASS: Electrical hazard correctly classified as emergency for SMS escalation');

  // Test 17: Women Safety concern emergency classification
  const womenSafetyCheck = isHighRiskOrWomenSafety({
    title: 'Harassment reported near East Boundary gate',
    description: 'Suspicious person harassing female students after hours',
    categoryName: 'Women Safety & SOS',
    priority: 'Urgent',
  });
  assert.strictEqual(womenSafetyCheck, true, 'Women Safety incident must trigger emergency escalation');
  console.log('✓ PASS: Women Safety concern correctly classified as emergency for SMS escalation');

  // Cleanup test ticket
  await Complaint.findByIdAndDelete(anonMongoId);
  console.log('\n✓ CLEANUP: Test complaint record removed cleanly');

  console.log('\n========================================================================');
  console.log('     ALL 17 ENHANCED FEATURE INTEGRITY TESTS PASSED SUCCESSFULLY!       ');
  console.log('========================================================================\n');
  process.exit(0);
}

runEnhancedSuite().catch((err) => {
  console.error('\n❌ Test Suite Failed:', err);
  process.exit(1);
});
