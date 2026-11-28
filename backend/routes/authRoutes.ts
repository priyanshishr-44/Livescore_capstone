import { Router } from 'express';
import {
  getAdminBootstrapStatus,
  getMe,
  login,
  logout,
  refreshToken,
  register,
} from '../controllers/authController.ts';
import { authenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/bootstrap-status', asyncHandler(getAdminBootstrapStatus));
router.post('/register', asyncHandler(register));
router.post('/login', asyncHandler(login));
router.post('/refresh', asyncHandler(refreshToken));
router.post('/logout', asyncHandler(logout));
router.get('/me', authenticate, asyncHandler(getMe));

export default router;
