import { Router } from 'express';
import {
  register,
  login,
  getMe,
  verifyIdentity,
  getAuthConfig,
  requestOtp,
  verifyOtp,
  exportUsersExcel,
} from '../controllers/authController';
import { authenticateToken } from '../middlewares/authMiddleware';

const router = Router();

router.post('/request-otp', requestOtp);
router.post('/verify-otp', verifyOtp);
router.post('/verify-identity', verifyIdentity);
router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticateToken, getMe);
router.get('/config', getAuthConfig);
router.get('/export-users-excel', exportUsersExcel);

export default router;

