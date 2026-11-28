import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Edit3, Pause, Play, Radio, RotateCcw, Square } from 'lucide-react';
import {
  formatClock,
  formatOvers,
  useMatchLiveClock,
} from '../../components/MatchScoreUtils.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useMatchSocket } from '../../hooks/useSocket.ts';
import { DashboardLayout } from '../../layouts/DashboardLayout.tsx';
import { matchApi, scoringApi } from '../../services/api.ts';
import { Match } from '../../types/index.ts';

export function ScorerDashboard() {
  const { showToast, confirmAction } = useToast();
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [activeMatch, setActiveMatch] = useState<Match | null>(null);
  const [playerInput, setPlayerInput] = useState('');
  const [strikerInput, setStrikerInput] = useState('');
  const [bowlerInput, setBowlerInput] = useState('');
  const [extraRuns, setExtraRuns] = useState<number>(1);
  const [timerMinutes, setTimerMinutes] = useState<string>('0');
  const [timerSecondsInput, setTimerSecondsInput] = useState<string>('0');
  const [correctOpen, setCorrectOpen] = useState(false);
  const [correctAction, setCorrectAction] = useState<string>('1');
  const [correctTeamSide, setCorrectTeamSide] = useState<'teamA' | 'teamB'>('teamA');
  const [correctValue, setCorrectValue] = useState<number>(1);
  const [correctPlayer, setCorrectPlayer] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const loadAssignedMatches = useCallback(async () => {
    try {
      const list = await matchApi.list({ scope: 'assigned', limit: 50 });
      setMatches(list);
      if (list.length > 0) {
        setSelectedMatchId((prev) =>
          list.some((m) => m._id === prev) ? prev : list[0]._id
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load assigned matches', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAssignedMatches();
  }, [loadAssignedMatches]);

  useEffect(() => {
    if (!selectedMatchId) {
      setActiveMatch(null);
      return;
    }
    matchApi
      .getById(selectedMatchId)
      .then((m) => {
        setActiveMatch(m);
        setStrikerInput(m.cricket?.striker || '');
        setBowlerInput(m.cricket?.bowler || '');
        const baseSec =
          m.sport === 'Football'
            ? m.football?.elapsedSeconds || 0
            : m.sport === 'Kabaddi'
            ? m.kabaddi?.elapsedSeconds || 0
            : 0;
        setTimerMinutes(String(Math.floor(baseSec / 60)));
        setTimerSecondsInput(String(baseSec % 60));
        setCorrectOpen(false);
        setCorrectAction(m.sport === 'Cricket' ? '1' : m.sport === 'Football' ? 'goal' : 'raid_point');
      })
      .catch(() => setActiveMatch(null));
  }, [selectedMatchId]);

  useMatchSocket(selectedMatchId || undefined, (updated) => {
    setActiveMatch(updated);
    setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
  });

  const liveClockSeconds = useMatchLiveClock(activeMatch);

  const handleStartMatch = async (battingFirst: 'teamA' | 'teamB' = 'teamA') => {
    if (!activeMatch) return;
    setBusy(true);
    try {
      const updated = await matchApi.start(activeMatch._id, { battingFirst });
      setActiveMatch(updated);
      setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      showToast('Match is now Live', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to start match', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteMatch = async (abandon = false) => {
    if (!activeMatch) return;
    const confirmed = await confirmAction({
      title: abandon ? 'Abandon Match' : 'Submit Final Result',
      description: abandon
        ? 'Mark this match as Abandoned? Points will not be awarded.'
        : 'Finalize this match and automatically update the tournament points table?',
      confirmLabel: abandon ? 'Abandon Match' : 'Submit Result',
      destructive: abandon,
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      const updated = await matchApi.complete(activeMatch._id, { abandon });
      setActiveMatch(updated);
      setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      showToast(`Final result recorded: ${updated.resultSummary}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to complete match', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendScoreAction = async (payload: Record<string, unknown>) => {
    if (!activeMatch) return;
    setBusy(true);
    try {
      const updated = await scoringApi.applyAction(activeMatch._id, {
        ...payload,
        playerName: playerInput.trim() || undefined,
      });
      setActiveMatch(updated);
      setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Score update rejected', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetTimerSeconds = async (totalSeconds: number) => {
    if (!activeMatch) return;
    const clamped = Math.max(0, Math.floor(totalSeconds));
    setTimerMinutes(String(Math.floor(clamped / 60)));
    setTimerSecondsInput(String(clamped % 60));
    await sendScoreAction({ action: 'timer_set', elapsedSeconds: clamped });
    showToast(`Clock set to ${formatClock(clamped)}`, 'success');
  };

  const latestActiveEvent = activeMatch
    ? [...activeMatch.events]
        .reverse()
        .find(
          (ev) =>
            !ev.isUndone && !['match_started', 'match_completed', 'correction'].includes(ev.eventType)
        ) || null
    : null;

  const handleUndoLastEvent = async () => {
    if (!activeMatch || !latestActiveEvent) return;
    const ok = await confirmAction({
      title: 'Undo Last Scoring Event',
      description: `Revert "${latestActiveEvent.description}" and restore the previous score?`,
      confirmLabel: 'Undo Event',
      destructive: true,
    });
    if (!ok) return;

    setBusy(true);
    try {
      const updated = await scoringApi.undoLast(activeMatch._id);
      setActiveMatch(updated);
      setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      showToast('Last event undone and score restored', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to undo last event', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCorrectLatestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatch || !latestActiveEvent) return;
    setBusy(true);
    try {
      const updated = await scoringApi.correctLatest(
        activeMatch._id,
        {
          action: correctAction,
          teamSide: activeMatch.sport === 'Cricket' ? undefined : correctTeamSide,
          value: correctValue,
          playerName: correctPlayer.trim() || undefined,
        },
        latestActiveEvent._id
      );
      setActiveMatch(updated);
      setMatches((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      setCorrectOpen(false);
      showToast('Latest scoring event corrected', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to correct event', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Live Scorer Console
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time scoring controls for matches officially assigned to your account.
          </p>
        </div>

        {matches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <Radio className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 font-display font-bold text-base text-slate-900">
              No matches assigned yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ask a tournament organiser to assign you as the official scorer for an upcoming match.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Assigned Match List */}
            <div className="lg:col-span-4 space-y-2.5">
              {matches.map((m) => {
                const selected = m._id === selectedMatchId;
                return (
                  <button
                    key={m._id}
                    type="button"
                    onClick={() => setSelectedMatchId(m._id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all ${
                      selected
                        ? 'bg-blue-50/70 border-blue-600 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-700">{m.sport}</span>
                      <span
                        className={`font-semibold ${
                          m.status === 'Live'
                            ? 'text-emerald-700'
                            : m.status === 'Completed'
                            ? 'text-slate-500'
                            : 'text-orange-600'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="mt-1 font-display font-bold text-sm text-slate-900">
                      {m.teamA.name} vs {m.teamB.name}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {m.tournament?.name} · {m.venue}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Scoring Desk */}
            {activeMatch && (
              <div className="lg:col-span-8 space-y-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500">
                        {activeMatch.tournament?.name} · {activeMatch.sport} · {activeMatch.status}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900">
                        {activeMatch.teamA.name} vs {activeMatch.teamB.name}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/matches/${activeMatch._id}`}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Viewer Screen
                      </Link>
                      {activeMatch.status === 'Upcoming' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStartMatch('teamA')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>
                              Start ({activeMatch.sport === 'Cricket' ? `${activeMatch.teamA.shortName} Bats` : 'Kick Off'})
                            </span>
                          </button>
                          {activeMatch.sport === 'Cricket' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStartMatch('teamB')}
                              className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                            >
                              Start ({activeMatch.teamB.shortName} Bats)
                            </button>
                          )}
                        </>
                      )}

                      {activeMatch.status === 'Live' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCompleteMatch(false)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>End & Submit Result</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCompleteMatch(true)}
                            className="px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                          >
                            Abandon
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* CRICKET CONSOLE */}
                  {activeMatch.sport === 'Cricket' && (
                    <div className="mt-6 space-y-5">
                      {(() => {
                        const c = activeMatch.cricket;
                        const inn = c.currentInnings === 1 ? c.innings1 : c.innings2;
                        const batTeam =
                          c.battingTeam === 'teamA' ? activeMatch.teamA : activeMatch.teamB;
                        return (
                          <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="text-xs text-orange-400 font-semibold">
                                Innings {c.currentInnings} · {batTeam.name} Batting
                              </div>
                              <div className="font-score text-3xl font-extrabold mt-1">
                                {inn.runs}/{inn.wickets}{' '}
                                <span className="text-base font-medium text-slate-300">
                                  ({formatOvers(inn.legalBalls)} / {c.oversLimit} ov)
                                </span>
                              </div>
                            </div>
                            {c.target && (
                              <div className="text-right">
                                <div className="text-xs text-slate-400">Target</div>
                                <div className="font-score text-2xl font-bold text-blue-300">
                                  {c.target}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {activeMatch.status === 'Live' && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="text"
                              value={playerInput}
                              onChange={(e) => setPlayerInput(e.target.value)}
                              placeholder="Batter/Bowler name for event note"
                              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                            />
                            <input
                              type="text"
                              value={strikerInput}
                              onChange={(e) => setStrikerInput(e.target.value)}
                              placeholder="Active Striker"
                              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                            />
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={bowlerInput}
                                onChange={(e) => setBowlerInput(e.target.value)}
                                placeholder="Active Bowler"
                                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  sendScoreAction({
                                    action: 'set_players',
                                    striker: strikerInput,
                                    bowler: bowlerInput,
                                  })
                                }
                                className="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold shrink-0"
                              >
                                Save
                              </button>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs font-semibold text-slate-500 mb-2">
                              Legal Deliveries & Runs
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                              {['0', '1', '2', '3', '4', '6'].map((run) => (
                                <button
                                  key={run}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => sendScoreAction({ action: run })}
                                  className={`py-3 rounded-xl font-score font-bold text-base border transition-colors ${
                                    run === '4' || run === '6'
                                      ? 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500'
                                      : 'bg-slate-50 hover:bg-blue-50 text-slate-900 border-slate-200'
                                  }`}
                                >
                                  {run}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-semibold text-slate-500">
                                Wickets, Extras & Innings
                              </div>
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="text-slate-500 font-medium">Extra runs:</span>
                                {[1, 2, 3, 4, 5, 7].map((val) => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() => setExtraRuns(val)}
                                    className={`w-7 h-7 rounded-lg font-score font-bold border transition-colors ${
                                      extraRuns === val
                                        ? 'bg-blue-700 text-white border-blue-700'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {val}
                                  </button>
                                ))}
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  aria-label="Custom extra runs"
                                  value={extraRuns}
                                  onChange={(e) =>
                                    setExtraRuns(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                                  }
                                  className="w-14 px-2 py-1 text-xs font-score bg-slate-50 border border-slate-200 rounded-lg text-center"
                                />
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'wicket' })}
                                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                              >
                                Wicket (+1 Wkt)
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'wide', value: extraRuns })}
                                className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold"
                              >
                                Wide (+{extraRuns})
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'no_ball', value: extraRuns })}
                                className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold"
                              >
                                No-ball (+{extraRuns})
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  sendScoreAction({ action: 'bye', value: Math.min(6, extraRuns) })
                                }
                                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                              >
                                Bye (+{Math.min(6, extraRuns)})
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  sendScoreAction({
                                    action: 'leg_bye',
                                    value: Math.min(6, extraRuns),
                                  })
                                }
                                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                              >
                                Leg Bye (+{Math.min(6, extraRuns)})
                              </button>
                              {activeMatch.cricket.currentInnings === 1 && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => sendScoreAction({ action: 'switch_innings' })}
                                  className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold ml-auto"
                                >
                                  Switch to 2nd Innings
                                </button>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* FOOTBALL CONSOLE */}
                  {activeMatch.sport === 'Football' && (
                    <div className="mt-6 space-y-5">
                      <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="font-score text-3xl font-extrabold">
                          {activeMatch.teamA.shortName} {activeMatch.football.scoreA} —{' '}
                          {activeMatch.football.scoreB} {activeMatch.teamB.shortName}
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-orange-400 font-semibold">
                            {activeMatch.football.half}
                          </div>
                          <div className="font-score text-2xl font-bold">
                            {formatClock(liveClockSeconds)}
                          </div>
                        </div>
                      </div>

                      {activeMatch.status === 'Live' && (
                        <>
                          <div className="flex flex-wrap items-center gap-2.5">
                            {activeMatch.football.timerRunning ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'timer_pause' })}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold"
                              >
                                <Pause className="w-3.5 h-3.5" />
                                <span>Pause Clock</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'timer_start' })}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Resume Clock</span>
                              </button>
                            )}

                            {(['1st Half', 'Half-Time', '2nd Half', 'Extra Time', 'Full-Time'] as const).map(
                              (h) => (
                                <button
                                  key={h}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => sendScoreAction({ action: 'half_change', half: h })}
                                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                                    activeMatch.football.half === h
                                      ? 'bg-blue-700 text-white border-blue-700'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {h}
                                </button>
                              )
                            )}
                          </div>

                          {/* Manual Football Clock Adjustment */}
                          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <Clock className="w-3.5 h-3.5 text-blue-700" />
                              Adjust Clock:
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSetTimerSeconds(Math.max(0, liveClockSeconds - 60))}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-score font-semibold hover:bg-slate-100"
                            >
                              -1m
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSetTimerSeconds(liveClockSeconds + 60)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-score font-semibold hover:bg-slate-100"
                            >
                              +1m
                            </button>
                            <div className="flex items-center gap-1 ml-auto">
                              <input
                                type="number"
                                min={0}
                                max={120}
                                aria-label="Minutes"
                                value={timerMinutes}
                                onChange={(e) => setTimerMinutes(e.target.value)}
                                className="w-14 px-2 py-1 text-xs font-score bg-white border border-slate-200 rounded-lg text-center"
                              />
                              <span className="text-xs font-bold text-slate-400">:</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                aria-label="Seconds"
                                value={timerSecondsInput}
                                onChange={(e) => setTimerSecondsInput(e.target.value)}
                                className="w-14 px-2 py-1 text-xs font-score bg-white border border-slate-200 rounded-lg text-center"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleSetTimerSeconds(
                                    (Math.max(0, Number(timerMinutes) || 0) * 60) +
                                      Math.max(0, Math.min(59, Number(timerSecondsInput) || 0))
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
                              >
                                Set Clock
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={playerInput}
                            onChange={(e) => setPlayerInput(e.target.value)}
                            placeholder="Player name (optional for Goal / Card / Sub)"
                            className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {(['teamA', 'teamB'] as const).map((side) => {
                              const team = side === 'teamA' ? activeMatch.teamA : activeMatch.teamB;
                              return (
                                <div
                                  key={side}
                                  className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                                >
                                  <div className="font-display font-bold text-sm text-slate-900">
                                    {team.name}
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'goal', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                    >
                                      +1 Goal
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'substitution', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                                    >
                                      Substitution
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'yellow_card', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold"
                                    >
                                      Yellow Card
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'red_card', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                                    >
                                      Red Card
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* KABADDI CONSOLE */}
                  {activeMatch.sport === 'Kabaddi' && (
                    <div className="mt-6 space-y-5">
                      <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="font-score text-3xl font-extrabold">
                          {activeMatch.teamA.shortName} {activeMatch.kabaddi.scoreA} —{' '}
                          {activeMatch.kabaddi.scoreB} {activeMatch.teamB.shortName}
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-orange-400 font-semibold">
                            {activeMatch.kabaddi.half}
                          </div>
                          <div className="font-score text-2xl font-bold">
                            {formatClock(liveClockSeconds)}
                          </div>
                        </div>
                      </div>

                      {activeMatch.status === 'Live' && (
                        <>
                          <div className="flex flex-wrap items-center gap-2.5">
                            {activeMatch.kabaddi.timerRunning ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'timer_pause' })}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold"
                              >
                                <Square className="w-3.5 h-3.5" />
                                <span>Pause Timer</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => sendScoreAction({ action: 'timer_start' })}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Start Timer</span>
                              </button>
                            )}

                            {(['1st Half', 'Half-Time', '2nd Half', 'Full-Time'] as const).map(
                              (h) => (
                                <button
                                  key={h}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => sendScoreAction({ action: 'half_change', half: h })}
                                  className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                                    activeMatch.kabaddi.half === h
                                      ? 'bg-blue-700 text-white border-blue-700'
                                      : 'bg-white text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {h}
                                </button>
                              )
                            )}
                          </div>

                          {/* Manual Kabaddi Timer Adjustment */}
                          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <Clock className="w-3.5 h-3.5 text-blue-700" />
                              Adjust Timer:
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSetTimerSeconds(Math.max(0, liveClockSeconds - 60))}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-score font-semibold hover:bg-slate-100"
                            >
                              -1m
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSetTimerSeconds(liveClockSeconds + 60)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-score font-semibold hover:bg-slate-100"
                            >
                              +1m
                            </button>
                            <div className="flex items-center gap-1 ml-auto">
                              <input
                                type="number"
                                min={0}
                                max={60}
                                aria-label="Minutes"
                                value={timerMinutes}
                                onChange={(e) => setTimerMinutes(e.target.value)}
                                className="w-14 px-2 py-1 text-xs font-score bg-white border border-slate-200 rounded-lg text-center"
                              />
                              <span className="text-xs font-bold text-slate-400">:</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                aria-label="Seconds"
                                value={timerSecondsInput}
                                onChange={(e) => setTimerSecondsInput(e.target.value)}
                                className="w-14 px-2 py-1 text-xs font-score bg-white border border-slate-200 rounded-lg text-center"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleSetTimerSeconds(
                                    (Math.max(0, Number(timerMinutes) || 0) * 60) +
                                      Math.max(0, Math.min(59, Number(timerSecondsInput) || 0))
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
                              >
                                Set Timer
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={playerInput}
                            onChange={(e) => setPlayerInput(e.target.value)}
                            placeholder="Raider / Defender name (optional)"
                            className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {(['teamA', 'teamB'] as const).map((side) => {
                              const team = side === 'teamA' ? activeMatch.teamA : activeMatch.teamB;
                              return (
                                <div
                                  key={side}
                                  className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                                >
                                  <div className="font-display font-bold text-sm text-slate-900">
                                    {team.name}
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({
                                          action: 'raid_point',
                                          teamSide: side,
                                          value: 1,
                                        })
                                      }
                                      className="py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                                    >
                                      Raid +1
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({
                                          action: 'raid_point',
                                          teamSide: side,
                                          value: 3,
                                        })
                                      }
                                      className="py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold"
                                    >
                                      Super Raid +3
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({
                                          action: 'tackle_point',
                                          teamSide: side,
                                          value: 1,
                                        })
                                      }
                                      className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                    >
                                      Tackle +1
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({
                                          action: 'tackle_point',
                                          teamSide: side,
                                          value: 2,
                                        })
                                      }
                                      className="py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                                    >
                                      Super Tackle +2
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'all_out', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                                    >
                                      All-Out +2
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        sendScoreAction({ action: 'bonus_point', teamSide: side })
                                      }
                                      className="py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold"
                                    >
                                      Bonus +1
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Recent Scored Events + Undo / Latest Correction */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-slate-900">
                      Recent Match Events
                    </h3>
                    {activeMatch.status === 'Live' && latestActiveEvent && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setCorrectOpen((v) => !v);
                            setCorrectPlayer(latestActiveEvent.playerName || '');
                            setCorrectValue(latestActiveEvent.value || 1);
                            if (latestActiveEvent.teamSide) {
                              setCorrectTeamSide(latestActiveEvent.teamSide);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-semibold"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{correctOpen ? 'Cancel Edit' : 'Correct Latest'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleUndoLastEvent}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Undo Last Event</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {correctOpen && activeMatch.status === 'Live' && latestActiveEvent && (
                    <form
                      onSubmit={handleCorrectLatestSubmit}
                      className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 space-y-3"
                    >
                      <div className="text-xs font-semibold text-blue-950">
                        Replacing latest event: <span className="font-normal">{latestActiveEvent.description}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          value={correctAction}
                          onChange={(e) => setCorrectAction(e.target.value)}
                          className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {activeMatch.sport === 'Cricket' ? (
                            <>
                              <option value="0">0 Runs</option>
                              <option value="1">1 Run</option>
                              <option value="2">2 Runs</option>
                              <option value="3">3 Runs</option>
                              <option value="4">FOUR (4)</option>
                              <option value="6">SIX (6)</option>
                              <option value="wicket">Wicket</option>
                              <option value="wide">Wide (use value)</option>
                              <option value="no_ball">No-ball (use value)</option>
                              <option value="bye">Bye (use value)</option>
                              <option value="leg_bye">Leg Bye (use value)</option>
                            </>
                          ) : activeMatch.sport === 'Football' ? (
                            <>
                              <option value="goal">Goal</option>
                              <option value="yellow_card">Yellow Card</option>
                              <option value="red_card">Red Card</option>
                              <option value="substitution">Substitution</option>
                            </>
                          ) : (
                            <>
                              <option value="raid_point">Raid Point</option>
                              <option value="tackle_point">Tackle Point</option>
                              <option value="all_out">All-Out (+2)</option>
                              <option value="bonus_point">Bonus (+1)</option>
                            </>
                          )}
                        </select>

                        {activeMatch.sport !== 'Cricket' ? (
                          <select
                            value={correctTeamSide}
                            onChange={(e) =>
                              setCorrectTeamSide(e.target.value as 'teamA' | 'teamB')
                            }
                            className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="teamA">{activeMatch.teamA.name}</option>
                            <option value="teamB">{activeMatch.teamB.name}</option>
                          </select>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={correctValue}
                            onChange={(e) => setCorrectValue(Number(e.target.value) || 1)}
                            placeholder="Extra runs (if extra)"
                            className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg font-score"
                          />
                        )}

                        <div className="flex gap-2">
                          {activeMatch.sport === 'Kabaddi' && (
                            <input
                              type="number"
                              min={1}
                              max={7}
                              value={correctValue}
                              onChange={(e) => setCorrectValue(Number(e.target.value) || 1)}
                              className="w-16 px-2 py-2 text-xs bg-white border border-slate-200 rounded-lg font-score"
                            />
                          )}
                          <input
                            type="text"
                            value={correctPlayer}
                            onChange={(e) => setCorrectPlayer(e.target.value)}
                            placeholder="Player name"
                            className="flex-1 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shrink-0"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {activeMatch.events.length === 0 ? (
                    <p className="text-xs text-slate-500">No scoring events logged yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {[...activeMatch.events]
                        .slice(-15)
                        .reverse()
                        .map((ev, i) => (
                          <div
                            key={ev._id || i}
                            className={`flex items-center justify-between text-xs p-2.5 rounded-xl border ${
                              ev.isUndone
                                ? 'bg-slate-50/50 border-slate-100 text-slate-400 line-through'
                                : ev.eventType === 'correction'
                                ? 'bg-amber-50/70 border-amber-200/70 text-amber-900'
                                : 'bg-slate-50 border-slate-100 text-slate-900'
                            }`}
                          >
                            <span className="font-medium">
                              {ev.description}
                              {ev.isUndone ? ' (Undone)' : ''}
                            </span>
                            <span className="font-score text-slate-500 shrink-0 ml-2">
                              {ev.periodLabel || ''}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
