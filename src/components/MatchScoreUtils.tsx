import { useEffect, useState } from 'react';
import { Match } from '../types/index.ts';

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useMatchLiveClock(match: Match | null): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!match) return;

    const compute = () => {
      if (match.sport === 'Football') {
        const fb = match.football;
        if (!fb.timerRunning || !fb.timerStartedAt) return fb.elapsedSeconds;
        const delta = Math.max(0, Math.floor((Date.now() - new Date(fb.timerStartedAt).getTime()) / 1000));
        return fb.elapsedSeconds + delta;
      }
      if (match.sport === 'Kabaddi') {
        const kb = match.kabaddi;
        if (!kb.timerRunning || !kb.timerStartedAt) return kb.elapsedSeconds;
        const delta = Math.max(0, Math.floor((Date.now() - new Date(kb.timerStartedAt).getTime()) / 1000));
        return kb.elapsedSeconds + delta;
      }
      return 0;
    };

    setSeconds(compute());
    const running =
      (match.sport === 'Football' && match.football.timerRunning) ||
      (match.sport === 'Kabaddi' && match.kabaddi.timerRunning);

    if (!running) return;
    const interval = setInterval(() => {
      setSeconds(compute());
    }, 1000);

    return () => clearInterval(interval);
  }, [match]);

  return seconds;
}

export function getTeamScoreDisplay(match: Match, side: 'teamA' | 'teamB'): string {
  if (match.sport === 'Cricket') {
    const i1 = match.cricket.innings1;
    const i2 = match.cricket.innings2;
    if (i1.battingTeam === side) {
      return `${i1.runs}/${i1.wickets} (${formatOvers(i1.legalBalls)})`;
    }
    if (match.cricket.currentInnings === 2 || i2.legalBalls > 0 || i2.runs > 0) {
      return `${i2.runs}/${i2.wickets} (${formatOvers(i2.legalBalls)})`;
    }
    return match.status === 'Upcoming' ? 'Scheduled' : 'Yet to bat';
  }

  if (match.sport === 'Football') {
    return String(side === 'teamA' ? match.football.scoreA : match.football.scoreB);
  }

  return String(side === 'teamA' ? match.kabaddi.scoreA : match.kabaddi.scoreB);
}

export function getMatchProgressText(match: Match): string {
  if (match.status === 'Completed' || match.status === 'Abandoned') {
    return match.resultSummary || match.status;
  }
  if (match.status === 'Upcoming') {
    return new Date(match.scheduledAt).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (match.sport === 'Cricket') {
    const inn = match.cricket.currentInnings === 1 ? match.cricket.innings1 : match.cricket.innings2;
    const battingName =
      match.cricket.battingTeam === 'teamA' ? match.teamA.shortName : match.teamB.shortName;
    const targetNote =
      match.cricket.currentInnings === 2 && match.cricket.target
        ? ` · Target ${match.cricket.target}`
        : '';
    return `${battingName} batting · ${formatOvers(inn.legalBalls)}/${match.cricket.oversLimit} ov${targetNote}`;
  }
  if (match.sport === 'Football') {
    return `${match.football.half} · ${Math.floor(match.football.elapsedSeconds / 60)}'`;
  }
  return `${match.kabaddi.half}`;
}
