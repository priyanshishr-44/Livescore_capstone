import { Router } from 'express';
import {
  getPlatformStats,
  listUsers,
  updateUserAccount,
} from '../controllers/adminController.ts';
import { authenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/stats', asyncHandler(getPlatformStats));
router.get('/users', asyncHandler(listUsers));
router.patch('/users/:id', asyncHandler(updateUserAccount));

export default router;
