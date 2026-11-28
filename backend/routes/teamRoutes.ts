import { Router } from 'express';
import {
  createTeam,
  deleteTeam,
  getTeamById,
  listTeams,
  updateTeam,
} from '../controllers/teamController.ts';
import { authenticate, optionalAuthenticate } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { authorizeRoles } from '../middleware/rbac.ts';

const router = Router();

router.get('/', optionalAuthenticate, asyncHandler(listTeams));
router.get('/:id', asyncHandler(getTeamById));
router.post('/', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(createTeam));
router.put('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(updateTeam));
router.delete('/:id', authenticate, authorizeRoles('organiser', 'admin'), asyncHandler(deleteTeam));

export default router;
