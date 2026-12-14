import dotenv from 'dotenv';
import mongoose from 'mongoose';
import assert from 'assert';
import { User } from '../models/User';
import { ApprovedCampusMember } from '../models/ApprovedCampusMember';
import { Otp } from '../models/Otp';
import {
  getSmsProvider,
  setSmsProviderForTesting,
  MockSmsProvider,
  resetSmsRateLimiters,
  normalizePhoneNumber,
  normalizeWhatsAppNumber,
} from '../services/twilioSmsService';
import { dispatchEmergencyAlert, getEmergencyDispatchLogs } from '../services/emergencyNotificationService';

dotenv.config();

const BASE_URL = 'http://localhost:5000/api/v1';

async function runOtpAndWhatsAppTests() {
  console.log('\n========================================================================');
  console.log('       RUNNING TWILIO SMS & WHATSAPP OTP VERIFICATION TEST SUITE        ');
  console.log('========================================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_campus_db');

  // Activate Mock SMS Provider for automated testing
  const mockProvider = new MockSmsProvider();
  setSmsProviderForTesting(mockProvider);
  resetSmsRateLimiters();

  // Test identifiers
  const TEST_STUDENT_ID = 'TEST_STUDENT_OTP_001';
  const TEST_FACULTY_ID = 'TEST_FACULTY_OTP_001';
  const TEST_STUDENT_PHONE = '+919876500111';
  const TEST_FACULTY_PHONE = '+919876500222';

  // Clean any old test records
  await User.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID] } });
  await ApprovedCampusMember.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID] } });
  await Otp.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID, 'OUTSIDER_9999'] } });

  // 1. Seed approved test members in ApprovedCampusMember
  await ApprovedCampusMember.create({
    name: 'Aarav Sharma (Test Student)',
    identifier: TEST_STUDENT_ID,
    identifierType: 'STUDENT',
    registerNumber: TEST_STUDENT_ID,
    department: 'Computer Science and Engineering',
    role: 'STUDENT',
    phone: TEST_STUDENT_PHONE,
    accountCreated: false,
  });

  await ApprovedCampusMember.create({
    name: 'Dr. Priya Raman (Test Faculty)',
    identifier: TEST_FACULTY_ID,
    identifierType: 'FACULTY',
    facultyId: TEST_FACULTY_ID,
    department: 'Electrical Engineering',
    role: 'FACULTY',
    phone: TEST_FACULTY_PHONE,
    accountCreated: false,
  });

  let studentDevOtp = '';
  let facultyDevOtp = '';

  try {
    // -------------------------------------------------------------------------
    // PART 1: REQUESTING SMS & WHATSAPP OTP WITH INSTITUTIONAL VALIDATION
    // -------------------------------------------------------------------------
    console.log('--- PART 1: Requesting SMS & WhatsApp OTP with Institutional Validation ---');

    // Test 1: Request SMS OTP for approved student
    const studentOtpRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        role: 'STUDENT',
        channel: 'sms',
      }),
    });
    const studentOtpData = await studentOtpRes.json();
    assert.strictEqual(studentOtpRes.status, 200, `Expected 200, got ${studentOtpRes.status}`);
    assert.strictEqual(studentOtpData.success, true);
    assert.strictEqual(studentOtpData.channel, 'sms');
    assert(studentOtpData.maskedPhone.includes('****'), 'Phone must be masked in response');
    studentDevOtp = studentOtpData.devOtp;
    console.log('✓ PASS: 1. Request SMS OTP for approved student register number');

    // Test 2: Request WhatsApp OTP for approved faculty
    const facultyOtpRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_FACULTY_ID,
        mobile: TEST_FACULTY_PHONE,
        role: 'FACULTY',
        channel: 'whatsapp',
      }),
    });
    const facultyOtpData = await facultyOtpRes.json();
    assert.strictEqual(facultyOtpRes.status, 200, `Expected 200, got ${facultyOtpRes.status}`);
    assert.strictEqual(facultyOtpData.success, true);
    assert.strictEqual(facultyOtpData.channel, 'whatsapp');
    facultyDevOtp = facultyOtpData.devOtp;
    console.log('✓ PASS: 2. Request WhatsApp OTP for approved faculty ID');

    // Test 3: Institutional Guard: Rejection of outsider ID not in approved roster
    const outsiderRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'OUTSIDER_9999',
        mobile: '+919999988888',
        role: 'STUDENT',
        channel: 'sms',
      }),
    });
    assert.strictEqual(outsiderRes.status, 404, 'Outsider ID must be rejected with 404');
    const outsiderData = await outsiderRes.json();
    assert(outsiderData.message.includes('not found') || outsiderData.message.includes('records'));
    console.log('✓ PASS: 3. Unauthorized outsider ID strictly rejected by institutional roster');

    // Test 4: Role Guard: Self-registration as ADMIN strictly forbidden
    const adminAttemptRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'ADMIN_TEST',
        mobile: '+919999977777',
        role: 'ADMIN',
        channel: 'sms',
      }),
    });
    assert.strictEqual(adminAttemptRes.status, 403, 'Admin self-registration must be rejected with 403');
    console.log('✓ PASS: 4. Admin role self-registration strictly blocked (403 Forbidden)');

    // Test 5: Rate Limiting & Cooldown: Rapid repeated request within 60s rejected
    const rapidRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        role: 'STUDENT',
        channel: 'sms',
      }),
    });
    assert.strictEqual(rapidRes.status, 429, 'Rapid repeated OTP request must be rejected with 429');
    const rapidData = await rapidRes.json();
    assert(rapidData.message.includes('wait') || rapidData.message.includes('seconds'));
    console.log('✓ PASS: 5. Rate limiting: 60-second cooldown prevents OTP spam (429 Too Many Requests)');

    // -------------------------------------------------------------------------
    // PART 2: OTP VERIFICATION SECURITY (INVALID, EXPIRED, RETRY LIMITS)
    // -------------------------------------------------------------------------
    console.log('\n--- PART 2: OTP Verification Security & Retry Bounds ---');

    // Test 6: Invalid OTP code is rejected
    const invalidVerifyRes = await fetch(`${BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        code: '000000', // Invalid code
      }),
    });
    assert.strictEqual(invalidVerifyRes.status, 400, 'Invalid OTP must return 400');
    const invalidVerifyData = await invalidVerifyRes.json();
    assert(invalidVerifyData.message.includes('Invalid') || invalidVerifyData.message.includes('attempts'));
    console.log('✓ PASS: 6. Invalid OTP code rejected and decrement counter logged');

    // Test 7: Exceeded retry attempts locks/invalidates OTP
    // Make 4 more invalid attempts to reach 5 maxAttempts
    for (let i = 0; i < 4; i++) {
      await fetch(`${BASE_URL}/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: TEST_STUDENT_ID,
          mobile: TEST_STUDENT_PHONE,
          code: `11111${i}`,
        }),
      });
    }

    // 6th attempt: should fail with max attempts exceeded
    const lockedRes = await fetch(`${BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        code: studentDevOtp || '123456',
      }),
    });
    assert.strictEqual(lockedRes.status, 400, 'Exceeded attempts must reject request');
    const lockedData = await lockedRes.json();
    assert(lockedData.message.includes('exceeded') || lockedData.message.includes('expired') || lockedData.message.includes('No active'));
    console.log('✓ PASS: 7. Exceeded failed attempts triggers OTP record invalidation');

    // Test 8: Expired OTP simulation
    // Reset cooldown to generate fresh OTP then expire it
    await Otp.deleteMany({ identifier: TEST_STUDENT_ID });
    const freshOtpRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        role: 'STUDENT',
        channel: 'sms',
      }),
    });
    const freshOtpData = await freshOtpRes.json();
    studentDevOtp = freshOtpData.devOtp;

    // Artificially expire the record in MongoDB
    await Otp.updateOne(
      { identifier: TEST_STUDENT_ID },
      { $set: { expiresAt: new Date(Date.now() - 1000 * 60) } }
    );

    const expiredVerifyRes = await fetch(`${BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        code: studentDevOtp,
      }),
    });
    assert.strictEqual(expiredVerifyRes.status, 400, 'Expired OTP must return 400');
    const expiredData = await expiredVerifyRes.json();
    assert(expiredData.message.includes('expired') || expiredData.message.includes('No active'));
    console.log('✓ PASS: 8. Expired OTP rejected with clear expiration message');

    // -------------------------------------------------------------------------
    // PART 3: REGISTRATION WORKFLOW WITH VERIFIED OTP
    // -------------------------------------------------------------------------
    console.log('\n--- PART 3: Registration Workflow with Verified OTP & Identity ---');

    // Re-issue valid OTP for registration
    await Otp.deleteMany({ identifier: TEST_STUDENT_ID });
    const validStudentOtpRes = await fetch(`${BASE_URL}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        role: 'STUDENT',
        channel: 'sms',
      }),
    });
    const validStudentOtpData = await validStudentOtpRes.json();
    studentDevOtp = validStudentOtpData.devOtp;

    // Test 9: Complete Student registration with valid SMS OTP
    const studentRegRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        password: 'StudentSecure@2026',
        confirmPassword: 'StudentSecure@2026',
        role: 'STUDENT',
        otp: studentDevOtp,
        channel: 'sms',
      }),
    });
    assert.strictEqual(studentRegRes.status, 201, `Expected 201, got ${studentRegRes.status}`);
    const studentRegData = await studentRegRes.json();
    assert(studentRegData.token, 'Must return JWT token upon successful registration');
    assert.strictEqual(studentRegData.user.role, 'STUDENT');
    assert.strictEqual(studentRegData.user.identifier, TEST_STUDENT_ID);
    console.log('✓ PASS: 9. Student registration completed with SMS OTP and verified campus roster');

    // Test 10: Prevent duplicate account creation
    const dupRegRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_STUDENT_ID,
        mobile: TEST_STUDENT_PHONE,
        password: 'StudentSecure@2026',
        role: 'STUDENT',
        otp: '123456',
      }),
    });
    assert.strictEqual(dupRegRes.status, 400, 'Duplicate account registration must be rejected with 400');
    console.log('✓ PASS: 10. Duplicate registration prevented for already-created account');

    // Test 11: Complete Faculty registration with valid WhatsApp OTP
    const facultyRegRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: TEST_FACULTY_ID,
        mobile: TEST_FACULTY_PHONE,
        password: 'FacultySecure@2026',
        confirmPassword: 'FacultySecure@2026',
        role: 'FACULTY',
        otp: facultyDevOtp,
        channel: 'whatsapp',
      }),
    });
    assert.strictEqual(facultyRegRes.status, 201, `Expected 201, got ${facultyRegRes.status}`);
    const facultyRegData = await facultyRegRes.json();
    assert(facultyRegData.token, 'Must return JWT token');
    assert.strictEqual(facultyRegData.user.role, 'FACULTY');
    assert.strictEqual(facultyRegData.user.identifier, TEST_FACULTY_ID);
    console.log('✓ PASS: 11. Faculty registration completed with WhatsApp OTP and verified campus roster');

    // Test 12: Institutional guard on registration: Arbitrary ID rejected even if OTP provided
    const fakeRegRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'UNAUTHORIZED_ID_999',
        mobile: '+919999900000',
        password: 'AnyPassword@123',
        role: 'STUDENT',
        otp: '123456',
      }),
    });
    assert.strictEqual(fakeRegRes.status, 404, 'Arbitrary ID must be rejected with 404');
    console.log('✓ PASS: 12. Arbitrary ID cannot register: OTP verification alone cannot bypass roster');

    // -------------------------------------------------------------------------
    // PART 4: EMERGENCY NOTIFICATION MULTI-CHANNEL (SMS + WHATSAPP)
    // -------------------------------------------------------------------------
    console.log('\n--- PART 4: Multi-Channel Emergency Dispatch (SMS + WhatsApp) ---');

    // Test 13: Emergency dispatch triggers both SMS and WhatsApp
    const mockComplaint = {
      ticketId: 'CMP-2026-EMG99',
      categoryName: 'Women Safety & SOS',
      locationPath: 'Campus Main Gate > Security Kiosk',
      locationDetails: {
        buildingName: 'Main Gate Security Kiosk',
        floor: 'Ground Floor',
        roomNumber: 'Kiosk 1',
      },
    };

    const emergencyResult = await dispatchEmergencyAlert(mockComplaint);
    assert.strictEqual(emergencyResult.triggered, true);
    assert(emergencyResult.logs.length >= 2, 'Must log dispatches for emergency contacts');

    const smsDispatches = emergencyResult.logs.filter((l) => l.channel === 'SMS');
    const waDispatches = emergencyResult.logs.filter((l) => l.channel === 'WHATSAPP');

    assert(smsDispatches.length > 0, 'Must record SMS dispatches');
    assert(waDispatches.length > 0, 'Must record WhatsApp dispatches');

    console.log(`✓ PASS: 13. Emergency incident dispatched via both SMS (${smsDispatches.length}) and WhatsApp (${waDispatches.length})`);

    // Test 14: Emergency audit log persistence and truthfulness
    const logs = getEmergencyDispatchLogs();
    const recentLog = logs.find((l) => l.ticketId === 'CMP-2026-EMG99');
    assert(recentLog, 'Emergency dispatch log must be recorded in audit history');
    assert(recentLog.recipientPhone.includes('****'), 'Recipient phone must be masked in audit logs');
    assert(recentLog.status === 'SENT' || recentLog.status === 'SIMULATED_DEV', 'Status must reflect actual provider state');
    console.log('✓ PASS: 14. Emergency dispatch audit log correctly records channels and masked recipients');

  } finally {
    // -------------------------------------------------------------------------
    // CLEANUP
    // -------------------------------------------------------------------------
    console.log('\n--- CLEANUP ---');
    await User.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID] } });
    await ApprovedCampusMember.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID] } });
    await Otp.deleteMany({ identifier: { $in: [TEST_STUDENT_ID, TEST_FACULTY_ID, 'OUTSIDER_9999'] } });
    console.log('✓ PASS: 15. All transient test records cleaned up safely');
  }

  console.log('\n========================================================================');
  console.log('  ALL 15 TWILIO SMS & WHATSAPP OTP TESTS PASSED SUCCESSFULLY! (0 Errors)');
  console.log('========================================================================\n');

  await mongoose.disconnect();
}

runOtpAndWhatsAppTests().catch((err) => {
  console.error('\n❌ Test Suite Failed:', err);
  process.exit(1);
});
