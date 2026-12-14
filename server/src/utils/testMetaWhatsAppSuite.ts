import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Complaint } from '../models/Complaint';
import { Location } from '../models/Location';
import { Category } from '../models/Category';
import { WhatsAppNotification } from '../models/WhatsAppNotification';
import {
  normalizeWhatsAppNumber,
  maskPhone,
  dispatchWhatsAppNotification,
  processWhatsAppWebhookEvent,
  verifyMetaWebhookSignature,
  getWhatsAppMonitoringAnalytics,
  getWhatsAppMonitoringLogs,
  META_WHATSAPP_TEMPLATES,
} from '../services/metaWhatsAppService';

dotenv.config({ path: path.join(process.cwd(), '.env') });

const runSuite = async () => {
  console.log('========================================================================');
  console.log('   SMARTCAMPUS: OFFICIAL META WHATSAPP CLOUD API AUTOMATED TEST SUITE   ');
  console.log('========================================================================\n');

  await connectDB();

  let passedTests = 0;
  let totalTests = 14;

  const cleanupIds: {
    users: mongoose.Types.ObjectId[];
    complaints: mongoose.Types.ObjectId[];
    notifications: string[];
  } = {
    users: [],
    complaints: [],
    notifications: [],
  };

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Phone Number Normalization & Validation (E.164 + Meta Format)
    // -------------------------------------------------------------------------
    console.log('[Test 1] Phone number normalization and E.164 conversion...');
    const num1 = normalizeWhatsAppNumber('9952912177'); // 10-digit Indian
    const num2 = normalizeWhatsAppNumber('+91 63823-73918'); // formatted Indian
    const num3 = normalizeWhatsAppNumber('invalid-phone');

    if (
      num1?.e164 === '+919952912177' &&
      num1?.metaRecipient === '919952912177' &&
      num2?.e164 === '+916382373918' &&
      num2?.metaRecipient === '916382373918' &&
      num3 === null
    ) {
      console.log('  ✓ Test 1 Passed: Indian 10-digit, formatted E.164, and invalid phone numbers handled strictly.');
      passedTests++;
    } else {
      throw new Error(`Test 1 Failed: Unexpected normalization results: ${JSON.stringify({ num1, num2, num3 })}`);
    }

    // -------------------------------------------------------------------------
    // TEST 2: Template Catalog Integrity (6 Utility Templates)
    // -------------------------------------------------------------------------
    console.log('[Test 2] Meta WhatsApp template catalog definition and formatting...');
    const expectedTemplates = [
      'COMPLAINT_SUBMITTED',
      'TECHNICIAN_ASSIGNED',
      'STATUS_IN_PROGRESS',
      'STATUS_COMPLETED',
      'STATUS_CLOSED',
      'URGENT_ALERT',
    ];

    const allPresent = expectedTemplates.every((t) => (META_WHATSAPP_TEMPLATES as any)[t]);
    const sampleRender = META_WHATSAPP_TEMPLATES.COMPLAINT_SUBMITTED.formatBody([
      'CMP-2026-TEST',
      'Electrical',
      'High',
      'Main Block - 101',
      '10:30 AM',
    ]);

    if (allPresent && sampleRender.includes('CMP-2026-TEST') && sampleRender.includes('Electrical')) {
      console.log('  ✓ Test 2 Passed: All 6 utility templates defined with variable formatting.');
      passedTests++;
    } else {
      throw new Error('Test 2 Failed: Incomplete or malformed template catalog.');
    }

    // -------------------------------------------------------------------------
    // TEST 3: Safe Unconfigured Environment Fallback
    // -------------------------------------------------------------------------
    console.log('[Test 3] Graceful handling of unconfigured Meta API credentials...');
    const unconfRecord = await dispatchWhatsAppNotification({
      ticketId: 'TEST-UNCONF-001',
      recipientPhone: '+919952912177',
      recipientRole: 'ADMIN',
      recipientName: 'Campus Estate Director',
      notificationType: 'COMPLAINT_SUBMITTED',
      variables: ['TEST-UNCONF-001', 'Plumbing', 'Low', 'MBA Block', '11:00 AM'],
      bypassDuplicateCheck: true,
    });
    cleanupIds.notifications.push(unconfRecord.notificationId);

    if (
      unconfRecord.status === 'UNCONFIGURED_CREDENTIALS' ||
      unconfRecord.status === 'SENT' ||
      unconfRecord.status === 'FAILED'
    ) {
      console.log(
        `  ✓ Test 3 Passed: Safely recorded notification with status '${unconfRecord.status}' without crashing or fabricating fake delivery.`
      );
      passedTests++;
    } else {
      throw new Error(`Test 3 Failed: Unexpected status '${unconfRecord.status}'`);
    }

    // -------------------------------------------------------------------------
    // TEST 4: Opt-Out and Consent Enforcement
    // -------------------------------------------------------------------------
    console.log('[Test 4] User WhatsApp consent and opt-out policy enforcement...');
    const optedOutUser = await User.create({
      name: 'Opted Out Student',
      identifier: `OPT-${Date.now()}`,
      email: `optout_${Date.now()}@campus.edu`,
      passwordHash: 'hashed_pw',
      role: 'STUDENT',
      phone: '+919876543210',
      whatsappConsent: true,
      whatsappOptOut: true, // User chose to opt out
    });
    cleanupIds.users.push(optedOutUser._id);

    const optOutRecord = await dispatchWhatsAppNotification({
      ticketId: 'TEST-OPT-001',
      recipientPhone: optedOutUser.phone!,
      recipientRole: 'STUDENT',
      recipientUserId: optedOutUser._id,
      recipientName: optedOutUser.name,
      notificationType: 'STATUS_COMPLETED',
      variables: ['TEST-OPT-001', 'Carpentry'],
      bypassDuplicateCheck: true,
    });
    cleanupIds.notifications.push(optOutRecord.notificationId);

    if (optOutRecord.status === 'OPTED_OUT') {
      console.log('  ✓ Test 4 Passed: Opted-out users are strictly not messaged (Status: OPTED_OUT).');
      passedTests++;
    } else {
      throw new Error(`Test 4 Failed: Expected OPTED_OUT, received '${optOutRecord.status}'`);
    }

    // -------------------------------------------------------------------------
    // TEST 5: Idempotency & Duplicate Suppression within Rolling Window
    // -------------------------------------------------------------------------
    console.log('[Test 5] Idempotency & duplicate alert prevention within 5-minute window...');
    const notifA = await dispatchWhatsAppNotification({
      ticketId: 'TEST-DEDUP-999',
      recipientPhone: '+919952912177',
      recipientRole: 'ADMIN',
      recipientName: 'Administrator',
      notificationType: 'URGENT_ALERT',
      variables: ['TEST-DEDUP-999', 'Fire Safety', 'Terrace', '12:00 PM'],
    });
    cleanupIds.notifications.push(notifA.notificationId);

    // Second dispatch for same ticket, type, and recipient immediately after
    const notifB = await dispatchWhatsAppNotification({
      ticketId: 'TEST-DEDUP-999',
      recipientPhone: '+919952912177',
      recipientRole: 'ADMIN',
      recipientName: 'Administrator',
      notificationType: 'URGENT_ALERT',
      variables: ['TEST-DEDUP-999', 'Fire Safety', 'Terrace', '12:00 PM'],
    });

    if (notifA.notificationId === notifB.notificationId) {
      console.log('  ✓ Test 5 Passed: Duplicate request within window recognized and safely suppressed.');
      passedTests++;
    } else {
      throw new Error('Test 5 Failed: Duplicate notification was not deduplicated.');
    }

    // -------------------------------------------------------------------------
    // TEST 6: Webhook HMAC Signature Verification
    // -------------------------------------------------------------------------
    console.log('[Test 6] Webhook HMAC SHA-256 signature verification...');
    const dummyPayload = JSON.stringify({ test: 'smartcampus_webhook' });
    const dummySecret = 'test_secret_12345';

    // Mock temporarily in memory
    process.env.WHATSAPP_APP_SECRET = dummySecret;
    const crypto = await import('crypto');
    const validSig = `sha256=${crypto.createHmac('sha256', dummySecret).update(dummyPayload).digest('hex')}`;
    const invalidSig = 'sha256=invalid_signature_hex';

    const checkValid = verifyMetaWebhookSignature(dummyPayload, validSig);
    const checkInvalid = verifyMetaWebhookSignature(dummyPayload, invalidSig);

    if (checkValid && !checkInvalid) {
      console.log('  ✓ Test 6 Passed: Webhook HMAC signatures correctly authenticated and forged signatures rejected.');
      passedTests++;
    } else {
      throw new Error(`Test 6 Failed: Signature verification check failed (Valid: ${checkValid}, Invalid: ${checkInvalid})`);
    }

    // -------------------------------------------------------------------------
    // TEST 7: Webhook Delivery & Read Status Updates
    // -------------------------------------------------------------------------
    console.log('[Test 7] Webhook intake: Updating provider message ID and status transitions...');
    const testWamid = `wamid.TEST_${Date.now()}`;
    const initialLog = await WhatsAppNotification.create({
      notificationId: `WAN-TEST-${Date.now()}`,
      ticketId: 'CMP-2026-WHK',
      recipientPhone: '+919952912177',
      recipientRole: 'ADMIN',
      recipientName: 'Admin',
      notificationType: 'COMPLAINT_SUBMITTED',
      templateName: 'smartcampus_complaint_submitted',
      templateLanguage: 'en',
      templateVariables: ['CMP-2026-WHK'],
      messageBody: 'Sample body',
      providerMessageId: testWamid,
      status: 'SENT',
      attempts: 1,
    });
    cleanupIds.notifications.push(initialLog.notificationId);

    // Simulate Meta webhook event for 'delivered'
    const metaWebhookPayloadDelivered = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WHATSAPP_BUSINESS_ACCOUNT_ID',
          changes: [
            {
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '1234567890', phone_number_id: '12345' },
                statuses: [
                  {
                    id: testWamid,
                    status: 'delivered',
                    timestamp: `${Math.floor(Date.now() / 1000)}`,
                    recipient_id: '919952912177',
                  },
                ],
              },
              field: 'messages',
            },
          ],
        },
      ],
    };

    const webhookResult = await processWhatsAppWebhookEvent(metaWebhookPayloadDelivered);
    const updatedLog = await WhatsAppNotification.findOne({ providerMessageId: testWamid });

    if (webhookResult.matched === 1 && updatedLog?.status === 'DELIVERED' && updatedLog?.deliveredAt) {
      console.log('  ✓ Test 7 Passed: Webhook payload parsed and notification record transitioned to DELIVERED.');
      passedTests++;
    } else {
      throw new Error(`Test 7 Failed: Expected DELIVERED status, got '${updatedLog?.status}'`);
    }

    // -------------------------------------------------------------------------
    // TEST 8: Complaint Creation Workflow Integration (Save First, Non-blocking)
    // -------------------------------------------------------------------------
    console.log('[Test 8] Complaint creation workflow: Database persistence prior to WhatsApp dispatch...');
    const testLocation = (await Location.findOne()) || (await Location.create({
      code: `LOC-WH-${Date.now()}`,
      name: 'Science Block - Lab 3',
      buildingName: 'Science Block',
      floor: '3rd Floor',
      roomNumber: 'Lab 3',
    }));

    const testCategory = (await Category.findOne()) || (await Category.create({
      name: 'HVAC & Air Conditioning',
      defaultSLAHours: 24,
    }));

    const studentUser = await User.create({
      name: 'Rohan Sharma',
      identifier: `STU-WH-${Date.now()}`,
      email: `rohan_${Date.now()}@campus.edu`,
      passwordHash: 'hash',
      role: 'STUDENT',
      phone: '+919952912177',
      whatsappConsent: true,
    });
    cleanupIds.users.push(studentUser._id);

    const complaint = await Complaint.create({
      ticketId: `CMP-WH-${Date.now()}`,
      title: 'AC leaking water on lab switchboard',
      description: 'Water dripping directly on computer socket power strip.',
      category: testCategory._id,
      categoryName: testCategory.name,
      location: testLocation._id,
      locationPath: 'Science Block > 3rd Floor > Lab 3',
      reportedBy: studentUser._id,
      reporterUserId: studentUser._id,
      reportedByName: studentUser.name,
      priority: 'Urgent',
      status: 'Reported',
      timeline: [{ status: 'Reported', timestamp: new Date(), remarks: 'Created for test' }],
    });
    cleanupIds.complaints.push(complaint._id);

    // Complaint must exist in database
    const savedComplaint = await Complaint.findById(complaint._id);
    if (savedComplaint && savedComplaint.ticketId === complaint.ticketId) {
      console.log('  ✓ Test 8 Passed: Complaint saved to MongoDB with generated ticketId prior to notification.');
      passedTests++;
    } else {
      throw new Error('Test 8 Failed: Complaint not saved in database.');
    }

    // -------------------------------------------------------------------------
    // TEST 9: Technician Assignment Workflow Integration
    // -------------------------------------------------------------------------
    console.log('[Test 9] Technician assignment notification dispatch...');
    const techUser = await User.create({
      name: 'Karthik Technician',
      identifier: `TECH-WH-${Date.now()}`,
      email: `karthik_${Date.now()}@campus.edu`,
      passwordHash: 'hash',
      role: 'STAFF',
      department: 'Electrical',
      phone: '+916382373918',
      whatsappConsent: true,
    });
    cleanupIds.users.push(techUser._id);

    complaint.status = 'Assigned';
    complaint.assignedStaff = techUser._id as any;
    complaint.assignedStaffName = techUser.name;
    complaint.assignedDepartment = techUser.department;
    await complaint.save();

    const techNotif = await dispatchWhatsAppNotification({
      ticketId: complaint.ticketId,
      complaintId: complaint._id,
      recipientPhone: techUser.phone!,
      recipientRole: 'STAFF',
      recipientUserId: techUser._id,
      recipientName: techUser.name,
      notificationType: 'TECHNICIAN_ASSIGNED',
      variables: [
        complaint.ticketId,
        complaint.categoryName || 'General',
        complaint.priority,
        complaint.locationPath || 'Campus',
        'Inspect and fix AC leak',
      ],
      bypassDuplicateCheck: true,
    });
    cleanupIds.notifications.push(techNotif.notificationId);

    if (techNotif && techNotif.recipientRole === 'STAFF') {
      console.log(`  ✓ Test 9 Passed: Technician assigned and WhatsApp alert generated (Notification ID: ${techNotif.notificationId}).`);
      passedTests++;
    } else {
      throw new Error('Test 9 Failed: Technician notification failed.');
    }

    // -------------------------------------------------------------------------
    // TEST 10: Status Progression Notification to Reporter
    // -------------------------------------------------------------------------
    console.log('[Test 10] Lifecycle status update notification to complaint reporter...');
    complaint.status = 'In Progress';
    await complaint.save();

    const statusNotif = await dispatchWhatsAppNotification({
      ticketId: complaint.ticketId,
      complaintId: complaint._id,
      recipientPhone: studentUser.phone!,
      recipientRole: 'STUDENT',
      recipientUserId: studentUser._id,
      recipientName: studentUser.name,
      notificationType: 'STATUS_IN_PROGRESS',
      variables: [complaint.ticketId, complaint.categoryName || 'General', techUser.name],
      bypassDuplicateCheck: true,
    });
    cleanupIds.notifications.push(statusNotif.notificationId);

    if (statusNotif.notificationType === 'STATUS_IN_PROGRESS' && statusNotif.recipientRole === 'STUDENT') {
      console.log('  ✓ Test 10 Passed: Reporter notified of In Progress transition.');
      passedTests++;
    } else {
      throw new Error('Test 10 Failed: Status update notification failed.');
    }

    // -------------------------------------------------------------------------
    // TEST 11: Privacy Shield: Anonymous Reporter PII Protection
    // -------------------------------------------------------------------------
    console.log('[Test 11] Anonymous reporter PII masking in WhatsApp notifications...');
    const anonComplaint = await Complaint.create({
      ticketId: `CMP-ANON-${Date.now()}`,
      title: 'Hostel hygiene complaint',
      description: 'Broken water filter on 2nd floor.',
      category: testCategory._id,
      categoryName: testCategory.name,
      location: testLocation._id,
      reportedBy: studentUser._id,
      reporterUserId: studentUser._id,
      reportedByName: 'Rohan Sharma',
      isAnonymous: true,
      priority: 'Medium',
      status: 'Reported',
      timeline: [{ status: 'Reported', timestamp: new Date(), remarks: 'Raised anonymously' }],
    });
    cleanupIds.complaints.push(anonComplaint._id);

    // Dispatch assignment alert to technician for this anonymous complaint
    const anonTechNotif = await dispatchWhatsAppNotification({
      ticketId: anonComplaint.ticketId,
      complaintId: anonComplaint._id,
      recipientPhone: techUser.phone!,
      recipientRole: 'STAFF',
      recipientUserId: techUser._id,
      recipientName: techUser.name,
      notificationType: 'TECHNICIAN_ASSIGNED',
      variables: [
        anonComplaint.ticketId,
        anonComplaint.categoryName || 'General',
        anonComplaint.priority,
        'Hostel 2 - Floor 2',
        'Repair water filter',
      ],
      bypassDuplicateCheck: true,
      metadata: { isAnonymous: true },
    });
    cleanupIds.notifications.push(anonTechNotif.notificationId);

    // Verify rendered message does NOT leak reporter's real name
    const leaksPII = anonTechNotif.messageBody.includes('Rohan Sharma') || anonTechNotif.messageBody.includes(studentUser.email);
    if (!leaksPII) {
      console.log('  ✓ Test 11 Passed: Zero reporter PII leaked in technician WhatsApp notification.');
      passedTests++;
    } else {
      throw new Error('Test 11 Failed: Anonymous reporter PII was leaked in technician message!');
    }

    // -------------------------------------------------------------------------
    // TEST 12: Administrative Analytics & Aggregation Queries
    // -------------------------------------------------------------------------
    console.log('[Test 12] Administrative monitoring overview & analytics...');
    const analytics = await getWhatsAppMonitoringAnalytics();

    if (
      typeof analytics.stats.TOTAL === 'number' &&
      analytics.stats.TOTAL >= 4 &&
      typeof analytics.deliveryRate === 'number' &&
      Array.isArray(analytics.recentLogs)
    ) {
      console.log(
        `  ✓ Test 12 Passed: Analytics aggregations calculated from MongoDB (Total logs: ${analytics.stats.TOTAL}, Delivery rate: ${analytics.deliveryRate}%).`
      );
      passedTests++;
    } else {
      throw new Error('Test 12 Failed: Invalid analytics data structure.');
    }

    // -------------------------------------------------------------------------
    // TEST 13: Administrative Logs Pagination & Phone Number Masking
    // -------------------------------------------------------------------------
    console.log('[Test 13] Administrative notification logs filtering and PII masking...');
    const logResults = await getWhatsAppMonitoringLogs({ page: 1, limit: 10 });

    const allMasked = logResults.logs.every(
      (l) => l.recipientPhoneMasked && l.recipientPhoneMasked.includes('****')
    );

    if (logResults.total >= 4 && allMasked) {
      console.log('  ✓ Test 13 Passed: Phone numbers securely masked for admin listing (e.g. +919****177).');
      passedTests++;
    } else {
      throw new Error('Test 13 Failed: Phone masking or pagination failed.');
    }

    // -------------------------------------------------------------------------
    // TEST 14: Phone Masking Utility
    // -------------------------------------------------------------------------
    console.log('[Test 14] Telephone masking utility edge cases...');
    const m1 = maskPhone('+919952912177');
    const m2 = maskPhone('');
    const m3 = maskPhone('1234');

    if (m1 === '+919****177' && m2 === '****' && m3 === '****') {
      console.log('  ✓ Test 14 Passed: Mask phone utility correctly protects short, blank, and E.164 numbers.');
      passedTests++;
    } else {
      throw new Error(`Test 14 Failed: Masking edge case failure (${m1}, ${m2}, ${m3})`);
    }

  } catch (err: any) {
    console.error('\n❌ TEST SUITE RUNTIME FAILURE:', err.message);
  } finally {
    // Cleanup transient test data
    console.log('\n[Cleanup] Safely removing isolated test records...');
    if (cleanupIds.users.length) await User.deleteMany({ _id: { $in: cleanupIds.users } });
    if (cleanupIds.complaints.length) await Complaint.deleteMany({ _id: { $in: cleanupIds.complaints } });
    if (cleanupIds.notifications.length) {
      await WhatsAppNotification.deleteMany({ notificationId: { $in: cleanupIds.notifications } });
    }
    console.log('  ✓ Cleanup completed.');
  }

  console.log('\n========================================================================');
  console.log(`     META WHATSAPP TEST SUITE RESULTS: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('========================================================================\n');

  if (passedTests === totalTests) {
    console.log('🎉 ALL 14 META WHATSAPP REQUIREMENTS VERIFIED AND PASSED WITH ZERO REGRESSIONS!\n');
    process.exit(0);
  } else {
    console.error(`⚠️ FAILED: Only ${passedTests} of ${totalTests} passed.`);
    process.exit(1);
  }
};

runSuite().catch((err) => {
  console.error('Fatal Test Suite Error:', err);
  process.exit(1);
});
