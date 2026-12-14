import crypto from 'crypto';
import { User, IUser } from '../models/User';
import { IComplaint } from '../models/Complaint';
import {
  WhatsAppNotification,
  IWhatsAppNotification,
  WhatsAppNotificationType,
  WhatsAppDeliveryStatus,
} from '../models/WhatsAppNotification';

export interface IMetaTemplateDefinition {
  name: string;
  category: 'UTILITY' | 'AUTHENTICATION';
  language: string;
  variableCount: number;
  description: string;
  formatBody: (variables: string[]) => string;
}

export const META_WHATSAPP_TEMPLATES: Record<WhatsAppNotificationType, IMetaTemplateDefinition> = {
  COMPLAINT_SUBMITTED: {
    name: 'smartcampus_complaint_submitted',
    category: 'UTILITY',
    language: 'en',
    variableCount: 5,
    description: 'Alerts administrators upon intake of a newly submitted complaint ticket',
    formatBody: (vars) =>
      `*SmartCampus Notification: New Ticket Submitted*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Priority:* ${vars[2] || 'Medium'}\n` +
      `*Location:* ${vars[3] || 'Campus Area'}\n` +
      `*Submitted At:* ${vars[4] || new Date().toLocaleString()}\n\n` +
      `Please log in to the SmartCampus Command Center to review and assign this issue.`,
  },
  COMPLAINT_ASSIGNED: {
    name: 'smartcampus_technician_assigned',
    category: 'UTILITY',
    language: 'en',
    variableCount: 5,
    description: 'Alerts technician staff when a maintenance work order is assigned to them',
    formatBody: (vars) =>
      `*SmartCampus Task Assignment*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Priority:* ${vars[2] || 'Medium'}\n` +
      `*Location:* ${vars[3] || 'Campus Area'}\n` +
      `*Instructions:* ${vars[4] || 'Inspect and execute repair on site.'}\n\n` +
      `Please check your staff workspace queue in SmartCampus and initiate service.`,
  },
  TECHNICIAN_ASSIGNED: {
    name: 'smartcampus_technician_assigned',
    category: 'UTILITY',
    language: 'en',
    variableCount: 5,
    description: 'Alerts technician staff when a maintenance work order is assigned to them',
    formatBody: (vars) =>
      `*SmartCampus Task Assignment*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Priority:* ${vars[2] || 'Medium'}\n` +
      `*Location:* ${vars[3] || 'Campus Area'}\n` +
      `*Instructions:* ${vars[4] || 'Inspect and execute repair on site.'}\n\n` +
      `Please check your staff workspace queue in SmartCampus and initiate service.`,
  },
  COMPLAINT_IN_PROGRESS: {
    name: 'smartcampus_complaint_in_progress',
    category: 'UTILITY',
    language: 'en',
    variableCount: 3,
    description: 'Alerts complaint reporter when technician begins on-site repair work',
    formatBody: (vars) =>
      `*SmartCampus Status Update*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* In Progress 🔧\n` +
      `*Technician:* ${vars[2] || 'Assigned Staff'}\n\n` +
      `Your complaint has been acknowledged and repair work is currently in progress on site.`,
  },
  STATUS_IN_PROGRESS: {
    name: 'smartcampus_complaint_in_progress',
    category: 'UTILITY',
    language: 'en',
    variableCount: 3,
    description: 'Alerts complaint reporter when technician begins on-site repair work',
    formatBody: (vars) =>
      `*SmartCampus Status Update*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* In Progress 🔧\n` +
      `*Technician:* ${vars[2] || 'Assigned Staff'}\n\n` +
      `Your complaint has been acknowledged and repair work is currently in progress on site.`,
  },
  COMPLAINT_RESOLVED: {
    name: 'smartcampus_complaint_completed',
    category: 'UTILITY',
    language: 'en',
    variableCount: 2,
    description: 'Alerts reporter when technician uploads proof of repair and marks ticket resolved',
    formatBody: (vars) =>
      `*SmartCampus Work Completion Notice*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* Work Completed / Resolved ✅\n\n` +
      `The maintenance technician has submitted proof of repair. Please log in to SmartCampus to inspect the evidence, rate the service, and verify completion.`,
  },
  STATUS_COMPLETED: {
    name: 'smartcampus_complaint_completed',
    category: 'UTILITY',
    language: 'en',
    variableCount: 2,
    description: 'Alerts reporter when technician uploads proof of repair and marks ticket resolved',
    formatBody: (vars) =>
      `*SmartCampus Work Completion Notice*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* Work Completed / Resolved ✅\n\n` +
      `The maintenance technician has submitted proof of repair. Please log in to SmartCampus to inspect the evidence, rate the service, and verify completion.`,
  },
  COMPLAINT_CLOSED: {
    name: 'smartcampus_complaint_closed',
    category: 'UTILITY',
    language: 'en',
    variableCount: 3,
    description: 'Alerts reporter confirming final verification and closing of the ticket',
    formatBody: (vars) =>
      `*SmartCampus Ticket Closed*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* Closed 🌟\n` +
      `*Rating Given:* ${vars[2] || '5'} Stars\n\n` +
      `Thank you! Your complaint has been verified and closed. Your feedback ensures an accountable and efficient campus.`,
  },
  STATUS_CLOSED: {
    name: 'smartcampus_complaint_closed',
    category: 'UTILITY',
    language: 'en',
    variableCount: 3,
    description: 'Alerts reporter confirming final verification and closing of the ticket',
    formatBody: (vars) =>
      `*SmartCampus Ticket Closed*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Status:* Closed 🌟\n` +
      `*Rating Given:* ${vars[2] || '5'} Stars\n\n` +
      `Thank you! Your complaint has been verified and closed. Your feedback ensures an accountable and efficient campus.`,
  },
  COMPLAINT_REOPENED: {
    name: 'smartcampus_complaint_reopened',
    category: 'UTILITY',
    language: 'en',
    variableCount: 3,
    description: 'Alerts technician and administration that a student requested ticket re-inspection',
    formatBody: (vars) =>
      `*SmartCampus Ticket Re-Opened*\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Reason:* ${vars[2] || 'Repair requires additional inspection'}\n\n` +
      `The reporter indicated that the issue is not fully resolved. Please re-inspect and perform necessary maintenance.`,
  },
  EMERGENCY_ALERT: {
    name: 'smartcampus_urgent_alert',
    category: 'UTILITY',
    language: 'en',
    variableCount: 4,
    description: 'Broadcasts immediate priority alert to campus safety officers and directors',
    formatBody: (vars) =>
      `🚨 *SMARTCAMPUS CRITICAL HAZARD ALERT* 🚨\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'Urgent Safety'}\n` +
      `*Priority:* URGENT / HIGH RISK\n` +
      `*Location:* ${vars[2] || 'Campus Area'}\n` +
      `*Timestamp:* ${vars[3] || new Date().toLocaleString()}\n\n` +
      `⚠️ *Action Required:* An urgent campus hazard requires immediate administrative and security intervention.`,
  },
  URGENT_ALERT: {
    name: 'smartcampus_urgent_alert',
    category: 'UTILITY',
    language: 'en',
    variableCount: 4,
    description: 'Broadcasts immediate priority alert to campus safety officers and directors',
    formatBody: (vars) =>
      `🚨 *SMARTCAMPUS CRITICAL HAZARD ALERT* 🚨\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'Urgent Safety'}\n` +
      `*Priority:* URGENT / HIGH RISK\n` +
      `*Location:* ${vars[2] || 'Campus Area'}\n` +
      `*Timestamp:* ${vars[3] || new Date().toLocaleString()}\n\n` +
      `⚠️ *Action Required:* An urgent campus hazard requires immediate administrative and security intervention.`,
  },
  SLA_BREACH_ALERT: {
    name: 'smartcampus_sla_breach_alert',
    category: 'UTILITY',
    language: 'en',
    variableCount: 4,
    description: 'Alerts administrator and maintenance department when SLA resolution deadline has expired',
    formatBody: (vars) =>
      `⚠️ *SMARTCAMPUS SLA BREACH ALERT* ⚠️\n\n` +
      `*Ticket ID:* ${vars[0] || 'N/A'}\n` +
      `*Category:* ${vars[1] || 'General'}\n` +
      `*Priority:* Escalated to URGENT\n` +
      `*Location:* ${vars[2] || 'Campus Area'}\n` +
      `*Breached At:* ${vars[3] || new Date().toLocaleString()}\n\n` +
      `The resolution deadline has expired for this ticket. Immediate management escalation required.`,
  },
};

