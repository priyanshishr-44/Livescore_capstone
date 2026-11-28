import { Router } from 'express';
import {
  getMatchHighlights,
  getNotifications,
  getStandings,
  getTopTeams,
  listScorers,
  markNotificationsRead,
} from '../controllers/statsController.ts';
import { authenticate, optionalAuthenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.get('/standings/:tournamentId', asyncHandler(getStandings));
router.get('/top-teams', asyncHandler(getTopTeams));
router.get('/highlights', asyncHandler(getMatchHighlights));
router.get('/notifications', optionalAuthenticate, asyncHandler(getNotifications));
router.post('/notifications/read', authenticate, asyncHandler(markNotificationsRead));
router.get(
  '/scorers',
  authenticate,
  authorizeRoles('organiser', 'admin'),
  asyncHandler(listScorers)
);

export default router;
