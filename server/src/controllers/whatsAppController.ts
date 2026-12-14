import { Request, Response } from 'express';
import { AuthRequest } from '../middlewares/authMiddleware';
import { User } from '../models/User';
import {
  getWhatsAppConfig,
  verifyMetaWebhookSignature,
  processWhatsAppWebhookEvent,
  getWhatsAppMonitoringAnalytics,
  getWhatsAppMonitoringLogs,
  dispatchWhatsAppNotification,
  META_WHATSAPP_TEMPLATES,
} from '../services/metaWhatsAppService';

/**
 * GET /api/v1/whatsapp/webhook
 * Meta Webhook subscription challenge verification
 */
export const verifyWebhookChallenge = (req: Request, res: Response): void => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const config = getWhatsAppConfig();
  const expectedToken = config.verifyToken || 'smartcampus_whatsapp_verify_token_2026';

  if (mode && token) {
    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[WhatsApp Webhook] Meta webhook subscription verified successfully.');
      res.status(200).send(challenge);
      return;
    } else {
      console.warn(`[WhatsApp Webhook] Verification token mismatch. Received: ${token}, Expected: ${expectedToken}`);
      res.status(403).json({ message: 'Webhook verification token mismatch.' });
      return;
    }
  }

  res.status(400).json({ message: 'Missing hub.mode or hub.verify_token parameters.' });
};

/**
 * POST /api/v1/whatsapp/webhook
 * Meta Webhook incoming event intake (delivery receipts, read receipts, errors)
 */
export const handleWebhookEvent = async (req: Request, res: Response): Promise<void> => {
  try {
    const signature = req.headers['x-hub-signature-256'] as string;
    const isValid = verifyMetaWebhookSignature(req.body, signature);

    if (!isValid) {
      console.warn('[WhatsApp Webhook] Invalid HMAC signature detected.');
      res.status(401).json({ message: 'Invalid webhook signature.' });
      return;
    }

    // Acknowledge Meta immediately with 200 OK to prevent webhook timeouts
    res.status(200).send('EVENT_RECEIVED');

    // Process delivery status updates asynchronously
    await processWhatsAppWebhookEvent(req.body);
  } catch (error: any) {
    console.error('[WhatsApp Webhook] Event processing error:', error);
    // Still return 200 to prevent Meta from disabling the webhook
    if (!res.headersSent) {
      res.status(200).send('EVENT_RECEIVED');
    }
  }
};

/**
 * GET /api/v1/whatsapp/templates
 * Returns the catalog of approved / submitted WhatsApp message templates
 */
export const getTemplateCatalog = (_req: Request, res: Response): void => {
  res.status(200).json({
    templates: META_WHATSAPP_TEMPLATES,
    submissionGuidelines: {
      category: 'UTILITY',
      header: 'None (Plain text) or Text Header',
      languagesSupported: ['en', 'en_US', 'ta'],
      submissionPortal: 'Meta Business Suite -> WhatsApp Manager -> Message Templates',
    },
  });
};

/**
 * GET /api/v1/whatsapp/admin/overview
 * Returns KPI analytics and configuration health for Admin Dashboard
 */
export const getAdminOverview = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await getWhatsAppMonitoringAnalytics();
    res.status(200).json(data);
  } catch (error: any) {
    console.error('Failed to get WhatsApp analytics:', error);
    res.status(500).json({ message: error.message || 'Error fetching WhatsApp monitoring analytics.' });
  }
};

/**
 * GET /api/v1/whatsapp/admin/logs
 * Returns filtered, paginated notification logs
 */
export const getAdminLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status, type, search, page, limit } = req.query;
    const result = await getWhatsAppMonitoringLogs({
      status: status ? String(status) : undefined,
      type: type ? String(type) : undefined,
      search: search ? String(search) : undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });

    res.status(200).json(result);
  } catch (error: any) {
    console.error('Failed to get WhatsApp logs:', error);
    res.status(500).json({ message: error.message || 'Error fetching WhatsApp notification logs.' });
  }
};

/**
 * POST /api/v1/whatsapp/admin/test-dispatch
 * Dispatches a test WhatsApp template or message to verify integration
 */
export const dispatchTestNotification = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { phone, templateType } = req.body;
    if (!phone) {
      res.status(400).json({ message: 'Target recipient phone number is required.' });
      return;
    }

    const type = templateType || 'COMPLAINT_SUBMITTED';
    const testTicket = `TEST-CMP-${Math.floor(1000 + Math.random() * 9000)}`;

    const result = await dispatchWhatsAppNotification({
      ticketId: testTicket,
      recipientPhone: phone,
      recipientRole: 'ADMIN',
      recipientName: req.user?.name || 'Administrator',
      notificationType: type,
      variables: [
        testTicket,
        'Electrical Infrastructure',
        'High',
        'Main Block - Room 101',
        new Date().toLocaleTimeString(),
      ],
      bypassDuplicateCheck: true,
      metadata: { isManualTest: true, initiatedBy: req.user?.userId },
    });

    res.status(200).json({
      message:
        result.status === 'SENT'
          ? 'WhatsApp test message dispatched successfully via Meta Cloud API.'
          : result.status === 'UNCONFIGURED_CREDENTIALS'
          ? 'Test notification recorded with UNCONFIGURED_CREDENTIALS. Configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env for live transmission.'
          : `Test notification completed with status: ${result.status}`,
      notification: result,
    });
  } catch (error: any) {
    console.error('Test dispatch error:', error);
    res.status(500).json({ message: error.message || 'Error dispatching test WhatsApp notification.' });
  }
};

/**
 * PATCH /api/v1/whatsapp/consent
 * Allows authenticated user to update their WhatsApp notification consent and opt-out preferences
 */
export const updateWhatsAppConsent = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized.' });
      return;
    }

    const { whatsappConsent, whatsappOptOut, phone } = req.body;
    const updateData: any = {};

    if (typeof whatsappConsent === 'boolean') updateData.whatsappConsent = whatsappConsent;
    if (typeof whatsappOptOut === 'boolean') updateData.whatsappOptOut = whatsappOptOut;
    if (phone && typeof phone === 'string') updateData.phone = phone.trim();

    const user = await User.findByIdAndUpdate(req.user.userId, { $set: updateData }, { new: true }).select(
      'name email phone whatsappConsent whatsappOptOut role'
    );

    res.status(200).json({
      message: 'WhatsApp notification preferences updated successfully.',
      preferences: {
        phone: user?.phone,
        whatsappConsent: user?.whatsappConsent,
        whatsappOptOut: user?.whatsappOptOut,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error updating WhatsApp preferences.' });
  }
};