/**
 * Normalizes phone numbers to standard E.164 and Meta Graph API format.
 * Defaults 10-digit Indian numbers starting with 6-9 to +91.
 */
export const normalizeWhatsAppNumber = (phone?: string): { e164: string; metaRecipient: string } | null => {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return null;

  let e164 = digits;
  if (!e164.startsWith('+')) {
    // 10-digit Indian mobile
    if (e164.length === 10 && /^[6-9]/.test(e164)) {
      e164 = `+91${e164}`;
    } else if (e164.length === 12 && e164.startsWith('91')) {
      e164 = `+${e164}`;
    } else {
      e164 = `+${e164}`;
    }
  }

  // Meta recipient requires digits only without leading '+'
  const metaRecipient = e164.replace(/[^\d]/g, '');
  if (metaRecipient.length < 10) return null;

  return { e164, metaRecipient };
};

/**
 * Masks phone numbers to protect personal identifying information in logs
 */
export const maskPhone = (phone?: string): string => {
  if (!phone) return '****';
  const clean = phone.replace(/[^\d+]/g, '');
  if (clean.length <= 6) return '****';
  const prefix = clean.slice(0, 4);
  const suffix = clean.slice(-3);
  return `${prefix}****${suffix}`;
};

/**
 * Retrieves environment configuration for Meta WhatsApp Business Platform Cloud API
 */
