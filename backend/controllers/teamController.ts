import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import { Team } from '../models/Team.ts';
import { Tournament } from '../models/Tournament.ts';
import {
  assertSafeString,
  escapeRegex,
  isValidHttpUrl,
  isValidObjectId,
  sanitizeString,
} from '../utils/validation.ts';

export async function listTeams(req: Request, res: Response): Promise<void> {
  const tournamentId = sanitizeString(req.query.tournamentId, 40);
  const sport = sanitizeString(req.query.sport, 20);
  const search = sanitizeString(req.query.search, 80);
  const scope = sanitizeString(req.query.scope, 20);

  const filter: Record<string, unknown> = {};

  if (tournamentId) {
    if (!isValidObjectId(tournamentId)) {
      throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
    }
    filter.tournament = tournamentId;
  } else if (scope === 'mine' && req.user) {
    if (req.user.role !== 'admin') {
      filter.organiser = req.user.id;
    }
  } else {
    // Public: filter to approved/ongoing/completed tournaments
    const publicTournamentFilter: Record<string, unknown> = {
      status: { $in: ['Approved', 'Ongoing', 'Completed'] },
    };
    if (sport && ['Cricket', 'Football', 'Kabaddi'].includes(sport)) {
      publicTournamentFilter.sport = sport;
    }
    const allowedTournaments = await Tournament.find(publicTournamentFilter).select('_id').lean();
    filter.tournament = { $in: allowedTournaments.map((t) => t._id) };
  }

  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: safeRegex }, { shortName: safeRegex }, { captainName: safeRegex }];
  }

  const teams = await Team.find(filter)
    .populate('tournament', 'name sport status')
    .sort({ createdAt: -1 })
    .lean();

  // Compute real match stats for each team
  const teamIds = teams.map((t) => t._id);
  const completedMatches = await Match.find({
    status: 'Completed',
    $or: [{ teamA: { $in: teamIds } }, { teamB: { $in: teamIds } }],
  })
    .select('teamA teamB winner isDraw')
    .lean();

  const statsMap = new Map<string, { played: number; won: number; lost: number; drawn: number }>();
  for (const m of completedMatches) {
    const a = m.teamA.toString();
    const b = m.teamB.toString();
    const w = m.winner ? m.winner.toString() : null;

    for (const id of [a, b]) {
      const current = statsMap.get(id) || { played: 0, won: 0, lost: 0, drawn: 0 };
      current.played += 1;
      if (m.isDraw) current.drawn += 1;
      else if (w === id) current.won += 1;
      else current.lost += 1;
      statsMap.set(id, current);
    }
  }

  const enriched = teams.map((t) => ({
    ...t,
    stats: statsMap.get(t._id.toString()) || { played: 0, won: 0, lost: 0, drawn: 0 },
  }));

  res.json({ success: true, data: enriched });
}

export async function getTeamById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid team ID'), { statusCode: 400 });
  }

  const team = await Team.findById(id)
    .populate('tournament', 'name sport location status')
    .lean();
  if (!team) {
    throw Object.assign(new Error('Team not found'), { statusCode: 404 });
  }

  const matches = await Match.find({
    $or: [{ teamA: team._id }, { teamB: team._id }],
  })
    .populate('teamA', 'name shortName primaryColor logoUrl')
    .populate('teamB', 'name shortName primaryColor logoUrl')
    .populate('tournament', 'name sport')
    .sort({ scheduledAt: -1 })
    .lean();

  let played = 0;
  let won = 0;
  let lost = 0;
  let drawn = 0;

  for (const m of matches) {
    if (m.status === 'Completed') {
      played += 1;
      if (m.isDraw) drawn += 1;
      else if (m.winner && m.winner.toString() === team._id.toString()) won += 1;
      else lost += 1;
    }
  }

  res.json({
    success: true,
    data: {
      team,
      stats: {
        played,
        won,
        lost,
        drawn,
        winRate: played > 0 ? Math.round((won / played) * 100) : 0,
      },
      matches,
    },
  });
}

