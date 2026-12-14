import { Router } from 'express';
import {
  verifyWebhookChallenge,
  handleWebhookEvent,
  getTemplateCatalog,
  getAdminOverview,
  getAdminLogs,
  dispatchTestNotification,
  updateWhatsAppConsent,
} from '../controllers/whatsAppController';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware';

const router = Router();

// Public Webhook Endpoints (Required by Meta WhatsApp Cloud API verification & callback)
router.get('/webhook', verifyWebhookChallenge);
router.post('/webhook', handleWebhookEvent);

// Public Template Catalog (for documentation and verification)
router.get('/templates', getTemplateCatalog);

// Authenticated User Consent & Preferences Endpoint
router.patch('/consent', authenticateToken, updateWhatsAppConsent);

// Administrative Notification Monitoring Endpoints (RBAC protected: ADMIN only)
router.get('/admin/overview', authenticateToken, authorizeRoles('ADMIN'), getAdminOverview);
router.get('/admin/logs', authenticateToken, authorizeRoles('ADMIN'), getAdminLogs);
router.post('/admin/test-dispatch', authenticateToken, authorizeRoles('ADMIN'), dispatchTestNotification);

export default router;
