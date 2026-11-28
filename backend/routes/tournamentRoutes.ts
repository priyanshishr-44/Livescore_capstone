import { Router } from 'express';
import {
  approveTournament,
  completeTournament,
  createTournament,
  deleteTournament,
  getTournamentById,
  listTournaments,
  rejectTournament,
  updateTournament,
} from '../controllers/tournamentController.ts';
import { authenticate, optionalAuthenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.get('/', optionalAuthenticate, asyncHandler(listTournaments));
router.get('/:id', optionalAuthenticate, asyncHandler(getTournamentById));
router.post('/', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(createTournament));
router.put('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(updateTournament));
router.delete('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(deleteTournament));
router.patch('/:id/complete', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(completeTournament));
router.patch('/:id/approve', authenticate, authorizeRoles('admin'), asyncHandler(approveTournament));
router.patch('/:id/reject', authenticate, authorizeRoles('admin'), asyncHandler(rejectTournament));

export default router;
