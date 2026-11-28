import { Types } from 'mongoose';
import { IMatch, IMatchEvent } from '../models/Match.ts';

export interface ScoreActionInput {
  action: string;
  teamSide?: 'teamA' | 'teamB';
  value?: number;
  playerName?: string;
  half?: string;
  elapsedSeconds?: number;
  striker?: string;
  nonStriker?: string;
  bowler?: string;
  description?: string;
}

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function computeLiveFootballSeconds(match: IMatch): number {
  const fb = match.football;
  if (!fb.timerRunning || !fb.timerStartedAt) {
    return fb.elapsedSeconds;
  }
  const delta = Math.max(0, Math.floor((Date.now() - new Date(fb.timerStartedAt).getTime()) / 1000));
  return fb.elapsedSeconds + delta;
}

export function computeLiveKabaddiSeconds(match: IMatch): number {
  const kb = match.kabaddi;
  if (!kb.timerRunning || !kb.timerStartedAt) {
    return kb.elapsedSeconds;
  }
  const delta = Math.max(0, Math.floor((Date.now() - new Date(kb.timerStartedAt).getTime()) / 1000));
  return kb.elapsedSeconds + delta;
}

export function applyScoreAction(
  match: IMatch,
  input: ScoreActionInput,
  actorId: string
): { summary: string } {
  if (match.status !== 'Live') {
    throw Object.assign(new Error('Match must be Live to record scoring updates'), {
      statusCode: 400,
    });
  }

  const recorderId = new Types.ObjectId(actorId);

  if (match.sport === 'Cricket') {
    return applyCricketAction(match, input, recorderId);
  }
  if (match.sport === 'Football') {
    return applyFootballAction(match, input, recorderId);
  }
  if (match.sport === 'Kabaddi') {
    return applyKabaddiAction(match, input, recorderId);
  }

  throw Object.assign(new Error('Unsupported match sport'), { statusCode: 400 });
}

