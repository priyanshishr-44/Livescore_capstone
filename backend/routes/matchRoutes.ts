import { Router } from 'express';
import {
  completeMatch,
  createMatch,
  deleteMatch,
  getMatchById,
  listMatches,
  startMatch,
  updateMatch,
} from '../controllers/matchController.ts';
import { authenticate, optionalAuthenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.get('/', optionalAuthenticate, asyncHandler(listMatches));
router.get('/:id', asyncHandler(getMatchById));
router.post('/', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(createMatch));
router.put('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(updateMatch));
router.delete('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(deleteMatch));
router.patch(
  '/:id/start',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(startMatch)
);
router.patch(
  '/:id/complete',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(completeMatch)
);

export default router;
