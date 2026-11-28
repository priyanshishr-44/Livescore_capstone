import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import { Notification } from '../models/Notification.ts';
import { Team } from '../models/Team.ts';
import { Tournament } from '../models/Tournament.ts';
import { User } from '../models/User.ts';
import {
  computeFinalResult,
  computeLiveFootballSeconds,
  computeLiveKabaddiSeconds,
} from '../services/scoringService.ts';
import { emitMatchDeleted, emitMatchUpdate, emitNotificationEvent } from '../sockets/matchSocket.ts';
import {
  assertSafeString,
  escapeRegex,
  isValidObjectId,
  sanitizeString,
} from '../utils/validation.ts';

export function populateMatchQuery(matchId: string) {
  return Match.findById(matchId)
    .populate('tournament', 'name sport location status maxOvers halfDurationMinutes')
    .populate('teamA', 'name shortName primaryColor logoUrl captainName players')
    .populate('teamB', 'name shortName primaryColor logoUrl captainName players')
    .populate('scorer', 'name email role')
    .populate('organiser', 'name email')
    .populate('winner', 'name shortName primaryColor');
}

export async function listMatches(req: Request, res: Response): Promise<void> {
  const tournamentId = sanitizeString(req.query.tournamentId, 40);
  const sport = sanitizeString(req.query.sport, 20);
  const status = sanitizeString(req.query.status, 20);
  const scope = sanitizeString(req.query.scope, 20);
  const search = sanitizeString(req.query.search, 80);
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 50)));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};

  if (scope === 'assigned') {
    if (!req.user) {
      throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
    }
    if (req.user.role !== 'admin') {
      filter.scorer = req.user.id;
    }
  } else if (scope === 'mine') {
    if (!req.user) {
      throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
    }
    if (req.user.role !== 'admin') {
      filter.organiser = req.user.id;
    }
  } else {
    // Public matches belong only to approved/ongoing/completed tournaments
    const publicTournaments = await Tournament.find({
      status: { $in: ['Approved', 'Ongoing', 'Completed'] },
    })
      .select('_id')
      .lean();
    filter.tournament = { $in: publicTournaments.map((t) => t._id) };
  }

  if (tournamentId) {
    if (!isValidObjectId(tournamentId)) {
      throw Object.assign(new Error('Invalid tournament ID'), { statusCode: 400 });
    }
    filter.tournament = tournamentId;
  }

  if (sport && ['Cricket', 'Football', 'Kabaddi'].includes(sport)) {
    filter.sport = sport;
  }

  if (status && ['Upcoming', 'Live', 'Completed', 'Abandoned'].includes(status)) {
    filter.status = status;
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const [matchingTeams, matchingTournaments] = await Promise.all([
      Team.find({ $or: [{ name: rx }, { shortName: rx }] })
        .select('_id')
        .lean(),
      Tournament.find({ name: rx })
        .select('_id')
        .lean(),
    ]);
    const teamIds = matchingTeams.map((t) => t._id);
    const tournamentIds = matchingTournaments.map((t) => t._id);
    filter.$or = [
      { venue: rx },
      ...(teamIds.length ? [{ teamA: { $in: teamIds } }, { teamB: { $in: teamIds } }] : []),
      ...(tournamentIds.length ? [{ tournament: { $in: tournamentIds } }] : []),
    ];
  }

  const sortOrder: Record<string, 1 | -1> =
    status === 'Completed'
      ? { updatedAt: -1, scheduledAt: -1 }
      : { status: 1, scheduledAt: 1 };

  const [total, matches] = await Promise.all([
    Match.countDocuments(filter),
    Match.find(filter)
      .populate('tournament', 'name sport location status')
      .populate('teamA', 'name shortName primaryColor logoUrl')
      .populate('teamB', 'name shortName primaryColor logoUrl')
      .populate('scorer', 'name email')
      .populate('winner', 'name shortName')
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  res.json({
    success: true,
    data: matches,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  });
}

export async function getMatchById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await populateMatchQuery(id).lean();
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  res.json({ success: true, data: match });
}