export async function createTeam(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const tournamentId = sanitizeString(req.body?.tournamentId, 40);
  if (!isValidObjectId(tournamentId)) {
    throw Object.assign(new Error('Valid tournamentId is required'), { statusCode: 400 });
  }

  const tournament = await Tournament.findById(tournamentId);
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  if (tournament.organiser.toString() !== req.user.id && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the tournament organiser can add teams'), {
      statusCode: 403,
    });
  }

  const name = assertSafeString(req.body?.name, 'Team name', 2, 80);
  const shortName = assertSafeString(req.body?.shortName, 'Short code', 2, 5).toUpperCase();
  const captainName = assertSafeString(req.body?.captainName, 'Captain name', 2, 80);
  const captainPhone = sanitizeString(req.body?.captainPhone || '', 25);
  const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(String(req.body?.primaryColor || ''))
    ? String(req.body.primaryColor)
    : '#1D4ED8';

  let logoUrl = '';
  if (req.body?.logoUrl) {
    if (!isValidHttpUrl(req.body.logoUrl)) {
      throw Object.assign(new Error('Logo URL must be a valid http or https URL'), {
        statusCode: 400,
      });
    }
    logoUrl = String(req.body.logoUrl).trim();
  }

  const players = Array.isArray(req.body?.players)
    ? req.body.players
        .slice(0, 25)
        .filter((p: unknown) => p && typeof p === 'object' && typeof (p as { name?: string }).name === 'string')
        .map((p: { name: string; role?: string; jerseyNumber?: number }) => ({
          name: p.name.trim().slice(0, 80),
          role: (p.role || 'Player').trim().slice(0, 50),
          jerseyNumber:
            typeof p.jerseyNumber === 'number' && p.jerseyNumber >= 0 && p.jerseyNumber <= 999
              ? p.jerseyNumber
              : undefined,
        }))
        .filter((p: { name: string }) => p.name.length > 0)
    : [];

  const team = await Team.create({
    name,
    shortName,
    logoUrl,
    primaryColor,
    tournament: tournament._id,
    organiser: tournament.organiser,
    captainName,
    captainPhone,
    players,
  });

  res.status(201).json({ success: true, data: team });
}

export async function updateTeam(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid team ID'), { statusCode: 400 });
  }

  const team = await Team.findById(id);
  if (!team) {
    throw Object.assign(new Error('Team not found'), { statusCode: 404 });
  }

  if (team.organiser.toString() !== req.user.id && req.user.role !== 'admin') {
    throw Object.assign(new Error('Not authorized to edit this team'), { statusCode: 403 });
  }

  if (req.body?.name !== undefined) {
    team.name = assertSafeString(req.body.name, 'Team name', 2, 80);
  }
  if (req.body?.shortName !== undefined) {
    team.shortName = assertSafeString(req.body.shortName, 'Short code', 2, 5).toUpperCase();
  }
  if (req.body?.captainName !== undefined) {
    team.captainName = assertSafeString(req.body.captainName, 'Captain name', 2, 80);
  }
  if (req.body?.captainPhone !== undefined) {
    team.captainPhone = sanitizeString(req.body.captainPhone, 25);
  }
  if (req.body?.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(String(req.body.primaryColor))) {
    team.primaryColor = String(req.body.primaryColor);
  }
  if (req.body?.logoUrl !== undefined) {
    if (req.body.logoUrl === '') {
      team.logoUrl = '';
    } else if (isValidHttpUrl(req.body.logoUrl)) {
      team.logoUrl = String(req.body.logoUrl).trim();
    } else {
      throw Object.assign(new Error('Logo URL must be a valid http or https URL'), {
        statusCode: 400,
      });
    }
  }
  if (Array.isArray(req.body?.players)) {
    team.players = req.body.players
      .slice(0, 25)
      .filter((p: unknown) => p && typeof p === 'object' && typeof (p as { name?: string }).name === 'string')
      .map((p: { name: string; role?: string; jerseyNumber?: number }) => ({
        name: p.name.trim().slice(0, 80),
        role: (p.role || 'Player').trim().slice(0, 50),
        jerseyNumber:
          typeof p.jerseyNumber === 'number' && p.jerseyNumber >= 0 && p.jerseyNumber <= 999
            ? p.jerseyNumber
            : undefined,
      }))
      .filter((p: { name: string }) => p.name.length > 0);
  }

  await team.save();
  res.json({ success: true, data: team });
}

export async function deleteTeam(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid team ID'), { statusCode: 400 });
  }

  const team = await Team.findById(id);
  if (!team) {
    throw Object.assign(new Error('Team not found'), { statusCode: 404 });
  }

  if (team.organiser.toString() !== req.user.id && req.user.role !== 'admin') {
    throw Object.assign(new Error('Not authorized to delete this team'), { statusCode: 403 });
  }

  const matchCount = await Match.countDocuments({
    $or: [{ teamA: team._id }, { teamB: team._id }],
  });
  if (matchCount > 0) {
    throw Object.assign(
      new Error('Cannot delete a team that is scheduled in existing matches'),
      { statusCode: 400 }
    );
  }

  await Team.deleteOne({ _id: team._id });
  res.json({ success: true, message: 'Team removed successfully' });
}
