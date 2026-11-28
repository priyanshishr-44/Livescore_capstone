import { Router } from 'express';
import {
  correctLatestScore,
  getLiveScorecard,
  undoLatestScore,
  updateLiveScore,
} from '../controllers/scoringController.ts';
import { authenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.get('/:matchId', asyncHandler(getLiveScorecard));
router.post(
  '/:matchId/action',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(updateLiveScore)
);
router.post(
  '/:matchId/undo',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(undoLatestScore)
);
router.patch(
  '/:matchId/latest',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(correctLatestScore)
);
router.put(
  '/:matchId/events/:eventId',
  authenticate,
  authorizeRoles('scorer', 'organiser', 'admin'),
  asyncHandler(correctLatestScore)
);

export default router;
