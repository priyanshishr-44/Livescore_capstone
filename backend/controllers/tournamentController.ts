import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import { Notification } from '../models/Notification.ts';
import { Team } from '../models/Team.ts';
import { SportType, Tournament, TournamentFormat } from '../models/Tournament.ts';
import { emitNotificationEvent, emitTournamentUpdated } from '../sockets/matchSocket.ts';
import {
  assertSafeString,
  escapeRegex,
  isValidObjectId,
  sanitizeString,
} from '../utils/validation.ts';

export async function listTournaments(req: Request, res: Response): Promise<void> {
  const scope = sanitizeString(req.query.scope, 20);
  const sport = sanitizeString(req.query.sport, 20);
  const search = sanitizeString(req.query.search, 100);
  const status = sanitizeString(req.query.status, 30);

  const filter: Record<string, unknown> = {};

  if (scope === 'mine') {
    if (!req.user) {
      throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
    }
    if (req.user.role !== 'admin') {
      filter.organiser = req.user.id;
    }
  } else if (scope === 'all') {
    if (!req.user || req.user.role !== 'admin') {
      throw Object.assign(new Error('Admin access required'), { statusCode: 403 });
    }
  } else {
    // Public view: only approved/active/completed tournaments
    filter.status = { $in: ['Approved', 'Ongoing', 'Completed'] };
  }

  if (sport && ['Cricket', 'Football', 'Kabaddi'].includes(sport)) {
    filter.sport = sport;
  }

  if (status && scope && (scope === 'mine' || scope === 'all')) {
    filter.status = status;
  } else if (status && ['Approved', 'Ongoing', 'Completed'].includes(status)) {
    filter.status = status;
  }

  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: safeRegex }, { location: safeRegex }];
  }

  const tournaments = await Tournament.find(filter)
    .populate('organiser', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  // Attach team and match counts in parallel
  const tournamentIds = tournaments.map((t) => t._id);
  const [teamCounts, matchCounts] = await Promise.all([
    Team.aggregate([
      { $match: { tournament: { $in: tournamentIds } } },
      { $group: { _id: '$tournament', count: { $sum: 1 } } },
    ]),
    Match.aggregate([
      { $match: { tournament: { $in: tournamentIds } } },
      { $group: { _id: '$tournament', count: { $sum: 1 } } },
    ]),
  ]);

  const teamMap = new Map(teamCounts.map((c) => [c._id.toString(), c.count]));
  const matchMap = new Map(matchCounts.map((c) => [c._id.toString(), c.count]));

  const enriched = tournaments.map((t) => ({
    ...t,
    teamCount: teamMap.get(t._id.toString()) || 0,
    matchCount: matchMap.get(t._id.toString()) || 0,
  }));

  res.json({ success: true, data: enriched });
}

export async function getTournamentById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const tournament = await Tournament.findById(id).populate('organiser', 'name email').lean();
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const isPublic = ['Approved', 'Ongoing', 'Completed'].includes(tournament.status);
  const isOwner = req.user && tournament.organiser && tournament.organiser._id.toString() === req.user.id;
  const isAdmin = req.user?.role === 'admin';

  if (!isPublic && !isOwner && !isAdmin) {
    throw Object.assign(new Error('This tournament is pending approval'), { statusCode: 403 });
  }

  res.json({ success: true, data: tournament });
}

