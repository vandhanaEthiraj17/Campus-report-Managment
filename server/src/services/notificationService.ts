import { Types } from 'mongoose';
import { IComplaint } from '../models/Complaint';
import { User, IUser } from '../models/User';
import { NotificationLog, INotificationLog, UnifiedDeliveryStatus, UnifiedNotificationType } from '../models/NotificationLog';
import { getSmsProvider, normalizePhoneNumber, ISmsDispatchResult } from './twilioSmsService';
import { maskPhoneNumber } from './emergencyNotificationService';
import {
  dispatchWhatsAppNotification,
  getAdminWhatsAppRecipients,
  normalizeWhatsAppNumber,
  getWhatsAppConfig,
} from './metaWhatsAppService';
import {
  emitComplaintCreated,
  emitComplaintAssigned,
  emitComplaintStatusChanged,
  emitEmergencyIncidentCreated,
} from './socketService';

// Authorized Campus Security & Safety Coordinator Phone Numbers (E.164)
export const AUTHORIZED_CAMPUS_SECURITY_NUMBERS = [
  '+919952912177',
  '+916382373918',
];

// Helper to format standardized SMARTCAMPUS SMS Messages
export const formatSmartCampusSms = (
  type: UnifiedNotificationType,
  data: {
    ticketId: string;
    category?: string;
    location?: string;
    priority?: string;
    status?: string;
    extra?: string;
  }
): string => {
  switch (type) {
    case 'EMERGENCY_ALERT':
      return (
        `SMARTCAMPUS ALERT\n\n` +
        `New emergency complaint received.\n\n` +
        `Complaint ID: ${data.ticketId}\n` +
        `Category: ${data.category || 'General'}\n` +
        `Location: ${data.location || 'Campus Premises'}\n` +
        `Priority: ${data.priority || 'URGENT'}\n\n` +
        `Please review the complaint immediately.`
      );

    case 'COMPLAINT_SUBMITTED':
      return (
        `SMARTCAMPUS ALERT\n\n` +
        `New maintenance complaint registered.\n\n` +
        `Complaint ID: ${data.ticketId}\n` +
        `Category: ${data.category || 'General'}\n` +
        `Location: ${data.location || 'Campus Premises'}\n` +
        `Priority: ${data.priority || 'Medium'}\n\n` +
        `View details in the SmartCampus Admin Dashboard.`
      );

    case 'COMPLAINT_ASSIGNED':
      return (
        `SMARTCAMPUS WORK ORDER\n\n` +
        `Task assigned for execution.\n\n` +
        `Complaint ID: ${data.ticketId}\n` +
        `Category: ${data.category || 'General'}\n` +
        `Location: ${data.location || 'Campus Premises'}\n` +
        `Priority: ${data.priority || 'Medium'}\n` +
        `Instructions: ${data.extra || 'Inspect and execute repair on site.'}\n\n` +
        `Please log in to your staff workspace to accept and update.`
      );

    case 'STATUS_IN_PROGRESS':
    case 'STATUS_RESOLVED':
    case 'STATUS_CLOSED':
    case 'STATUS_REOPENED':
      return (
        `SMARTCAMPUS UPDATE\n\n` +
        `Complaint Status Update.\n\n` +
        `Complaint ID: ${data.ticketId}\n` +
        `Category: ${data.category || 'General'}\n` +
        `Location: ${data.location || 'Campus Premises'}\n` +
        `Status: ${data.status || 'Updated'}\n\n` +
        `Track your complaint at: SmartCampus Portal`
      );

    case 'SLA_BREACH_ALERT':
      return (
        `SMARTCAMPUS SLA ALERT\n\n` +
        `SLA Deadline Exceeded!\n\n` +
        `Complaint ID: ${data.ticketId}\n` +
        `Category: ${data.category || 'General'}\n` +
        `Location: ${data.location || 'Campus Premises'}\n` +
        `Priority: Escalated to URGENT\n\n` +
        `Immediate supervisory intervention is required.`
      );

    default:
      return `SMARTCAMPUS ALERT: Ticket ${data.ticketId} - Status: ${data.status || 'Updated'}`;
  }
};

/**
 * Dispatches an SMS alert, logs outcome in NotificationLog, and returns the result.
 */
