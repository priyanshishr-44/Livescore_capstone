import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import { Notification } from '../models/Notification.ts';
import { Tournament } from '../models/Tournament.ts';
import { User } from '../models/User.ts';
import { getTopTeamsLeaderboard, getTournamentStandings } from '../services/standingsService.ts';
import { isValidObjectId, sanitizeString } from '../utils/validation.ts';

export async function getStandings(req: Request, res: Response): Promise<void> {
  const { tournamentId } = req.params;
  if (!isValidObjectId(tournamentId)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const standings = await getTournamentStandings(tournamentId);
  res.json({ success: true, data: standings });
}

export async function getTopTeams(req: Request, res: Response): Promise<void> {
  const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 6));
  const teams = await getTopTeamsLeaderboard(limit);
  res.json({ success: true, data: teams });
}

export async function getMatchHighlights(req: Request, res: Response): Promise<void> {
  const sport = sanitizeString(req.query.sport, 20);
  const tournamentFilter: Record<string, unknown> = {
    status: { $in: ['Approved', 'Ongoing', 'Completed'] },
  };
  if (sport && ['Cricket', 'Football', 'Kabaddi'].includes(sport)) {
    tournamentFilter.sport = sport;
  }

  const publicTournaments = await Tournament.find(tournamentFilter)
    .select('_id')
    .lean();

  const matches = await Match.find({
    tournament: { $in: publicTournaments.map((t) => t._id) },
    status: { $in: ['Live', 'Completed'] },
  })
    .populate('tournament', 'name sport location')
    .populate('teamA', 'name shortName primaryColor')
    .populate('teamB', 'name shortName primaryColor')
    .sort({ updatedAt: -1 })
    .limit(20)
    .lean();

  const highlightTypes = new Set([
    'boundary_4',
    'boundary_6',
    'wicket',
    'goal',
    'red_card',
    'all_out',
    'raid_point',
    'tackle_point',
    'match_completed',
  ]);

  const highlights = matches.map((m) => {
    const keyMoments = (m.events || [])
      .filter((e) => !e.isUndone && highlightTypes.has(e.eventType))
      .slice(-5)
      .reverse();
    return {
      matchId: m._id,
      sport: m.sport,
      status: m.status,
      tournament: m.tournament,
      teamA: m.teamA,
      teamB: m.teamB,
      venue: m.venue,
      resultSummary: m.resultSummary,
      updatedAt: m.updatedAt,
      keyMoments,
      totalEvents: (m.events || []).length,
    };
  });

  res.json({ success: true, data: highlights });
}

export async function getNotifications(req: Request, res: Response): Promise<void> {
  const filter: Record<string, unknown> = { recipientRole: 'all' };

  if (req.user) {
    filter.$or = [
      { recipientRole: 'all' },
      { recipientRole: req.user.role, recipientUser: null },
      { recipientUser: req.user.id },
    ];
    delete filter.recipientRole;
  }

  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  const userId = req.user?.id;
  const formatted = notifications.map((n) => ({
    ...n,
    isRead: userId ? (n.readBy || []).some((id) => id.toString() === userId) : false,
  }));

  res.json({ success: true, data: formatted });
}

export async function markNotificationsRead(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  await Notification.updateMany(
    { readBy: { $ne: req.user.id } },
    { $addToSet: { readBy: req.user.id } }
  );

  res.json({ success: true, message: 'Notifications marked as read' });
}

export async function listScorers(_req: Request, res: Response): Promise<void> {
  const scorers = await User.find({
    role: { $in: ['scorer', 'organiser', 'admin'] },
    isActive: true,
  })
    .select('name email role')
    .sort({ role: -1, name: 1 })
    .lean();

  res.json({ success: true, data: scorers });
}