export async function createTournament(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const name = assertSafeString(req.body?.name, 'Tournament name', 3, 120);
  const sport = sanitizeString(req.body?.sport, 20) as SportType;
  if (!['Cricket', 'Football', 'Kabaddi'].includes(sport)) {
    throw Object.assign(new Error('Sport must be Cricket, Football, or Kabaddi'), {
      statusCode: 400,
    });
  }

  const location = assertSafeString(req.body?.location, 'Location', 2, 160);
  const description = sanitizeString(req.body?.description || '', 1000);
  const format = (sanitizeString(req.body?.format || 'League + Playoffs', 30) ||
    'League + Playoffs') as TournamentFormat;

  const startDate = new Date(req.body?.startDate);
  const endDate = new Date(req.body?.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw Object.assign(new Error('Valid start and end dates are required'), { statusCode: 400 });
  }
  if (endDate < startDate) {
    throw Object.assign(new Error('End date must be on or after start date'), { statusCode: 400 });
  }

  const maxOvers = Math.max(1, Math.min(50, Number(req.body?.maxOvers) || 20));
  const halfDurationMinutes = Math.max(
    5,
    Math.min(60, Number(req.body?.halfDurationMinutes) || (sport === 'Football' ? 45 : 20))
  );
  const pointsPerWin = Math.max(
    1,
    Math.min(10, Number(req.body?.pointsPerWin) || (sport === 'Football' ? 3 : 2))
  );
  const rawPointsPerDraw =
    req.body?.pointsPerDraw === undefined || req.body?.pointsPerDraw === ''
      ? 1
      : Number(req.body.pointsPerDraw);
  const pointsPerDraw = Math.max(
    0,
    Math.min(5, Number.isFinite(rawPointsPerDraw) ? rawPointsPerDraw : 1)
  );

  const initialStatus = req.user.role === 'admin' ? 'Approved' : 'Pending Approval';

  const tournament = await Tournament.create({
    name,
    sport,
    description,
    location,
    format,
    startDate,
    endDate,
    status: initialStatus,
    organiser: req.user.id,
    maxOvers,
    halfDurationMinutes,
    pointsPerWin,
    pointsPerDraw,
  });

  if (initialStatus === 'Pending Approval') {
    const note = await Notification.create({
      recipientRole: 'admin',
      title: 'Tournament Pending Approval',
      message: `${req.user.name} submitted "${name}" (${sport}) for review.`,
      type: 'system',
      link: '/dashboard/admin',
    });
    emitNotificationEvent(note);
  }

  res.status(201).json({ success: true, data: tournament });
}

export async function updateTournament(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const tournament = await Tournament.findById(id);
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const isOwner = tournament.organiser.toString() === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw Object.assign(new Error('Not authorized to edit this tournament'), { statusCode: 403 });
  }

  if (req.body?.name !== undefined) {
    tournament.name = assertSafeString(req.body.name, 'Tournament name', 3, 120);
  }
  if (req.body?.description !== undefined) {
    tournament.description = sanitizeString(req.body.description, 1000);
  }
  if (req.body?.location !== undefined) {
    tournament.location = assertSafeString(req.body.location, 'Location', 2, 160);
  }
  if (req.body?.format !== undefined) {
    const fmt = sanitizeString(req.body.format, 30) as TournamentFormat;
    if (['Round Robin', 'Knockout', 'League + Playoffs'].includes(fmt)) {
      tournament.format = fmt;
    }
  }
  if (req.body?.startDate) {
    const d = new Date(req.body.startDate);
    if (!Number.isNaN(d.getTime())) tournament.startDate = d;
  }
  if (req.body?.endDate) {
    const d = new Date(req.body.endDate);
    if (!Number.isNaN(d.getTime())) tournament.endDate = d;
  }
  if (tournament.endDate < tournament.startDate) {
    throw Object.assign(new Error('End date must be on or after start date'), { statusCode: 400 });
  }
  if (req.body?.maxOvers !== undefined) {
    tournament.maxOvers = Math.max(1, Math.min(50, Number(req.body.maxOvers) || 20));
  }
  if (req.body?.status && ['Approved', 'Ongoing', 'Completed'].includes(req.body.status)) {
    if (req.body.status === 'Completed') {
      if (tournament.status !== 'Ongoing') {
        throw Object.assign(new Error('Only an Ongoing tournament can be marked as Completed'), {
          statusCode: 400,
        });
      }
      const liveMatches = await Match.countDocuments({
        tournament: tournament._id,
        status: 'Live',
      });
      if (liveMatches > 0) {
        throw Object.assign(
          new Error('Complete or abandon all live matches before completing the tournament'),
          { statusCode: 400 }
        );
      }
      tournament.status = 'Completed';
    } else if (['Approved', 'Ongoing'].includes(tournament.status)) {
      tournament.status = req.body.status;
    } else {
      throw Object.assign(
        new Error(`Cannot transition tournament status from ${tournament.status} to ${req.body.status}`),
        { statusCode: 400 }
      );
    }
  }

  await tournament.save();
  emitTournamentUpdated(tournament);
  res.json({ success: true, data: tournament });
}