export const dispatchSmsNotification = async (options: {
  ticketId: string;
  complaintId?: Types.ObjectId;
  recipientPhone: string;
  recipientName?: string;
  recipientRole?: string;
  recipientUserId?: Types.ObjectId;
  messageType: UnifiedNotificationType;
  messageText: string;
}): Promise<INotificationLog> => {
  const normalized = normalizePhoneNumber(options.recipientPhone);
  const masked = maskPhoneNumber(normalized);
  const notificationId = `SMS-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const smsProvider = getSmsProvider();
  let dispatchResult: ISmsDispatchResult;

  try {
    dispatchResult = await smsProvider.sendSms(normalized, options.messageText, `${options.ticketId}_${options.messageType}`);
  } catch (err: any) {
    dispatchResult = {
      success: false,
      messageId: `ERR-${Date.now()}`,
      status: 'FAILED',
      recipientMasked: masked,
      error: err.message,
      timestamp: new Date(),
    };
  }

  let finalStatus: UnifiedDeliveryStatus = 'PENDING';
  const statusStr = dispatchResult.status as string;
  if (statusStr === 'DELIVERED') finalStatus = 'DELIVERED';
  else if (statusStr === 'SENT' || statusStr === 'QUEUED') finalStatus = 'SENT';
  else if (statusStr === 'SIMULATED_DEV' || statusStr === 'SIMULATED') finalStatus = 'SIMULATED';
  else if (statusStr === 'FAILED' || statusStr === 'UNAVAILABLE_NO_GATEWAY' || statusStr === 'UNDELIVERED') finalStatus = 'FAILED';

  const logRecord = await NotificationLog.create({
    notificationId,
    ticketId: options.ticketId,
    complaintId: options.complaintId,
    channel: 'SMS',
    recipientPhone: normalized,
    recipientPhoneMasked: masked,
    recipientName: options.recipientName || 'Campus Member',
    recipientRole: options.recipientRole || 'MEMBER',
    recipientUserId: options.recipientUserId,
    messageType: options.messageType,
    messageBody: options.messageText,
    provider: 'TWILIO',
    providerMessageId: dispatchResult.carrierMessageId || dispatchResult.messageId,
    status: finalStatus,
    failureReason: dispatchResult.error || dispatchResult.notes,
    sentAt: dispatchResult.success ? new Date() : undefined,
    deliveredAt: finalStatus === 'DELIVERED' ? new Date() : undefined,
  });

  return logRecord;
};

// ==============================================================================
// CENTRAL NOTIFICATION COORDINATOR API
// ==============================================================================

export class CentralNotificationService {
  /**
   * Event A: New Complaint Submitted
   */
  public static async onComplaintSubmitted(complaint: IComplaint): Promise<void> {
    setImmediate(async () => {
      try {
        const loc = complaint.locationDetails
          ? `${complaint.locationDetails.buildingName}, ${complaint.locationDetails.roomNumber || ''}`.trim()
          : complaint.locationPath || 'Campus Facility';

        const isUrgentOrEmergency =
          complaint.isEmergency ||
          complaint.priority === 'High' ||
          complaint.priority === 'Urgent';

        if (isUrgentOrEmergency) {
          // Immediately alert both authorized campus security numbers
          for (const phone of AUTHORIZED_CAMPUS_SECURITY_NUMBERS) {
            const smsBody = formatSmartCampusSms('EMERGENCY_ALERT', {
              ticketId: complaint.ticketId,
              category: complaint.categoryName,
              location: loc,
              priority: complaint.priority,
            });

            await dispatchSmsNotification({
              ticketId: complaint.ticketId,
              complaintId: complaint._id,
              recipientPhone: phone,
              recipientName: phone.endsWith('2177') ? 'Security Officer 1' : 'Security Officer 2',
              recipientRole: 'CAMPUS_SECURITY',
              messageType: 'EMERGENCY_ALERT',
              messageText: smsBody,
            });

            // Also dispatch Meta WhatsApp Emergency Notification
            await dispatchWhatsAppNotification({
              ticketId: complaint.ticketId,
              complaintId: complaint._id,
              recipientPhone: phone,
              recipientRole: 'CAMPUS_SECURITY',
              recipientName: 'Campus Security Desk',
              notificationType: 'EMERGENCY_ALERT',
              variables: [
                complaint.ticketId,
                complaint.categoryName || 'Emergency',
                loc,
                new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
              ],
            });
          }
        } else {
          // Routine complaint: notify administrative recipients without spamming security
          const adminRecipients = await getAdminWhatsAppRecipients();
          for (const phone of adminRecipients) {
            // WhatsApp intake alert
            await dispatchWhatsAppNotification({
              ticketId: complaint.ticketId,
              complaintId: complaint._id,
              recipientPhone: phone,
              recipientRole: 'ADMIN',
              recipientName: 'Administrator',
              notificationType: 'COMPLAINT_SUBMITTED',
              variables: [
                complaint.ticketId,
                complaint.categoryName || 'General',
                complaint.priority || 'Medium',
                loc,
                new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
              ],
            });
          }
        }

        // Real-time WebSocket emission
        emitComplaintCreated(complaint);
      } catch (err) {
        console.error('[NotificationCoordinator onComplaintSubmitted Error]:', err);
      }
    });
  }

  /**
   * Event B: Complaint Assigned to Technician
   */
  public static async onComplaintAssigned(complaint: IComplaint, technicianUser: any): Promise<void> {
    setImmediate(async () => {
      try {
        if (!technicianUser || !technicianUser.phone) return;

        const loc = complaint.locationDetails
          ? `${complaint.locationDetails.buildingName}, ${complaint.locationDetails.roomNumber || ''}`.trim()
          : complaint.locationPath || 'Campus Facility';

        // 1. SMS to Technician
        const smsBody = formatSmartCampusSms('COMPLAINT_ASSIGNED', {
          ticketId: complaint.ticketId,
          category: complaint.categoryName,
          location: loc,
          priority: complaint.priority,
          extra: 'Inspect and perform required maintenance.',
        });

        await dispatchSmsNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: technicianUser.phone,
          recipientName: technicianUser.name,
          recipientRole: 'TECHNICIAN',
          recipientUserId: technicianUser._id,
          messageType: 'COMPLAINT_ASSIGNED',
          messageText: smsBody,
        });

        // 2. WhatsApp to Technician
        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: technicianUser.phone,
          recipientRole: 'STAFF',
          recipientUserId: technicianUser._id,
          recipientName: technicianUser.name,
          notificationType: 'COMPLAINT_ASSIGNED',
          variables: [
            complaint.ticketId,
            complaint.categoryName || 'General Maintenance',
            complaint.priority || 'Medium',
            loc,
            'Inspect site and execute repair.',
          ],
        });

        // Real-time WebSocket emission
        emitComplaintAssigned(complaint);
      } catch (err) {
        console.error('[NotificationCoordinator onComplaintAssigned Error]:', err);
      }
    });
  }

  /**
   * Event C: Complaint Status Changed (In Progress, Resolved, Closed, Reopened)
   */
  public static async onComplaintStatusChanged(
    complaint: IComplaint,
    newStatus: string,
    remarks?: string
  ): Promise<void> {
    setImmediate(async () => {
      try {
        // Emit Socket.IO live update
        emitComplaintStatusChanged(complaint);

        // Fetch reporter details to notify
        const reporterId = complaint.reporterUserId || complaint.reportedBy;
        if (!reporterId) return;

        const reporterUser = await User.findById(reporterId);
        if (!reporterUser || !reporterUser.phone) return;

        // Check user consent & opt-out
        if (reporterUser.whatsappOptOut) {
          console.log(`[NotificationCoordinator] Reporter ${reporterUser._id} opted out of notifications.`);
          return;
        }

        const loc = complaint.locationDetails
          ? `${complaint.locationDetails.buildingName}, ${complaint.locationDetails.roomNumber || ''}`.trim()
          : complaint.locationPath || 'Campus Facility';

        let notifType: UnifiedNotificationType = 'STATUS_IN_PROGRESS';
        let waType: any = 'COMPLAINT_IN_PROGRESS';

        if (newStatus === 'In Progress' || newStatus === 'Accepted') {
          notifType = 'STATUS_IN_PROGRESS';
          waType = 'COMPLAINT_IN_PROGRESS';
        } else if (newStatus === 'Resolved') {
          notifType = 'STATUS_RESOLVED';
          waType = 'COMPLAINT_RESOLVED';
        } else if (newStatus === 'Closed') {
          notifType = 'STATUS_CLOSED';
          waType = 'COMPLAINT_CLOSED';
        } else {
          return; // Ignore other non-essential transitions
        }

        const smsBody = formatSmartCampusSms(notifType, {
          ticketId: complaint.ticketId,
          category: complaint.categoryName,
          location: loc,
          status: newStatus,
        });

        // 1. Dispatch SMS
        await dispatchSmsNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: reporterUser.phone,
          recipientName: complaint.isAnonymous ? 'Anonymous Reporter' : reporterUser.name,
          recipientRole: 'REPORTER',
          recipientUserId: reporterUser._id,
          messageType: notifType,
          messageText: smsBody,
        });

        // 2. Dispatch WhatsApp
        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: reporterUser.phone,
          recipientRole: 'STUDENT',
          recipientUserId: reporterUser._id,
          recipientName: complaint.isAnonymous ? 'Campus Member' : reporterUser.name,
          notificationType: waType,
          variables: [
            complaint.ticketId,
            complaint.categoryName || 'General Maintenance',
            complaint.assignedStaffName || 'Assigned Technician',
          ],
        });
      } catch (err) {
        console.error('[NotificationCoordinator onComplaintStatusChanged Error]:', err);
      }
    });
  }

  /**
   * Event D: Emergency Complaint
   */
  public static async onEmergencyAlert(complaint: IComplaint): Promise<void> {
    setImmediate(async () => {
      try {
        const loc = complaint.locationDetails
          ? `${complaint.locationDetails.buildingName}, ${complaint.locationDetails.roomNumber || ''}`.trim()
          : complaint.locationPath || 'Campus Facility';

        for (const phone of AUTHORIZED_CAMPUS_SECURITY_NUMBERS) {
          const smsBody = formatSmartCampusSms('EMERGENCY_ALERT', {
            ticketId: complaint.ticketId,
            category: complaint.categoryName,
            location: loc,
            priority: 'CRITICAL EMERGENCY',
          });

          await dispatchSmsNotification({
            ticketId: complaint.ticketId,
            complaintId: complaint._id,
            recipientPhone: phone,
            recipientName: phone.endsWith('2177') ? 'Security Officer 1' : 'Security Officer 2',
            recipientRole: 'CAMPUS_SECURITY',
            messageType: 'EMERGENCY_ALERT',
            messageText: smsBody,
          });

          await dispatchWhatsAppNotification({
            ticketId: complaint.ticketId,
            complaintId: complaint._id,
            recipientPhone: phone,
            recipientRole: 'CAMPUS_SECURITY',
            recipientName: 'Campus Security Desk',
            notificationType: 'EMERGENCY_ALERT',
            variables: [
              complaint.ticketId,
              complaint.categoryName || 'Critical Safety Hazard',
              loc,
              new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
            ],
          });
        }
      } catch (err) {
        console.error('[NotificationCoordinator onEmergencyAlert Error]:', err);
      }
    });
  }

  /**
   * Event E: SLA Deadline Exceeded (SLA Breach)
   */
  public static async onSlaBreach(complaint: IComplaint): Promise<void> {
    setImmediate(async () => {
      try {
        const loc = complaint.locationDetails
          ? `${complaint.locationDetails.buildingName}, ${complaint.locationDetails.roomNumber || ''}`.trim()
          : complaint.locationPath || 'Campus Facility';

        const smsBody = formatSmartCampusSms('SLA_BREACH_ALERT', {
          ticketId: complaint.ticketId,
          category: complaint.categoryName,
          location: loc,
        });

        // Notify campus administration and emergency numbers
        for (const phone of AUTHORIZED_CAMPUS_SECURITY_NUMBERS) {
          await dispatchSmsNotification({
            ticketId: complaint.ticketId,
            complaintId: complaint._id,
            recipientPhone: phone,
            recipientName: 'Operations Lead',
            recipientRole: 'ADMIN',
            messageType: 'SLA_BREACH_ALERT',
            messageText: smsBody,
          });

          await dispatchWhatsAppNotification({
            ticketId: complaint.ticketId,
            complaintId: complaint._id,
            recipientPhone: phone,
            recipientRole: 'ADMIN',
            recipientName: 'Operations Lead',
            notificationType: 'SLA_BREACH_ALERT',
            variables: [
              complaint.ticketId,
              complaint.categoryName || 'Maintenance',
              loc,
              new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
            ],
          });
        }
      } catch (err) {
        console.error('[NotificationCoordinator onSlaBreach Error]:', err);
      }
    });
  }
}