export const getWhatsAppConfig = () => {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || '';
  const appSecret = process.env.WHATSAPP_APP_SECRET || '';
  const apiVersion = process.env.WHATSAPP_API_VERSION || 'v21.0';

  const isConfigured = Boolean(
    accessToken &&
    phoneNumberId &&
    !accessToken.includes('REPLACE_WITH') &&
    !phoneNumberId.includes('REPLACE_WITH')
  );

  return {
    accessToken,
    phoneNumberId,
    businessAccountId,
    verifyToken,
    appSecret,
    apiVersion,
    isConfigured,
  };
};

/**
 * Retrieves configured administrative recipient telephone numbers
 */
export const getAdminWhatsAppRecipients = async (): Promise<string[]> => {
  const envRecipients = (
    process.env.WHATSAPP_ADMIN_RECIPIENTS ||
    process.env.EMERGENCY_SMS_RECIPIENTS ||
    '+919952912177,+916382373918'
  )
    .split(',')
    .map((num) => num.trim())
    .filter(Boolean);

  // In addition, find registered ADMIN users with phone numbers
  try {
    const adminUsers = await User.find({ role: 'ADMIN', isActive: true, phone: { $exists: true, $ne: '' } })
      .select('phone whatsappOptOut whatsappConsent')
      .lean();

    for (const u of adminUsers) {
      if (u.phone && !u.whatsappOptOut && u.whatsappConsent !== false) {
        if (!envRecipients.includes(u.phone)) {
          envRecipients.push(u.phone);
        }
      }
    }
  } catch (err) {
    // Non-critical if user query fails
  }

  return envRecipients;
};

export interface IDispatchWhatsAppOptions {
  ticketId: string;
  complaintId?: any;
  recipientPhone: string;
  recipientRole: string;
  recipientUserId?: any;
  recipientName?: string;
  notificationType: WhatsAppNotificationType;
  variables?: string[];
  metadata?: Record<string, any>;
  bypassDuplicateCheck?: boolean;
}

/**
 * Core dispatch function for official Meta WhatsApp Cloud API.
 * Handles deduplication, consent checks, template formatting, Graph API call,
 * and immutable persistence.
 */