export async function deleteTournament(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const tournament = await Tournament.findById(id);
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const isOwner = tournament.organiser.toString() === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw Object.assign(new Error('Not authorized to delete this tournament'), { statusCode: 403 });
  }

  if (req.user.role !== 'admin') {
    const activeMatchCount = await Match.countDocuments({
      tournament: tournament._id,
      status: { $in: ['Live', 'Completed'] },
    });
    if (activeMatchCount > 0) {
      throw Object.assign(
        new Error('Cannot delete tournament that already has live or completed matches'),
        { statusCode: 400 }
      );
    }
  }

  await Promise.all([
    Match.deleteMany({ tournament: tournament._id }),
    Team.deleteMany({ tournament: tournament._id }),
    Tournament.deleteOne({ _id: tournament._id }),
  ]);

  res.json({ success: true, message: 'Tournament deleted successfully' });
}

export async function approveTournament(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const tournament = await Tournament.findByIdAndUpdate(
    id,
    { status: 'Approved', rejectionReason: '' },
    { new: true }
  );
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const note = await Notification.create({
    recipientRole: 'all',
    recipientUser: tournament.organiser,
    title: 'Tournament Approved',
    message: `"${tournament.name}" (${tournament.sport}) is now live and open for fixtures.`,
    type: 'tournament_approved',
    link: `/series`,
  });
  emitNotificationEvent(note);
  emitTournamentUpdated(tournament);

  res.json({ success: true, data: tournament });
}

export async function completeTournament(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const tournament = await Tournament.findById(id);
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const isOwner = tournament.organiser.toString() === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw Object.assign(new Error('Not authorized to complete this tournament'), {
      statusCode: 403,
    });
  }

  if (tournament.status !== 'Ongoing') {
    throw Object.assign(new Error('Only an Ongoing tournament can be marked as Completed'), {
      statusCode: 400,
    });
  }

  const liveMatchCount = await Match.countDocuments({
    tournament: tournament._id,
    status: 'Live',
  });
  if (liveMatchCount > 0) {
    throw Object.assign(
      new Error('Complete or abandon all live matches before marking the tournament Completed'),
      { statusCode: 400 }
    );
  }

  tournament.status = 'Completed';
  await tournament.save();

  const note = await Notification.create({
    recipientRole: 'all',
    title: 'Tournament Completed',
    message: `"${tournament.name}" (${tournament.sport}) has concluded.`,
    type: 'system',
    link: '/series',
  });
  emitNotificationEvent(note);
  emitTournamentUpdated(tournament);

  res.json({ success: true, data: tournament });
}

export async function rejectTournament(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
  }

  const reason = sanitizeString(req.body?.reason || 'Did not meet tournament guidelines', 300);
  const status = req.body?.suspend ? 'Suspended' : 'Rejected';

  const tournament = await Tournament.findByIdAndUpdate(
    id,
    { status, rejectionReason: reason },
    { new: true }
  );
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const note = await Notification.create({
    recipientRole: 'organiser',
    recipientUser: tournament.organiser,
    title: `Tournament ${status}`,
    message: `"${tournament.name}" was marked ${status}: ${reason}`,
    type: 'tournament_rejected',
    link: '/dashboard/organiser',
  });
  emitNotificationEvent(note);
  emitTournamentUpdated(tournament);

  res.json({ success: true, data: tournament });
}