export async function createMatch(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const tournamentId = sanitizeString(req.body?.tournamentId, 40);
  const teamAId = sanitizeString(req.body?.teamAId, 40);
  const teamBId = sanitizeString(req.body?.teamBId, 40);
  const scorerId = sanitizeString(req.body?.scorerId, 40);
  const venue = assertSafeString(req.body?.venue, 'Venue', 2, 160);
  const scheduledAt = new Date(req.body?.scheduledAt);

  if (
    !isValidObjectId(tournamentId) ||
    !isValidObjectId(teamAId) ||
    !isValidObjectId(teamBId) ||
    !isValidObjectId(scorerId)
  ) {
    throw Object.assign(
      new Error('Valid tournamentId, teamAId, teamBId, and scorerId are required'),
      { statusCode: 400 }
    );
  }

  if (teamAId === teamBId) {
    throw Object.assign(new Error('A team cannot play against itself'), { statusCode: 400 });
  }

  if (Number.isNaN(scheduledAt.getTime())) {
    throw Object.assign(new Error('Valid scheduled date and time is required'), {
      statusCode: 400,
    });
  }

  const [tournament, teamA, teamB, scorer] = await Promise.all([
    Tournament.findById(tournamentId),
    Team.findById(teamAId),
    Team.findById(teamBId),
    User.findById(scorerId),
  ]);

  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  if (tournament.organiser.toString() !== req.user.id && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the tournament organiser can schedule matches'), {
      statusCode: 403,
    });
  }

  if (!['Approved', 'Ongoing'].includes(tournament.status)) {
    throw Object.assign(
      new Error('Matches can only be scheduled after the tournament is approved'),
      { statusCode: 400 }
    );
  }

  if (!teamA || !teamB) {
    throw Object.assign(new Error('Both participating teams must exist'), { statusCode: 404 });
  }

  if (
    teamA.tournament.toString() !== tournament._id.toString() ||
    teamB.tournament.toString() !== tournament._id.toString()
  ) {
    throw Object.assign(new Error('Both teams must belong to the selected tournament'), {
      statusCode: 400,
    });
  }

  if (!scorer || !scorer.isActive) {
    throw Object.assign(new Error('Assigned scorer account not found or inactive'), {
      statusCode: 404,
    });
  }

  if (!['scorer', 'organiser', 'admin'].includes(scorer.role)) {
    throw Object.assign(new Error('Assigned user must have Scorer permissions'), {
      statusCode: 400,
    });
  }

  const oversLimit = Math.max(
    1,
    Math.min(50, Number(req.body?.oversLimit) || tournament.maxOvers || 20)
  );

  const match = await Match.create({
    tournament: tournament._id,
    sport: tournament.sport,
    teamA: teamA._id,
    teamB: teamB._id,
    scorer: scorer._id,
    organiser: tournament.organiser,
    scheduledAt,
    venue,
    status: 'Upcoming',
    isFeatured: Boolean(req.body?.isFeatured),
    cricket: {
      oversLimit,
      currentInnings: 1,
      battingTeam: 'teamA',
      innings1: { battingTeam: 'teamA', runs: 0, wickets: 0, legalBalls: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      innings2: { battingTeam: 'teamB', runs: 0, wickets: 0, legalBalls: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      target: null,
      striker: teamA.players[0]?.name || '',
      nonStriker: teamA.players[1]?.name || '',
      bowler: teamB.players[0]?.name || '',
    },
  });

  const note = await Notification.create({
    recipientRole: 'scorer',
    recipientUser: scorer._id,
    title: 'Match Assigned',
    message: `You are assigned to score ${teamA.shortName} vs ${teamB.shortName} (${tournament.name}).`,
    type: 'scorer_assigned',
    link: '/dashboard/scorer',
  });
  emitNotificationEvent(note);

  const populated = await populateMatchQuery(match._id.toString());
  res.status(201).json({ success: true, data: populated });
}

export async function updateMatch(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await Match.findById(id);
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  if (match.organiser.toString() !== req.user.id && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the organiser or admin can edit match schedule'), {
      statusCode: 403,
    });
  }

  if (req.body?.venue !== undefined) {
    match.venue = assertSafeString(req.body.venue, 'Venue', 2, 160);
  }
  if (req.body?.scheduledAt) {
    const dt = new Date(req.body.scheduledAt);
    if (!Number.isNaN(dt.getTime())) match.scheduledAt = dt;
  }
  if (req.body?.scorerId) {
    if (!isValidObjectId(req.body.scorerId)) {
      throw Object.assign(new Error('Invalid scorerId'), { statusCode: 400 });
    }
    const scorer = await User.findById(req.body.scorerId);
    if (!scorer || !['scorer', 'organiser', 'admin'].includes(scorer.role)) {
      throw Object.assign(new Error('Invalid scorer user'), { statusCode: 400 });
    }
    match.scorer = scorer._id;
  }
  if (typeof req.body?.isFeatured === 'boolean') {
    match.isFeatured = req.body.isFeatured;
  }

  await match.save();
  const populated = await populateMatchQuery(match._id.toString());
  emitMatchUpdate(match._id.toString(), populated);

  res.json({ success: true, data: populated });
}

