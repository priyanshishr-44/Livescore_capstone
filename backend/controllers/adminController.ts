import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import { Team } from '../models/Team.ts';
import { Tournament } from '../models/Tournament.ts';
import { User, UserRole } from '../models/User.ts';
import { isValidObjectId, sanitizeString } from '../utils/validation.ts';

export async function getPlatformStats(_req: Request, res: Response): Promise<void> {
  const [
    totalUsers,
    usersByRole,
    totalTournaments,
    tournamentsByStatus,
    totalTeams,
    totalMatches,
    matchesByStatus,
  ] = await Promise.all([
    User.countDocuments(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Tournament.countDocuments(),
    Tournament.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Team.countDocuments(),
    Match.countDocuments(),
    Match.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  res.json({
    success: true,
    data: {
      totalUsers,
      usersByRole: Object.fromEntries(usersByRole.map((r) => [r._id, r.count])),
      totalTournaments,
      tournamentsByStatus: Object.fromEntries(tournamentsByStatus.map((r) => [r._id, r.count])),
      totalTeams,
      totalMatches,
      matchesByStatus: Object.fromEntries(matchesByStatus.map((r) => [r._id, r.count])),
    },
  });
}

export async function listUsers(_req: Request, res: Response): Promise<void> {
  const users = await User.find()
    .select('name email role isActive createdAt')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: users });
}

export async function updateUserAccount(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid user ID'), { statusCode: 400 });
  }

  if (id === req.user.id && req.body?.isActive === false) {
    throw Object.assign(new Error('You cannot suspend your own active admin account'), {
      statusCode: 400,
    });
  }

  const updates: { role?: UserRole; isActive?: boolean } = {};
  if (req.body?.role) {
    const role = sanitizeString(req.body.role, 20) as UserRole;
    if (!['organiser', 'scorer', 'viewer', 'admin'].includes(role)) {
      throw Object.assign(new Error('Invalid role'), { statusCode: 400 });
    }
    if (id === req.user.id && role !== 'admin') {
      throw Object.assign(new Error('You cannot downgrade your own admin role'), {
        statusCode: 400,
      });
    }
    updates.role = role;
  }

  if (typeof req.body?.isActive === 'boolean') {
    updates.isActive = req.body.isActive;
  }

  const updated = await User.findByIdAndUpdate(id, updates, { new: true }).select(
    'name email role isActive createdAt'
  );
  if (!updated) {
    throw Object.assign(new Error('User not found'), { statusCode: 404 });
  }

  res.json({ success: true, data: updated });
}