export const dispatchWhatsAppNotification = async (
  options: IDispatchWhatsAppOptions
): Promise<IWhatsAppNotification> => {
  const norm = normalizeWhatsAppNumber(options.recipientPhone);
  const normalizedPhone = norm?.e164 || options.recipientPhone;
  const metaRecipient = norm?.metaRecipient || '';

  const templateDef = META_WHATSAPP_TEMPLATES[options.notificationType];
  const safeVariables = options.variables || [];
  const renderedMessage = templateDef.formatBody(safeVariables);
  const notificationId = `WAN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // 1. Consent & Opt-out Check
  if (options.recipientUserId) {
    try {
      const user = await User.findById(options.recipientUserId).select('whatsappConsent whatsappOptOut').lean();
      if (user && (user.whatsappOptOut === true || user.whatsappConsent === false)) {
        const optedOutLog = await WhatsAppNotification.create({
          notificationId,
          complaintId: options.complaintId,
          ticketId: options.ticketId,
          recipientPhone: normalizedPhone,
          recipientRole: options.recipientRole,
          recipientUserId: options.recipientUserId,
          recipientName: options.recipientName || 'Campus Member',
          notificationType: options.notificationType,
          templateName: templateDef.name,
          templateLanguage: templateDef.language,
          templateVariables: options.variables,
          messageBody: renderedMessage,
          status: 'OPTED_OUT',
          failureReason: 'User has opted out of WhatsApp notifications or withheld consent.',
          sentAt: new Date(),
          metadata: options.metadata,
        });
        return optedOutLog;
      }
    } catch {
      // Continue if lookup fails
    }
  }

  // 2. Duplicate Prevention / Idempotency Check (Within 5-minute rolling window)
  if (!options.bypassDuplicateCheck) {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const existing = await WhatsAppNotification.findOne({
      ticketId: options.ticketId,
      notificationType: options.notificationType,
      recipientPhone: normalizedPhone,
      status: { $in: ['SENT', 'DELIVERED', 'READ', 'QUEUED', 'UNCONFIGURED_CREDENTIALS'] },
      createdAt: { $gte: fiveMinutesAgo },
    });

    if (existing) {
      console.log(
        `[WhatsApp Service] Duplicate notification suppressed for ticket ${options.ticketId} (${options.notificationType} to ${maskPhone(normalizedPhone)})`
      );
      return existing;
    }
  }

  // 3. Check Meta API Configuration
  const config = getWhatsAppConfig();

  if (!config.isConfigured || !metaRecipient) {
    const reason = !metaRecipient
      ? `Invalid recipient phone number format: '${options.recipientPhone}'`
      : 'Meta WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID) are not configured in environment variables.';

    const unconfiguredLog = await WhatsAppNotification.create({
      notificationId,
      complaintId: options.complaintId,
      ticketId: options.ticketId,
      recipientPhone: normalizedPhone,
      recipientRole: options.recipientRole,
      recipientUserId: options.recipientUserId,
      recipientName: options.recipientName || 'Campus Member',
      notificationType: options.notificationType,
      templateName: templateDef.name,
      templateLanguage: templateDef.language,
      templateVariables: options.variables,
      messageBody: renderedMessage,
      status: 'UNCONFIGURED_CREDENTIALS',
      failureReason: reason,
      sentAt: new Date(),
      metadata: options.metadata,
    });

    console.warn(`[WhatsApp Service] ${reason} [Notification ${notificationId} logged with UNCONFIGURED_CREDENTIALS]`);
    return unconfiguredLog;
  }

  // 4. Construct Official Meta Graph API Payload
  // Attempt standard template payload conforming to Meta WhatsApp Business API specification
  const templatePayload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: metaRecipient,
    type: 'template',
    template: {
      name: templateDef.name,
      language: {
        code: templateDef.language,
      },
      components: [
        {
          type: 'body',
          parameters: safeVariables.map((val) => ({
            type: 'text',
            text: String(val || 'N/A').slice(0, 1024),
          })),
        },
      ],
    },
  };

  const graphUrl = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;

  let attemptCount = 0;
  let lastErrorMsg = '';
  let providerMessageId = '';
  let dispatchSuccess = false;

  // 5. Safe API Call with Single Retry for Network Failures
  while (attemptCount < 2 && !dispatchSuccess) {
    attemptCount++;
    try {
      const response = await fetch(graphUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(templatePayload),
      });

      const responseData: any = await response.json();

      if (response.ok && responseData.messages && responseData.messages[0]?.id) {
        providerMessageId = responseData.messages[0].id;
        dispatchSuccess = true;
        console.log(
          `[WhatsApp Service] Meta Cloud API dispatched ${options.notificationType} to ${maskPhone(normalizedPhone)} (wamid: ${providerMessageId})`
        );
      } else {
        const errorDetail = responseData.error?.message || response.statusText || 'Unknown Meta API error';
        lastErrorMsg = `Meta API Error (${response.status}): ${errorDetail}`;
        // If 4xx error (e.g. invalid template, template unapproved, invalid token), do not retry
        if (response.status >= 400 && response.status < 500) {
          break;
        }
      }
    } catch (networkErr: any) {
      lastErrorMsg = `Network transmission failure: ${networkErr.message}`;
    }
  }

  // 6. Record Notification Outcome
  const notificationRecord = await WhatsAppNotification.create({
    notificationId,
    complaintId: options.complaintId,
    ticketId: options.ticketId,
    recipientPhone: normalizedPhone,
    recipientRole: options.recipientRole,
    recipientUserId: options.recipientUserId,
    recipientName: options.recipientName || 'Campus Member',
    notificationType: options.notificationType,
    templateName: templateDef.name,
    templateLanguage: templateDef.language,
    templateVariables: options.variables,
    messageBody: renderedMessage,
    providerMessageId: providerMessageId || undefined,
    status: dispatchSuccess ? 'SENT' : 'FAILED',
    failureReason: dispatchSuccess ? undefined : lastErrorMsg,
    attempts: attemptCount,
    lastAttemptAt: new Date(),
    sentAt: dispatchSuccess ? new Date() : undefined,
    metadata: options.metadata,
  });

  return notificationRecord;
};

// ==============================================================================
// COMPLAINT WORKFLOW HOOKS (Async & Non-blocking)
// ==============================================================================

/**
 * Triggers WhatsApp notification when a new complaint is filed.
 * Notifies designated administrators.
 */
export const notifyComplaintSubmittedAsync = (complaint: IComplaint): void => {
  setImmediate(async () => {
    try {
      const adminRecipients = await getAdminWhatsAppRecipients();
      const locText = complaint.locationDetails?.buildingName
        ? `${complaint.locationDetails.buildingName} - ${complaint.locationDetails.roomNumber || 'General'}`
        : complaint.locationPath || 'Campus Facility';

      const vars = [
        complaint.ticketId,
        complaint.categoryName || 'General Maintenance',
        complaint.priority || 'Medium',
        locText,
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      ];

      for (const phone of adminRecipients) {
        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: phone,
          recipientRole: 'ADMIN',
          recipientName: 'Campus Administrator',
          notificationType: 'COMPLAINT_SUBMITTED',
          variables: vars,
          metadata: { isAnonymous: complaint.isAnonymous },
        });
      }

      // If urgent priority, also dispatch urgent alert
      if (complaint.priority === 'Urgent' || complaint.priority === 'High') {
        notifyUrgentComplaintAlertAsync(complaint);
      }
    } catch (err) {
      console.error('[WhatsApp Service] Async submission alert error:', err);
    }
  });
};

/**
 * Triggers WhatsApp notification when an administrator assigns a technician.
 * Notifies the assigned technician without leaking anonymous reporter PII.
 */
export const notifyTechnicianAssignedAsync = (complaint: IComplaint, technicianUser: IUser): void => {
  setImmediate(async () => {
    try {
      if (!technicianUser.phone) {
        console.log(`[WhatsApp Service] Assigned technician ${technicianUser.name} has no phone on record.`);
        return;
      }

      const locText = complaint.locationDetails?.buildingName
        ? `${complaint.locationDetails.buildingName} - ${complaint.locationDetails.roomNumber || 'General'}`
        : complaint.locationPath || 'Campus Facility';

      const vars = [
        complaint.ticketId,
        complaint.categoryName || 'General Maintenance',
        complaint.priority || 'Medium',
        locText,
        'Assigned via SmartCampus Admin Portal. Please inspect on site.',
      ];

      await dispatchWhatsAppNotification({
        ticketId: complaint.ticketId,
        complaintId: complaint._id,
        recipientPhone: technicianUser.phone,
        recipientRole: 'STAFF',
        recipientUserId: technicianUser._id,
        recipientName: technicianUser.name,
        notificationType: 'TECHNICIAN_ASSIGNED',
        variables: vars,
        metadata: {
          assignedDepartment: complaint.assignedDepartment,
          isAnonymous: complaint.isAnonymous,
        },
      });
    } catch (err) {
      console.error('[WhatsApp Service] Async technician assignment alert error:', err);
    }
  });
};

/**
 * Triggers WhatsApp notification when complaint status transitions (In Progress, Resolved, Closed).
 * Notifies the original reporter. Respects anonymous reporting.
 */
export const notifyComplaintStatusUpdatedAsync = (
  complaint: IComplaint,
  newStatus: string,
  extraRemarks?: string
): void => {
  setImmediate(async () => {
    try {
      // Find reporter user record
      const reporterId = complaint.reporterUserId || complaint.reportedBy;
      if (!reporterId) return;

      const reporterUser = await User.findById(reporterId).select('name phone whatsappConsent whatsappOptOut').lean();
      if (!reporterUser || !reporterUser.phone) return;

      if (newStatus === 'In Progress') {
        const vars = [
          complaint.ticketId,
          complaint.categoryName || 'General',
          complaint.assignedStaffName || 'Campus Maintenance Team',
        ];

        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: reporterUser.phone,
          recipientRole: 'STUDENT',
          recipientUserId: reporterUser._id,
          recipientName: complaint.isAnonymous ? 'Campus Member' : reporterUser.name,
          notificationType: 'STATUS_IN_PROGRESS',
          variables: vars,
        });
      } else if (newStatus === 'Resolved') {
        const vars = [
          complaint.ticketId,
          complaint.categoryName || 'General',
        ];

        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: reporterUser.phone,
          recipientRole: 'STUDENT',
          recipientUserId: reporterUser._id,
          recipientName: complaint.isAnonymous ? 'Campus Member' : reporterUser.name,
          notificationType: 'STATUS_COMPLETED',
          variables: vars,
        });
      } else if (newStatus === 'Closed') {
        const ratingStr = complaint.feedback?.rating ? String(complaint.feedback.rating) : '5';
        const vars = [
          complaint.ticketId,
          complaint.categoryName || 'General',
          ratingStr,
        ];

        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: reporterUser.phone,
          recipientRole: 'STUDENT',
          recipientUserId: reporterUser._id,
          recipientName: complaint.isAnonymous ? 'Campus Member' : reporterUser.name,
          notificationType: 'STATUS_CLOSED',
          variables: vars,
        });
      }
    } catch (err) {
      console.error('[WhatsApp Service] Async status alert error:', err);
    }
  });
};

/**
 * Triggers WhatsApp alert for urgent safety or emergency issues.
 */
export const notifyUrgentComplaintAlertAsync = (complaint: IComplaint): void => {
  setImmediate(async () => {
    try {
      const adminRecipients = await getAdminWhatsAppRecipients();
      const locText = complaint.locationDetails?.buildingName
        ? `${complaint.locationDetails.buildingName} - ${complaint.locationDetails.roomNumber || 'General'}`
        : complaint.locationPath || 'Campus Facility';

      const vars = [
        complaint.ticketId,
        complaint.categoryName || 'Urgent Safety',
        locText,
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      ];

      for (const phone of adminRecipients) {
        await dispatchWhatsAppNotification({
          ticketId: complaint.ticketId,
          complaintId: complaint._id,
          recipientPhone: phone,
          recipientRole: 'ADMIN',
          recipientName: 'Campus Safety Coordinator',
          notificationType: 'URGENT_ALERT',
          variables: vars,
          metadata: { isEmergency: true },
        });
      }
    } catch (err) {
      console.error('[WhatsApp Service] Async urgent alert error:', err);
    }
  });
};

// ==============================================================================
// WEBHOOK HANDLING & VERIFICATION (Phase 6)
// ==============================================================================

/**
 * Verifies HMAC-SHA256 signature sent by Meta in 'x-hub-signature-256'
 */
export const verifyMetaWebhookSignature = (rawBody: Buffer | string, signatureHeader?: string): boolean => {
  const { appSecret } = getWhatsAppConfig();
  if (!appSecret || !signatureHeader) return true; // If app secret unconfigured in dev, allow passage

  try {
    const signature = signatureHeader.startsWith('sha256=') ? signatureHeader.slice(7) : signatureHeader;
    const hmac = crypto.createHmac('sha256', appSecret);
    const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    hmac.update(bodyStr);
    const expectedSignature = hmac.digest('hex');

    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expectedSignature, 'hex');
    if (sigBuf.length !== expBuf.length) return false;

    return crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
};

/**
 * Processes incoming WhatsApp webhook events from Meta Cloud API
 */
export const processWhatsAppWebhookEvent = async (payload: any): Promise<{ processed: number; matched: number }> => {
  let processed = 0;
  let matched = 0;

  if (!payload || !Array.isArray(payload.entry)) {
    return { processed, matched };
  }

  for (const entry of payload.entry) {
    if (!Array.isArray(entry.changes)) continue;

    for (const change of entry.changes) {
      const val = change.value;
      if (!val) continue;

      // Handle delivery status updates (sent, delivered, read, failed)
      if (Array.isArray(val.statuses)) {
        for (const statusObj of val.statuses) {
          processed++;
          const messageId = statusObj.id; // e.g. wamid.HBg...
          const rawStatus = (statusObj.status || '').toLowerCase();
          const timestamp = statusObj.timestamp ? new Date(Number(statusObj.timestamp) * 1000) : new Date();

          let mappedStatus: WhatsAppDeliveryStatus | null = null;
          if (rawStatus === 'sent') mappedStatus = 'SENT';
          else if (rawStatus === 'delivered') mappedStatus = 'DELIVERED';
          else if (rawStatus === 'read') mappedStatus = 'READ';
          else if (rawStatus === 'failed') mappedStatus = 'FAILED';

          if (!mappedStatus) continue;

          const updateFields: any = { status: mappedStatus };
          if (mappedStatus === 'DELIVERED') updateFields.deliveredAt = timestamp;
          if (mappedStatus === 'READ') updateFields.readAt = timestamp;
          if (mappedStatus === 'SENT' && !updateFields.sentAt) updateFields.sentAt = timestamp;

          if (rawStatus === 'failed' && Array.isArray(statusObj.errors) && statusObj.errors[0]) {
            updateFields.failureReason = `Meta Webhook Error ${statusObj.errors[0].code}: ${statusObj.errors[0].message || statusObj.errors[0].title}`;
          }

          const updated = await WhatsAppNotification.findOneAndUpdate(
            { providerMessageId: messageId },
            { $set: updateFields },
            { new: true }
          );

          if (updated) {
            matched++;
            console.log(`[WhatsApp Webhook] Status for wamid ${messageId} updated to ${mappedStatus}`);
          }
        }
      }
    }
  }

  return { processed, matched };
};

// ==============================================================================
// ADMINISTRATIVE MONITORING & ANALYTICS (Phase 7)
// ==============================================================================

export const getWhatsAppMonitoringAnalytics = async () => {
  const [counts, byType, recentLogs] = await Promise.all([
    WhatsAppNotification.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
    WhatsAppNotification.aggregate([
      {
        $group: {
          _id: '$notificationType',
          count: { $sum: 1 },
        },
      },
    ]),
    WhatsAppNotification.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .select('-metadata')
      .lean(),
  ]);

  const stats: Record<string, number> = {
    TOTAL: 0,
    SENT: 0,
    DELIVERED: 0,
    READ: 0,
    FAILED: 0,
    UNCONFIGURED_CREDENTIALS: 0,
    OPTED_OUT: 0,
  };

  for (const c of counts) {
    if (c._id && stats[c._id] !== undefined) {
      stats[c._id] = c.count;
    }
    stats.TOTAL += c.count;
  }

  const deliveryRate = stats.TOTAL > 0 ? Math.round(((stats.DELIVERED + stats.READ) / stats.TOTAL) * 100) : 0;

  return {
    stats,
    deliveryRate,
    byType,
    recentLogs,
    config: {
      isConfigured: getWhatsAppConfig().isConfigured,
      phoneNumberId: getWhatsAppConfig().phoneNumberId ? '***Configured***' : 'Unset',
      apiVersion: getWhatsAppConfig().apiVersion,
    },
  };
};

export const getWhatsAppMonitoringLogs = async (filters: {
  status?: string;
  type?: string;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const query: any = {};
  if (filters.status) query.status = filters.status;
  if (filters.type) query.notificationType = filters.type;
  if (filters.search) {
    const s = filters.search.trim();
    query.$or = [
      { ticketId: { $regex: s, $options: 'i' } },
      { recipientName: { $regex: s, $options: 'i' } },
      { recipientPhone: { $regex: s, $options: 'i' } },
      { providerMessageId: { $regex: s, $options: 'i' } },
    ];
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    WhatsAppNotification.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    WhatsAppNotification.countDocuments(query),
  ]);

  // Mask recipient phone in list for safety unless specifically required
  const maskedLogs = logs.map((l) => ({
    ...l,
    recipientPhoneMasked: maskPhone(l.recipientPhone),
  }));

  return {
    logs: maskedLogs,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};
