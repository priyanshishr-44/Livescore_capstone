import { Request, Response } from 'express';
import { Match } from '../models/Match.ts';
import {
  applyScoreAction,
  correctLatestScoringEvent,
  ScoreActionInput,
  undoLastScoringEvent,
} from '../services/scoringService.ts';
import { emitMatchUpdate } from '../sockets/matchSocket.ts';
import { isValidObjectId, sanitizeString } from '../utils/validation.ts';
import { populateMatchQuery } from './matchController.ts';

function parseScoreInput(req: Request): ScoreActionInput {
  return {
    action: sanitizeString(req.body?.action, 40),
    teamSide:
      req.body?.teamSide === 'teamA' || req.body?.teamSide === 'teamB'
        ? req.body.teamSide
        : undefined,
    value: req.body?.value !== undefined ? Number(req.body.value) : undefined,
    playerName: sanitizeString(req.body?.playerName || '', 80),
    half: sanitizeString(req.body?.half || '', 30),
    elapsedSeconds:
      req.body?.elapsedSeconds !== undefined ? Number(req.body.elapsedSeconds) : undefined,
    striker: typeof req.body?.striker === 'string' ? req.body.striker.slice(0, 80) : undefined,
    nonStriker:
      typeof req.body?.nonStriker === 'string' ? req.body.nonStriker.slice(0, 80) : undefined,
    bowler: typeof req.body?.bowler === 'string' ? req.body.bowler.slice(0, 80) : undefined,
  };
}

async function loadAuthorizedMatchForScoring(req: Request, matchId: string) {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }
  if (!isValidObjectId(matchId)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  // Strictly enforce scorer assignment (or Admin override)
  const isAssignedScorer = match.scorer.toString() === req.user.id;
  if (!isAssignedScorer && req.user.role !== 'admin') {
    throw Object.assign(
      new Error('Unauthorized: only the assigned scorer can update this match score'),
      { statusCode: 403 }
    );
  }

  return match;
}

export async function updateLiveScore(req: Request, res: Response): Promise<void> {
  const match = await loadAuthorizedMatchForScoring(req, req.params.matchId);
  const input = parseScoreInput(req);

  if (!input.action) {
    throw Object.assign(new Error('Scoring action is required'), { statusCode: 400 });
  }

  const result = applyScoreAction(match, input, req.user!.id);
  await match.save();

  const populated = await populateMatchQuery(match._id.toString());
  emitMatchUpdate(match._id.toString(), populated);

  res.json({
    success: true,
    message: result.summary,
    data: populated,
  });
}

export async function undoLatestScore(req: Request, res: Response): Promise<void> {
  const match = await loadAuthorizedMatchForScoring(req, req.params.matchId);
  const result = undoLastScoringEvent(match, req.user!.id);
  await match.save();

  const populated = await populateMatchQuery(match._id.toString());
  emitMatchUpdate(match._id.toString(), populated);

  res.json({
    success: true,
    message: result.summary,
    data: populated,
  });
}

export async function correctLatestScore(req: Request, res: Response): Promise<void> {
  const { matchId, eventId } = req.params;
  if (eventId !== undefined && !isValidObjectId(eventId)) {
    throw Object.assign(new Error('Invalid event ID'), { statusCode: 400 });
  }

  const match = await loadAuthorizedMatchForScoring(req, matchId);
  const input = parseScoreInput(req);
  if (!input.action) {
    throw Object.assign(new Error('Replacement scoring action is required'), { statusCode: 400 });
  }

  const result = correctLatestScoringEvent(match, input, req.user!.id, eventId);
  await match.save();

  const populated = await populateMatchQuery(match._id.toString());
  emitMatchUpdate(match._id.toString(), populated);

  res.json({
    success: true,
    message: result.summary,
    data: populated,
  });
}

export async function getLiveScorecard(req: Request, res: Response): Promise<void> {
  const { matchId } = req.params;
  if (!isValidObjectId(matchId)) {
    throw Object.assign(new Error('Invalid match ID'), { statusCode: 400 });
  }

  const populated = await populateMatchQuery(matchId).lean();
  if (!populated) {
    throw Object.assign(new Error('Match not found'), { statusCode: 404 });
  }

  res.json({ success: true, data: populated });
}
