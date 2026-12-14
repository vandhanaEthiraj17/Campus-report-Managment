import { Router } from 'express';
import {
  getAnalyticsOverview,
  getLiveComplaintAnalytics,
  getNotificationHistory,
  retryFailedNotification,
  getUsers,
  updateUserRole,
  createUser,
  getAuditLogs,
} from '../controllers/adminController';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticateToken);
router.use(authorizeRoles('ADMIN'));

router.get('/analytics/overview', getAnalyticsOverview);
router.get('/analytics/live', getLiveComplaintAnalytics);
router.get('/analytics', getAnalyticsOverview);
router.get('/notifications/history', getNotificationHistory);
router.post('/notifications/retry/:id', retryFailedNotification);
router.get('/users', getUsers);
router.post('/users', createUser);
router.patch('/users/:userId', updateUserRole);
router.get('/audit-logs', getAuditLogs);

export default router;
