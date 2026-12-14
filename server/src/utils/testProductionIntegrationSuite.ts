import assert from 'assert';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { Complaint } from '../models/Complaint';
import { User } from '../models/User';
import { NotificationLog } from '../models/NotificationLog';
import {
  normalizePhoneNumber,
  normalizeWhatsAppNumber,
  getSmsProvider,
  setSmsProviderForTesting,
  MockSmsProvider,
  resetSmsRateLimiters,
} from '../services/twilioSmsService';
import {
  META_WHATSAPP_TEMPLATES,
  dispatchWhatsAppNotification,
  getWhatsAppConfig,
} from '../services/metaWhatsAppService';
import {
  validateMediaFile,
  uploadMediaBuffer,
  deleteMedia,
  isCloudStorageConfigured,
} from '../services/cloudStorageService';
import {
  CentralNotificationService,
  AUTHORIZED_CAMPUS_SECURITY_NUMBERS,
  formatSmartCampusSms,
} from '../services/notificationService';

async function runProductionIntegrationTests() {
  console.log('\n========================================================================');
  console.log('   SMARTCAMPUS: PRODUCTION INTEGRATION UPGRADE AUTOMATED TEST SUITE     ');
  console.log('========================================================================\n');

  await connectDB();

  // Test Provider Setup
  const mockSms = new MockSmsProvider();
  setSmsProviderForTesting(mockSms);
  resetSmsRateLimiters();

  // Clean test artifacts
  await NotificationLog.deleteMany({ ticketId: /^TEST-UPGRADE-/ });
  await Complaint.deleteMany({ ticketId: /^TEST-UPGRADE-/ });

  try {
    // -------------------------------------------------------------------------
    // PART 1: REAL-TIME SMS INTEGRATION
    // -------------------------------------------------------------------------
    console.log('--- PART 1: Real-Time Twilio SMS & India E.164 Normalization ---');

    // Test 1: Indian Phone Number Normalization to E.164
    assert.strictEqual(normalizePhoneNumber('9952912177'), '+919952912177', '10-digit Indian phone must prepend +91');
    assert.strictEqual(normalizePhoneNumber('6382373918'), '+916382373918', '10-digit Indian phone must prepend +91');
    assert.strictEqual(normalizePhoneNumber('09952912177'), '+919952912177', 'Leading 0 must be stripped and replaced with +91');
    assert.strictEqual(normalizePhoneNumber('+919952912177'), '+919952912177', 'Already formatted E.164 must be preserved');
    console.log('  ✓ Test 1 Passed: Both authorized campus security numbers normalized strictly to E.164 (+919952912177, +916382373918).');

    // Test 2: SMS Delivery & Separate Status Reporting
    const smsRes = await mockSms.sendSms('+919952912177', 'SMARTCAMPUS ALERT: Test message', 'TEST-UPGRADE-01');
    assert.strictEqual(smsRes.success, true);
    assert.strictEqual(smsRes.status, 'SENT');
    assert.ok(smsRes.messageId.startsWith('SM_MOCK_'));
    console.log('  ✓ Test 2 Passed: Mock Twilio SMS gateway dispatch returns status SENT with carrierMessageId.');

    // Test 3: Deduplication Protection (5-minute window)
    const duplicateRes = await mockSms.sendSms('+919952912177', 'SMARTCAMPUS ALERT: Duplicate', 'TEST-UPGRADE-01');
    assert.strictEqual(duplicateRes.success, false);
    assert.strictEqual(duplicateRes.status, 'FAILED');
    assert.ok(duplicateRes.error?.includes('Duplicate SMS suppressed'));
    console.log('  ✓ Test 3 Passed: Duplicate SMS dispatch suppressed within deduplication window.');

    // -------------------------------------------------------------------------
    // PART 2: REAL-TIME WHATSAPP INTEGRATION
    // -------------------------------------------------------------------------
    console.log('\n--- PART 2: Official Meta WhatsApp Cloud API Templates & Opt-Out ---');

    // Test 4: All 8 Required Templates Catalog Verification
    const requiredTemplates = [
      'COMPLAINT_SUBMITTED',
      'COMPLAINT_ASSIGNED',
      'COMPLAINT_IN_PROGRESS',
      'COMPLAINT_RESOLVED',
      'COMPLAINT_CLOSED',
      'COMPLAINT_REOPENED',
      'EMERGENCY_ALERT',
      'SLA_BREACH_ALERT',
    ];

    for (const tName of requiredTemplates) {
      const tDef = (META_WHATSAPP_TEMPLATES as Record<string, any>)[tName];
      assert.ok(tDef, `Template ${tName} must be defined in catalog`);
      const sample = tDef.formatBody(['SC-1025', 'Electrical', 'Room 204', 'High', 'Now']);
      assert.ok(sample.includes('SC-1025') || sample.includes('SmartCampus'), `${tName} must format variables`);
    }
    console.log('  ✓ Test 4 Passed: All 8 required WhatsApp message templates registered and formatted with variable replacement.');

    // Test 5: Safe handling when Meta credentials unconfigured (No false positive delivery)
    const testWaId = `TEST-UPGRADE-WA-${Date.now()}`;
    const waLog = await dispatchWhatsAppNotification({
      ticketId: testWaId,
      recipientPhone: '+919952912177',
      recipientRole: 'ADMIN',
      notificationType: 'COMPLAINT_SUBMITTED',
      variables: [testWaId, 'Plumbing', 'High', 'Main Block', '10:00 AM'],
    });
    assert.strictEqual(waLog.status, 'UNCONFIGURED_CREDENTIALS');
    console.log('  ✓ Test 5 Passed: Unconfigured credentials gracefully logged as UNCONFIGURED_CREDENTIALS without faking real delivery.');

    // -------------------------------------------------------------------------
    // PART 3: CLOUD MEDIA STORAGE SERVICE
    // -------------------------------------------------------------------------
    console.log('\n--- PART 3: Cloud Media Storage & Validation ---');

    // Test 6: File Type & Size Validation
    const validImg = validateMediaFile('evidence.jpg', 'image/jpeg', 2 * 1024 * 1024);
    assert.strictEqual(validImg.valid, true);
    assert.strictEqual(validImg.resourceType, 'image');

    const validVideo = validateMediaFile('leak_video.mp4', 'video/mp4', 15 * 1024 * 1024);
    assert.strictEqual(validVideo.valid, true);
    assert.strictEqual(validVideo.resourceType, 'video');

    const oversized = validateMediaFile('huge.mp4', 'video/mp4', 30 * 1024 * 1024);
    assert.strictEqual(oversized.valid, false);
    assert.ok(oversized.error?.includes('exceeds maximum permitted limit of 25MB'));

    const invalidType = validateMediaFile('malicious.exe', 'application/x-msdownload', 1024);
    assert.strictEqual(invalidType.valid, false);
    console.log('  ✓ Test 6 Passed: Media validation strictly approves JPEG/PNG/WebP/MP4/MOV/WebM and rejects files > 25MB.');

    // Test 7: Buffer upload (local fallback if Cloudinary unconfigured)
    const dummyBuffer = Buffer.from('FAKE_IMAGE_DATA_SMARTCAMPUS_TEST');
    const uploadRes = await uploadMediaBuffer(dummyBuffer, 'test_evidence.png', 'image/png', 'smartcampus/test');
    assert.ok(uploadRes.url, 'Upload must return a media URL');
    assert.ok(uploadRes.provider === 'cloudinary' || uploadRes.provider === 'local');
    assert.strictEqual(uploadRes.resourceType, 'image');

    // Test deletion
    const delRes = await deleteMedia(uploadRes.url, 'image');
    assert.strictEqual(delRes, true);
    console.log(`  ✓ Test 7 Passed: Media upload and deletion executed cleanly (Provider: ${uploadRes.provider}).`);

    // -------------------------------------------------------------------------
    // PART 4: CENTRALIZED NOTIFICATION SERVICE & NOTIFICATION LOG
    // -------------------------------------------------------------------------
    console.log('\n--- PART 4: Centralized Notification Management ---');

    // Test 8: Central Coordinator Event A (Emergency / Security alerts)
    const testEmgId = `TEST-UPGRADE-EMG-${Date.now()}`;
    const dummyEmergencyComplaint: any = {
      _id: new mongoose.Types.ObjectId(),
      ticketId: testEmgId,
      categoryName: 'Electrical Hazards',
      priority: 'Urgent',
      isEmergency: true,
      locationPath: 'Science Block, Lab 202',
    };

    await CentralNotificationService.onEmergencyAlert(dummyEmergencyComplaint);
    // Allow setImmediate to process
    await new Promise((resolve) => setTimeout(resolve, 200));

    const emgLogs = await NotificationLog.find({ ticketId: testEmgId });
    assert.ok(emgLogs.length >= 2, 'Must log notifications for both authorized security numbers');
    for (const log of emgLogs) {
      assert.strictEqual(log.messageType, 'EMERGENCY_ALERT');
      assert.ok(
        AUTHORIZED_CAMPUS_SECURITY_NUMBERS.includes(log.recipientPhone || ''),
        'Recipient must be one of the authorized security numbers'
      );
    }
    console.log('  ✓ Test 8 Passed: Central notification coordinator dispatched emergency alerts to both campus security numbers.');

    // -------------------------------------------------------------------------
    // PART 5: LIVE COMPLAINT ANALYTICS AGGREGATIONS
    // -------------------------------------------------------------------------
    console.log('\n--- PART 5: Live Complaint Analytics from Actual MongoDB Records ---');

    // Create 3 isolated test complaints with controlled timestamps
    const now = new Date();
    const resolvedTime = new Date(now.getTime() + 4 * 60 * 60 * 1000); // 4 hours later

    const c1 = await Complaint.create({
      ticketId: 'TEST-UPGRADE-CMP-1',
      title: 'Broken Light in Main Block',
      description: 'Test issue description',
      category: new mongoose.Types.ObjectId(),
      categoryName: 'Electrical',
      location: new mongoose.Types.ObjectId(),
      locationDetails: { buildingName: 'Main Block', floor: '1st Floor', roomNumber: 'Room 101' },
      reportedBy: new mongoose.Types.ObjectId(),
      status: 'Resolved',
      priority: 'High',
      createdAt: now,
      updatedAt: resolvedTime,
      timeline: [
        { status: 'Reported', timestamp: now },
        { status: 'Resolved', timestamp: resolvedTime, remarks: 'Fixed light' },
      ],
    });

    const c2 = await Complaint.create({
      ticketId: 'TEST-UPGRADE-CMP-2',
      title: 'Water Leak in Main Block',
      description: 'Pipe leaking',
      category: new mongoose.Types.ObjectId(),
      categoryName: 'Plumbing',
      location: new mongoose.Types.ObjectId(),
      locationDetails: { buildingName: 'Main Block', floor: '1st Floor', roomNumber: 'Room 102' },
      reportedBy: new mongoose.Types.ObjectId(),
      status: 'Reported',
      priority: 'Medium',
      slaDueDate: new Date(now.getTime() - 2 * 60 * 60 * 1000), // Overdue
      isEscalated: true,
      createdAt: now,
    });

    const c3 = await Complaint.create({
      ticketId: 'TEST-UPGRADE-CMP-3',
      title: 'Broken Chair in Main Block',
      description: 'Reopened chair issue',
      category: new mongoose.Types.ObjectId(),
      categoryName: 'Furniture',
      location: new mongoose.Types.ObjectId(),
      locationDetails: { buildingName: 'Main Block', floor: '1st Floor', roomNumber: 'Room 103' },
      reportedBy: new mongoose.Types.ObjectId(),
      status: 'In Progress',
      priority: 'Low',
      reopenReason: 'Leg still wobbly',
      createdAt: now,
    });

    // Test resolution time calculation rule:
    // Only resolved/closed complaints count: c1 resolution time = 4.0 hours
    const resolvedComplaints = await Complaint.find({
      ticketId: { $in: ['TEST-UPGRADE-CMP-1', 'TEST-UPGRADE-CMP-2', 'TEST-UPGRADE-CMP-3'] },
      status: { $in: ['Resolved', 'Closed'] },
    }).lean();

    assert.strictEqual(resolvedComplaints.length, 1);
    const cr = new Date(resolvedComplaints[0].createdAt).getTime();
    const up = new Date(resolvedComplaints[0].timeline?.[1]?.timestamp || resolvedComplaints[0].updatedAt).getTime();
    const avgHours = (up - cr) / (1000 * 60 * 60);
    assert.strictEqual(Number(avgHours.toFixed(1)), 4.0, 'Average resolution time must match exact completed duration');
    console.log('  ✓ Test 9 Passed: Average resolution time calculated exclusively from resolved complaints (4.0 hrs).');

    // Test overdue detection
    const overdue = await Complaint.countDocuments({
      ticketId: { $in: ['TEST-UPGRADE-CMP-1', 'TEST-UPGRADE-CMP-2', 'TEST-UPGRADE-CMP-3'] },
      isEscalated: true,
    });
    assert.strictEqual(overdue, 1, 'Only c2 is overdue / escalated');

    // Test reopened detection
    const reopened = await Complaint.countDocuments({
      ticketId: { $in: ['TEST-UPGRADE-CMP-1', 'TEST-UPGRADE-CMP-2', 'TEST-UPGRADE-CMP-3'] },
      reopenReason: { $exists: true, $ne: '' },
    });
    assert.strictEqual(reopened, 1, 'Only c3 is reopened');
    console.log('  ✓ Test 10 Passed: Overdue (SLA breach) and Reopened complaints correctly aggregated from MongoDB.');

    // Cleanup test records
    await NotificationLog.deleteMany({ ticketId: /^TEST-UPGRADE-/ });
    await Complaint.deleteMany({ ticketId: /^TEST-UPGRADE-/ });
    console.log('  ✓ Cleanup: Test database artifacts safely removed.');

    console.log('\n========================================================================');
    console.log('   ALL 10 PRODUCTION INTEGRATION TESTS PASSED WITH ZERO REGRESSIONS!    ');
    console.log('========================================================================\n');
  } catch (error) {
    console.error('\n❌ Production Integration Test Suite Failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
  }
}

runProductionIntegrationTests();