function applyCricketAction(
  match: IMatch,
  input: ScoreActionInput,
  recorderId: Types.ObjectId
): { summary: string } {
  const c = match.cricket;
  const activeInnings = c.currentInnings === 1 ? c.innings1 : c.innings2;
  const maxBalls = c.oversLimit * 6;
  const playerLabel = input.playerName ? ` (${input.playerName.trim()})` : '';
  const overBefore = formatOvers(activeInnings.legalBalls);

  if (input.action === 'set_players') {
    if (typeof input.striker === 'string') c.striker = input.striker.trim();
    if (typeof input.nonStriker === 'string') c.nonStriker = input.nonStriker.trim();
    if (typeof input.bowler === 'string') c.bowler = input.bowler.trim();
    return { summary: 'Updated active striker and bowler' };
  }

  if (input.action === 'switch_innings') {
    if (c.currentInnings === 2) {
      throw Object.assign(new Error('Match is already in the 2nd innings'), { statusCode: 400 });
    }
    c.currentInnings = 2;
    c.battingTeam = c.innings1.battingTeam === 'teamA' ? 'teamB' : 'teamA';
    c.innings2.battingTeam = c.battingTeam;
    c.target = c.innings1.runs + 1;
    const desc = `Innings break: Target set to ${c.target} runs`;
    match.events.push({
      eventType: 'innings_switch',
      teamSide: c.battingTeam,
      description: desc,
      value: c.target,
      isLegalBall: false,
      periodLabel: '2nd Innings',
      timestamp: new Date(),
      recordedBy: recorderId,
    });
    return { summary: desc };
  }

  if (activeInnings.wickets >= 10 || activeInnings.legalBalls >= maxBalls) {
    throw Object.assign(
      new Error('Current innings has reached maximum overs or all wickets. Switch innings or complete match.'),
      { statusCode: 400 }
    );
  }

  let event: IMatchEvent;
  switch (input.action) {
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '6': {
      const runs = Number(input.action);
      activeInnings.runs += runs;
      activeInnings.legalBalls += 1;
      const overAfter = formatOvers(activeInnings.legalBalls);
      const label =
        runs === 4
          ? `FOUR!${playerLabel} · ${overAfter} ov`
          : runs === 6
          ? `SIX!${playerLabel} · ${overAfter} ov`
          : `${runs} run${runs === 1 ? '' : 's'}${playerLabel} · ${overAfter} ov`;
      event = {
        eventType: runs >= 4 ? `boundary_${runs}` : 'runs',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: label,
        value: runs,
        isLegalBall: true,
        periodLabel: `Inn ${c.currentInnings} (${overAfter})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    case 'wicket': {
      const bonusRuns = Math.max(0, Math.min(4, Number(input.value) || 0));
      activeInnings.runs += bonusRuns;
      activeInnings.wickets = Math.min(10, activeInnings.wickets + 1);
      activeInnings.legalBalls += 1;
      const overAfter = formatOvers(activeInnings.legalBalls);
      event = {
        eventType: 'wicket',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: `WICKET!${playerLabel} · ${overAfter} ov`,
        value: bonusRuns,
        isLegalBall: true,
        periodLabel: `Inn ${c.currentInnings} (${overAfter})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    case 'wide': {
      if (input.value !== undefined && (!Number.isFinite(Number(input.value)) || Number(input.value) < 1)) {
        throw Object.assign(new Error('Wide runs must be at least 1'), { statusCode: 400 });
      }
      const extraRuns = Math.max(1, Math.min(10, Math.floor(Number(input.value) || 1)));
      activeInnings.runs += extraRuns;
      activeInnings.wides += extraRuns;
      event = {
        eventType: 'wide',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: `Wide ball (+${extraRuns})${playerLabel} · ${overBefore} ov`,
        value: extraRuns,
        isLegalBall: false,
        periodLabel: `Inn ${c.currentInnings} (${overBefore})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    case 'no_ball': {
      if (input.value !== undefined && (!Number.isFinite(Number(input.value)) || Number(input.value) < 1)) {
        throw Object.assign(new Error('No-ball total runs must be at least 1'), { statusCode: 400 });
      }
      const totalRuns = Math.max(1, Math.min(10, Math.floor(Number(input.value) || 1)));
      activeInnings.runs += totalRuns;
      activeInnings.noBalls += 1;
      event = {
        eventType: 'no_ball',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: `No-ball (+${totalRuns})${playerLabel} · ${overBefore} ov`,
        value: totalRuns,
        isLegalBall: false,
        periodLabel: `Inn ${c.currentInnings} (${overBefore})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    case 'bye': {
      if (input.value !== undefined && (!Number.isFinite(Number(input.value)) || Number(input.value) < 1)) {
        throw Object.assign(new Error('Bye runs must be at least 1'), { statusCode: 400 });
      }
      const runs = Math.max(1, Math.min(6, Math.floor(Number(input.value) || 1)));
      activeInnings.runs += runs;
      activeInnings.byes += runs;
      activeInnings.legalBalls += 1;
      const overAfter = formatOvers(activeInnings.legalBalls);
      event = {
        eventType: 'bye',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: `${runs} Bye${runs > 1 ? 's' : ''}${playerLabel} · ${overAfter} ov`,
        value: runs,
        isLegalBall: true,
        periodLabel: `Inn ${c.currentInnings} (${overAfter})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    case 'leg_bye': {
      if (input.value !== undefined && (!Number.isFinite(Number(input.value)) || Number(input.value) < 1)) {
        throw Object.assign(new Error('Leg bye runs must be at least 1'), { statusCode: 400 });
      }
      const runs = Math.max(1, Math.min(6, Math.floor(Number(input.value) || 1)));
      activeInnings.runs += runs;
      activeInnings.legByes += runs;
      activeInnings.legalBalls += 1;
      const overAfter = formatOvers(activeInnings.legalBalls);
      event = {
        eventType: 'leg_bye',
        teamSide: c.battingTeam,
        playerName: input.playerName?.trim(),
        description: `${runs} Leg Bye${runs > 1 ? 's' : ''}${playerLabel} · ${overAfter} ov`,
        value: runs,
        isLegalBall: true,
        periodLabel: `Inn ${c.currentInnings} (${overAfter})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      };
      break;
    }
    default:
      throw Object.assign(new Error(`Unsupported cricket scoring action: ${input.action}`), {
        statusCode: 400,
      });
  }

  match.events.push(event);
  return { summary: event.description };
}

function applyFootballAction(
  match: IMatch,
  input: ScoreActionInput,
  recorderId: Types.ObjectId
): { summary: string } {
  const fb = match.football;
  const currentSec = computeLiveFootballSeconds(match);
  const minuteLabel = `${Math.floor(currentSec / 60)}'`;

  switch (input.action) {
    case 'timer_start': {
      if (!fb.timerRunning) {
        fb.timerRunning = true;
        fb.timerStartedAt = new Date();
      }
      return { summary: `Football timer started at ${minuteLabel}` };
    }
    case 'timer_pause': {
      if (fb.timerRunning) {
        fb.elapsedSeconds = currentSec;
        fb.timerRunning = false;
        fb.timerStartedAt = null;
      }
      return { summary: `Football timer paused at ${minuteLabel}` };
    }
    case 'timer_set': {
      if (
        input.elapsedSeconds === undefined ||
        !Number.isFinite(Number(input.elapsedSeconds)) ||
        Number(input.elapsedSeconds) < 0
      ) {
        throw Object.assign(new Error('Valid non-negative elapsedSeconds is required'), {
          statusCode: 400,
        });
      }
      const seconds = Math.max(0, Math.min(7200, Math.floor(Number(input.elapsedSeconds))));
      fb.elapsedSeconds = seconds;
      fb.timerStartedAt = fb.timerRunning ? new Date() : null;
      return {
        summary: `Football clock adjusted to ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`,
      };
    }
    case 'half_change': {
      const validHalves = ['1st Half', 'Half-Time', '2nd Half', 'Extra Time', 'Full-Time'] as const;
      const targetHalf = validHalves.find((h) => h === input.half);
      if (!targetHalf) {
        throw Object.assign(new Error('Invalid football half value'), { statusCode: 400 });
      }
      const prevHalf = fb.half;
      fb.elapsedSeconds = currentSec;
      if (targetHalf === 'Half-Time' || targetHalf === 'Full-Time') {
        fb.timerRunning = false;
        fb.timerStartedAt = null;
      }
      fb.half = targetHalf;
      const desc = `Match phase updated to ${targetHalf}`;
      match.events.push({
        eventType: targetHalf === 'Half-Time' ? 'half_time' : targetHalf === 'Full-Time' ? 'full_time' : 'phase',
        description: desc,
        previousHalf: prevHalf,
        periodLabel: `${targetHalf} (${minuteLabel})`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'goal': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide (teamA or teamB) is required'), { statusCode: 400 });
      }
      if (input.teamSide === 'teamA') fb.scoreA += 1;
      else fb.scoreB += 1;
      const scorerName = input.playerName?.trim() || 'Player';
      const desc = `GOAL! ${scorerName} (${minuteLabel})`;
      match.events.push({
        eventType: 'goal',
        teamSide: input.teamSide,
        playerName: scorerName,
        description: desc,
        value: 1,
        periodLabel: `${fb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'yellow_card': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      if (input.teamSide === 'teamA') fb.yellowCardsA += 1;
      else fb.yellowCardsB += 1;
      const player = input.playerName?.trim() || 'Player';
      const desc = `Yellow Card: ${player} (${minuteLabel})`;
      match.events.push({
        eventType: 'yellow_card',
        teamSide: input.teamSide,
        playerName: player,
        description: desc,
        periodLabel: `${fb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'red_card': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      if (input.teamSide === 'teamA') fb.redCardsA += 1;
      else fb.redCardsB += 1;
      const player = input.playerName?.trim() || 'Player';
      const desc = `Red Card: ${player} (${minuteLabel})`;
      match.events.push({
        eventType: 'red_card',
        teamSide: input.teamSide,
        playerName: player,
        description: desc,
        periodLabel: `${fb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'substitution': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      const player = input.playerName?.trim() || 'Squad rotation';
      const desc = `Substitution: ${player} (${minuteLabel})`;
      match.events.push({
        eventType: 'substitution',
        teamSide: input.teamSide,
        playerName: player,
        description: desc,
        periodLabel: `${fb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    default:
      throw Object.assign(new Error(`Unsupported football action: ${input.action}`), {
        statusCode: 400,
      });
  }
}

function applyKabaddiAction(
  match: IMatch,
  input: ScoreActionInput,
  recorderId: Types.ObjectId
): { summary: string } {
  const kb = match.kabaddi;
  const currentSec = computeLiveKabaddiSeconds(match);
  const minuteLabel = `${String(Math.floor(currentSec / 60)).padStart(2, '0')}:${String(
    currentSec % 60
  ).padStart(2, '0')}`;

  switch (input.action) {
    case 'timer_start': {
      if (!kb.timerRunning) {
        kb.timerRunning = true;
        kb.timerStartedAt = new Date();
      }
      return { summary: `Kabaddi clock started (${minuteLabel})` };
    }
    case 'timer_pause': {
      if (kb.timerRunning) {
        kb.elapsedSeconds = currentSec;
        kb.timerRunning = false;
        kb.timerStartedAt = null;
      }
      return { summary: `Kabaddi clock paused (${minuteLabel})` };
    }
    case 'timer_set': {
      if (
        input.elapsedSeconds === undefined ||
        !Number.isFinite(Number(input.elapsedSeconds)) ||
        Number(input.elapsedSeconds) < 0
      ) {
        throw Object.assign(new Error('Valid non-negative elapsedSeconds is required'), {
          statusCode: 400,
        });
      }
      const seconds = Math.max(0, Math.min(3600, Math.floor(Number(input.elapsedSeconds))));
      kb.elapsedSeconds = seconds;
      kb.timerStartedAt = kb.timerRunning ? new Date() : null;
      return {
        summary: `Kabaddi timer adjusted to ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`,
      };
    }
    case 'half_change': {
      const validHalves = ['1st Half', 'Half-Time', '2nd Half', 'Full-Time'] as const;
      const targetHalf = validHalves.find((h) => h === input.half);
      if (!targetHalf) {
        throw Object.assign(new Error('Invalid Kabaddi half value'), { statusCode: 400 });
      }
      const prevHalf = kb.half;
      kb.elapsedSeconds = currentSec;
      if (targetHalf === 'Half-Time' || targetHalf === 'Full-Time') {
        kb.timerRunning = false;
        kb.timerStartedAt = null;
      }
      kb.half = targetHalf;
      const desc = `Kabaddi phase: ${targetHalf}`;
      match.events.push({
        eventType: 'phase',
        description: desc,
        previousHalf: prevHalf,
        periodLabel: `${targetHalf} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'raid_point': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      const pts = Math.max(1, Math.min(7, Number(input.value) || 1));
      if (input.teamSide === 'teamA') {
        kb.raidPointsA += pts;
        kb.scoreA += pts;
      } else {
        kb.raidPointsB += pts;
        kb.scoreB += pts;
      }
      const raider = input.playerName?.trim() || 'Raider';
      const desc = `${pts >= 3 ? 'Super Raid' : 'Raid Point'} (+${pts}) by ${raider}`;
      match.events.push({
        eventType: 'raid_point',
        teamSide: input.teamSide,
        playerName: raider,
        description: desc,
        value: pts,
        periodLabel: `${kb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'tackle_point': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      const pts = Math.max(1, Math.min(2, Number(input.value) || 1));
      if (input.teamSide === 'teamA') {
        kb.tacklePointsA += pts;
        kb.scoreA += pts;
      } else {
        kb.tacklePointsB += pts;
        kb.scoreB += pts;
      }
      const defender = input.playerName?.trim() || 'Defender';
      const desc = `${pts === 2 ? 'Super Tackle' : 'Tackle Point'} (+${pts}) by ${defender}`;
      match.events.push({
        eventType: 'tackle_point',
        teamSide: input.teamSide,
        playerName: defender,
        description: desc,
        value: pts,
        periodLabel: `${kb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'all_out': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      const pts = 2;
      if (input.teamSide === 'teamA') {
        kb.allOutPointsA += pts;
        kb.scoreA += pts;
      } else {
        kb.allOutPointsB += pts;
        kb.scoreB += pts;
      }
      const desc = 'ALL OUT! (+2 points)';
      match.events.push({
        eventType: 'all_out',
        teamSide: input.teamSide,
        description: desc,
        value: pts,
        periodLabel: `${kb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    case 'bonus_point': {
      if (input.teamSide !== 'teamA' && input.teamSide !== 'teamB') {
        throw Object.assign(new Error('teamSide is required'), { statusCode: 400 });
      }
      const pts = 1;
      if (input.teamSide === 'teamA') {
        kb.bonusPointsA += pts;
        kb.scoreA += pts;
      } else {
        kb.bonusPointsB += pts;
        kb.scoreB += pts;
      }
      const raider = input.playerName?.trim() || 'Raider';
      const desc = `Bonus Point (+1) by ${raider}`;
      match.events.push({
        eventType: 'bonus_point',
        teamSide: input.teamSide,
        playerName: raider,
        description: desc,
        value: pts,
        periodLabel: `${kb.half} · ${minuteLabel}`,
        timestamp: new Date(),
        recordedBy: recorderId,
      });
      return { summary: desc };
    }
    default:
      throw Object.assign(new Error(`Unsupported kabaddi action: ${input.action}`), {
        statusCode: 400,
      });
  }
}

export function computeFinalResult(match: IMatch, teamAName: string, teamBName: string): {
  winnerId: Types.ObjectId | null;
  isDraw: boolean;
  resultSummary: string;
} {
  if (match.sport === 'Cricket') {
    const i1 = match.cricket.innings1;
    const i2 = match.cricket.innings2;
    const i1TeamId = i1.battingTeam === 'teamA' ? match.teamA : match.teamB;
    const i2TeamId = i2.battingTeam === 'teamA' ? match.teamA : match.teamB;
    const i1Name = i1.battingTeam === 'teamA' ? teamAName : teamBName;
    const i2Name = i2.battingTeam === 'teamA' ? teamAName : teamBName;

    if (i1.runs > i2.runs) {
      const margin = i1.runs - i2.runs;
      return {
        winnerId: i1TeamId,
        isDraw: false,
        resultSummary: `${i1Name} won by ${margin} run${margin === 1 ? '' : 's'}`,
      };
    }
    if (i2.runs > i1.runs) {
      const wicketsLeft = Math.max(1, 10 - i2.wickets);
      return {
        winnerId: i2TeamId,
        isDraw: false,
        resultSummary: `${i2Name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
      };
    }
    return {
      winnerId: null,
      isDraw: true,
      resultSummary: 'Match tied',
    };
  }

  const scoreA = match.sport === 'Football' ? match.football.scoreA : match.kabaddi.scoreA;
  const scoreB = match.sport === 'Football' ? match.football.scoreB : match.kabaddi.scoreB;

  if (scoreA > scoreB) {
    return {
      winnerId: match.teamA,
      isDraw: false,
      resultSummary: `${teamAName} won ${scoreA} - ${scoreB}`,
    };
  }
  if (scoreB > scoreA) {
    return {
      winnerId: match.teamB,
      isDraw: false,
      resultSummary: `${teamBName} won ${scoreB} - ${scoreA}`,
    };
  }
  return {
    winnerId: null,
    isDraw: true,
    resultSummary: `Draw (${scoreA} - ${scoreB})`,
  };
}

const NON_UNDOABLE_EVENT_TYPES = new Set(['match_started', 'match_completed', 'correction']);

export function findLatestActiveScoringEventIndex(match: IMatch): number {
  for (let i = match.events.length - 1; i >= 0; i -= 1) {
    const ev = match.events[i];
    if (!ev.isUndone && !NON_UNDOABLE_EVENT_TYPES.has(ev.eventType)) {
      return i;
    }
  }
  return -1;
}

function revertEventEffects(match: IMatch, ev: IMatchEvent): void {
  if (match.sport === 'Cricket') {
    const c = match.cricket;
    if (ev.eventType === 'innings_switch') {
      c.currentInnings = 1;
      c.battingTeam = c.innings1.battingTeam;
      c.target = null;
      return;
    }

    const activeInnings = c.currentInnings === 1 ? c.innings1 : c.innings2;
    switch (ev.eventType) {
      case 'runs':
      case 'boundary_4':
      case 'boundary_6': {
        const runs = ev.value || 0;
        activeInnings.runs = Math.max(0, activeInnings.runs - runs);
        activeInnings.legalBalls = Math.max(0, activeInnings.legalBalls - 1);
        break;
      }
      case 'wicket': {
        const bonusRuns = ev.value || 0;
        activeInnings.runs = Math.max(0, activeInnings.runs - bonusRuns);
        activeInnings.wickets = Math.max(0, activeInnings.wickets - 1);
        activeInnings.legalBalls = Math.max(0, activeInnings.legalBalls - 1);
        break;
      }
      case 'wide': {
        const extraRuns = ev.value || 1;
        activeInnings.runs = Math.max(0, activeInnings.runs - extraRuns);
        activeInnings.wides = Math.max(0, activeInnings.wides - extraRuns);
        break;
      }
      case 'no_ball': {
        const totalRuns = ev.value || 1;
        activeInnings.runs = Math.max(0, activeInnings.runs - totalRuns);
        activeInnings.noBalls = Math.max(0, activeInnings.noBalls - 1);
        break;
      }
      case 'bye': {
        const runs = ev.value || 1;
        activeInnings.runs = Math.max(0, activeInnings.runs - runs);
        activeInnings.byes = Math.max(0, activeInnings.byes - runs);
        activeInnings.legalBalls = Math.max(0, activeInnings.legalBalls - 1);
        break;
      }
      case 'leg_bye': {
        const runs = ev.value || 1;
        activeInnings.runs = Math.max(0, activeInnings.runs - runs);
        activeInnings.legByes = Math.max(0, activeInnings.legByes - runs);
        activeInnings.legalBalls = Math.max(0, activeInnings.legalBalls - 1);
        break;
      }
      default:
        break;
    }
    return;
  }

  if (match.sport === 'Football') {
    const fb = match.football;
    switch (ev.eventType) {
      case 'goal': {
        const pts = ev.value || 1;
        if (ev.teamSide === 'teamA') fb.scoreA = Math.max(0, fb.scoreA - pts);
        else if (ev.teamSide === 'teamB') fb.scoreB = Math.max(0, fb.scoreB - pts);
        break;
      }
      case 'yellow_card': {
        if (ev.teamSide === 'teamA') fb.yellowCardsA = Math.max(0, fb.yellowCardsA - 1);
        else if (ev.teamSide === 'teamB') fb.yellowCardsB = Math.max(0, fb.yellowCardsB - 1);
        break;
      }
      case 'red_card': {
        if (ev.teamSide === 'teamA') fb.redCardsA = Math.max(0, fb.redCardsA - 1);
        else if (ev.teamSide === 'teamB') fb.redCardsB = Math.max(0, fb.redCardsB - 1);
        break;
      }
      case 'phase':
      case 'half_time':
      case 'full_time': {
        const validHalves = ['1st Half', 'Half-Time', '2nd Half', 'Extra Time', 'Full-Time'] as const;
        const restored = validHalves.find((h) => h === ev.previousHalf);
        if (restored) fb.half = restored;
        break;
      }
      default:
        break;
    }
    return;
  }

  if (match.sport === 'Kabaddi') {
    const kb = match.kabaddi;
    switch (ev.eventType) {
      case 'raid_point': {
        const pts = ev.value || 1;
        if (ev.teamSide === 'teamA') {
          kb.raidPointsA = Math.max(0, kb.raidPointsA - pts);
          kb.scoreA = Math.max(0, kb.scoreA - pts);
        } else if (ev.teamSide === 'teamB') {
          kb.raidPointsB = Math.max(0, kb.raidPointsB - pts);
          kb.scoreB = Math.max(0, kb.scoreB - pts);
        }
        break;
      }
      case 'tackle_point': {
        const pts = ev.value || 1;
        if (ev.teamSide === 'teamA') {
          kb.tacklePointsA = Math.max(0, kb.tacklePointsA - pts);
          kb.scoreA = Math.max(0, kb.scoreA - pts);
        } else if (ev.teamSide === 'teamB') {
          kb.tacklePointsB = Math.max(0, kb.tacklePointsB - pts);
          kb.scoreB = Math.max(0, kb.scoreB - pts);
        }
        break;
      }
      case 'all_out': {
        const pts = ev.value || 2;
        if (ev.teamSide === 'teamA') {
          kb.allOutPointsA = Math.max(0, kb.allOutPointsA - pts);
          kb.scoreA = Math.max(0, kb.scoreA - pts);
        } else if (ev.teamSide === 'teamB') {
          kb.allOutPointsB = Math.max(0, kb.allOutPointsB - pts);
          kb.scoreB = Math.max(0, kb.scoreB - pts);
        }
        break;
      }
      case 'bonus_point': {
        const pts = ev.value || 1;
        if (ev.teamSide === 'teamA') {
          kb.bonusPointsA = Math.max(0, kb.bonusPointsA - pts);
          kb.scoreA = Math.max(0, kb.scoreA - pts);
        } else if (ev.teamSide === 'teamB') {
          kb.bonusPointsB = Math.max(0, kb.bonusPointsB - pts);
          kb.scoreB = Math.max(0, kb.scoreB - pts);
        }
        break;
      }
      case 'phase': {
        const validHalves = ['1st Half', 'Half-Time', '2nd Half', 'Full-Time'] as const;
        const restored = validHalves.find((h) => h === ev.previousHalf);
        if (restored) kb.half = restored;
        break;
      }
      default:
        break;
    }
  }
}

export function undoLastScoringEvent(
  match: IMatch,
  actorId: string
): { summary: string; undoneEvent: IMatchEvent } {
  if (match.status !== 'Live') {
    throw Object.assign(new Error('Match must be Live to undo scoring updates'), {
      statusCode: 400,
    });
  }

  const idx = findLatestActiveScoringEventIndex(match);
  if (idx === -1) {
    throw Object.assign(new Error('No scoring event available to undo'), {
      statusCode: 400,
    });
  }

  const targetEvent = match.events[idx];
  revertEventEffects(match, targetEvent);
  targetEvent.isUndone = true;

  const summary = `Undid event: ${targetEvent.description}`;
  match.events.push({
    eventType: 'correction',
    teamSide: targetEvent.teamSide,
    description: summary,
    periodLabel: targetEvent.periodLabel,
    timestamp: new Date(),
    recordedBy: new Types.ObjectId(actorId),
  });

  return { summary, undoneEvent: targetEvent };
}

export function correctLatestScoringEvent(
  match: IMatch,
  input: ScoreActionInput,
  actorId: string,
  targetEventId?: string
): { summary: string } {
  if (match.status !== 'Live') {
    throw Object.assign(new Error('Match must be Live to correct scoring events'), {
      statusCode: 400,
    });
  }

  if (['set_players', 'timer_start', 'timer_pause', 'timer_set'].includes(input.action)) {
    throw Object.assign(new Error('Replacement action must be a scoring or phase event'), {
      statusCode: 400,
    });
  }

  const latestIdx = findLatestActiveScoringEventIndex(match);
  if (latestIdx === -1) {
    throw Object.assign(new Error('No scoring event available to correct'), {
      statusCode: 400,
    });
  }

  const latestEvent = match.events[latestIdx];
  if (targetEventId) {
    const exists = match.events.some((ev) => ev._id?.toString() === targetEventId);
    if (!exists) {
      throw Object.assign(new Error('Target match event not found'), { statusCode: 404 });
    }
    if (latestEvent._id?.toString() !== targetEventId) {
      throw Object.assign(
        new Error('Historical events cannot be modified; only the latest active scoring event can be corrected'),
        { statusCode: 400 }
      );
    }
  }

  revertEventEffects(match, latestEvent);
  latestEvent.isUndone = true;

  const applied = applyScoreAction(match, input, actorId);
  const newEvent = match.events[match.events.length - 1];
  if (newEvent) {
    newEvent.description = `${newEvent.description} [Corrected]`;
  }

  return { summary: `Corrected "${latestEvent.description}" → ${applied.summary}` };
}