export async function startMatch(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await Match.findById(id);
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  const isAssignedScorer = match.scorer.toString() === req.user.id;
  const isOrganiser = match.organiser.toString() === req.user.id;
  if (!isAssignedScorer && !isOrganiser && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the assigned scorer or organiser can start this match'), {
      statusCode: 403,
    });
  }

  if (match.status !== 'Upcoming') {
    throw Object.assign(new Error(`Cannot start a match that is ${match.status}`), {
      statusCode: 400,
    });
  }

  if (req.body?.battingFirst === 'teamB' && match.sport === 'Cricket') {
    match.cricket.battingTeam = 'teamB';
    match.cricket.innings1.battingTeam = 'teamB';
    match.cricket.innings2.battingTeam = 'teamA';
  }

  match.status = 'Live';
  if (match.sport === 'Football') {
    match.football.timerRunning = true;
    match.football.timerStartedAt = new Date();
  } else if (match.sport === 'Kabaddi') {
    match.kabaddi.timerRunning = true;
    match.kabaddi.timerStartedAt = new Date();
  }

  match.events.push({
    eventType: 'match_started',
    description: 'Match started and live scoring is active',
    timestamp: new Date(),
    recordedBy: match.scorer,
  });

  await Promise.all([
    match.save(),
    Tournament.updateOne(
      { _id: match.tournament, status: 'Approved' },
      { $set: { status: 'Ongoing' } }
    ),
  ]);

  const populated = await populateMatchQuery(match._id.toString());
  if (populated) {
    const tA = populated.teamA as unknown as { name?: string };
    const tB = populated.teamB as unknown as { name?: string };
    const note = await Notification.create({
      recipientRole: 'all',
      title: 'Match Is Live',
      message: `${tA?.name || 'Team A'} vs ${tB?.name || 'Team B'} has kicked off.`,
      type: 'match_live',
      link: `/matches/${match._id.toString()}`,
    });
    emitNotificationEvent(note);
  }

  emitMatchUpdate(match._id.toString(), populated);
  res.json({ success: true, data: populated });
}

export async function completeMatch(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await Match.findById(id);
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  const isAssignedScorer = match.scorer.toString() === req.user.id;
  const isOrganiser = match.organiser.toString() === req.user.id;
  if (!isAssignedScorer && !isOrganiser && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the assigned scorer or organiser can complete this match'), {
      statusCode: 403,
    });
  }

  if (match.status === 'Completed') {
    throw Object.assign(new Error('Match is already completed'), { statusCode: 400 });
  }

  const [teamA, teamB] = await Promise.all([
    Team.findById(match.teamA).select('name').lean(),
    Team.findById(match.teamB).select('name').lean(),
  ]);

  if (req.body?.abandon === true) {
    match.status = 'Abandoned';
    match.resultSummary = sanitizeString(req.body?.resultSummary || 'Match abandoned', 200);
    match.winner = null;
    match.isDraw = false;
  } else {
    if (match.sport === 'Football') {
      match.football.elapsedSeconds = computeLiveFootballSeconds(match);
      match.football.timerRunning = false;
      match.football.timerStartedAt = null;
      match.football.half = 'Full-Time';
    } else if (match.sport === 'Kabaddi') {
      match.kabaddi.elapsedSeconds = computeLiveKabaddiSeconds(match);
      match.kabaddi.timerRunning = false;
      match.kabaddi.timerStartedAt = null;
      match.kabaddi.half = 'Full-Time';
    }

    const computed = computeFinalResult(match, teamA?.name || 'Team A', teamB?.name || 'Team B');
    match.status = 'Completed';
    match.winner = computed.winnerId;
    match.isDraw = computed.isDraw;
    match.resultSummary =
      sanitizeString(req.body?.resultSummary, 200) || computed.resultSummary;
  }

  match.events.push({
    eventType: 'match_completed',
    description: match.resultSummary,
    timestamp: new Date(),
    recordedBy: match.scorer,
  });

  await match.save();
  const populated = await populateMatchQuery(match._id.toString());

  const note = await Notification.create({
    recipientRole: 'all',
    title: 'Final Result',
    message: match.resultSummary,
    type: 'match_completed',
    link: `/matches/${match._id.toString()}`,
  });
  emitNotificationEvent(note);
  emitMatchUpdate(match._id.toString(), populated);

  res.json({ success: true, data: populated });
}

export async function deleteMatch(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await Match.findById(id);
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  const isOwner = match.organiser.toString() === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw Object.assign(new Error('Only the tournament organiser or admin can delete this match'), {
      statusCode: 403,
    });
  }

  if (match.status === 'Live' || match.status === 'Completed') {
    const adminForce = req.user.role === 'admin' && (req.query.force === 'true' || req.body?.force === true);
    if (!adminForce) {
      throw Object.assign(
        new Error(
          req.user.role === 'admin'
            ? 'Deleting a live or completed match requires explicit admin force confirmation'
            : 'Live or completed matches cannot be deleted'
        ),
        { statusCode: 400 }
      );
    }
  }

  await Match.deleteOne({ _id: match._id });
  emitMatchDeleted(match._id.toString());

  res.json({ success: true, message: 'Match deleted successfully' });
}
