import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, MapPin, Radio, Users } from 'lucide-react';
import { SPORT_IMAGES } from '../assets/sportImages.ts';
import {
  formatClock,
  formatOvers,
  useMatchLiveClock,
} from '../components/MatchScoreUtils.tsx';
import { TeamEmblem } from '../components/TeamEmblem.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useMatchSocket } from '../hooks/useSocket.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { matchApi } from '../services/api.ts';
import { Match } from '../types/index.ts';

export function MatchCenterPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [match, setMatch] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    matchApi
      .getById(id)
      .then(setMatch)
      .catch(() => setMatch(null))
      .finally(() => setLoading(false));
  }, [id]);

  const { connected } = useMatchSocket(
    id,
    (updated) => {
      setMatch(updated);
    },
    () => {
      setMatch(null);
    }
  );

  const liveClockSeconds = useMatchLiveClock(match);

  const renderCricketBoard = (m: Match) => {
    const c = m.cricket;
    const activeInn = c.currentInnings === 1 ? c.innings1 : c.innings2;
    const crr =
      activeInn.legalBalls > 0 ? ((activeInn.runs / activeInn.legalBalls) * 6).toFixed(2) : '0.00';
    const maxBalls = c.oversLimit * 6;
    const remainingBalls = Math.max(0, maxBalls - activeInn.legalBalls);
    const runsNeeded = c.target ? Math.max(0, c.target - activeInn.runs) : null;
    const rrr =
      runsNeeded !== null && remainingBalls > 0
        ? ((runsNeeded / remainingBalls) * 6).toFixed(2)
        : null;

    const inn1Team = c.innings1.battingTeam === 'teamA' ? m.teamA : m.teamB;
    const inn2Team = c.innings2.battingTeam === 'teamA' ? m.teamA : m.teamB;

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1st Innings Card */}
          <div
            className={`rounded-2xl border p-4 ${
              c.currentInnings === 1 && m.status === 'Live'
                ? 'border-orange-300 bg-orange-50/40'
                : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>1st Innings</span>
              <span>{c.currentInnings === 1 ? 'Batting' : 'Completed'}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900">
                {inn1Team.name}
              </span>
              <span className="font-score text-2xl font-bold text-slate-900">
                {c.innings1.runs}/{c.innings1.wickets}{' '}
                <span className="text-sm font-medium text-slate-500">
                  ({formatOvers(c.innings1.legalBalls)} ov)
                </span>
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-score">
              Extras: W {c.innings1.wides} · NB {c.innings1.noBalls} · B {c.innings1.byes} · LB{' '}
              {c.innings1.legByes}
            </div>
          </div>

          {/* 2nd Innings Card */}
          <div
            className={`rounded-2xl border p-4 ${
              c.currentInnings === 2 && m.status === 'Live'
                ? 'border-blue-300 bg-blue-50/40'
                : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>2nd Innings</span>
              <span>
                {c.target ? `Target: ${c.target}` : c.currentInnings === 2 ? 'Chasing' : 'Yet to bat'}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900">
                {inn2Team.name}
              </span>
              <span className="font-score text-2xl font-bold text-slate-900">
                {c.innings2.runs}/{c.innings2.wickets}{' '}
                <span className="text-sm font-medium text-slate-500">
                  ({formatOvers(c.innings2.legalBalls)} ov)
                </span>
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-score">
              Extras: W {c.innings2.wides} · NB {c.innings2.noBalls} · B {c.innings2.byes} · LB{' '}
              {c.innings2.legByes}
            </div>
          </div>
        </div>

        {/* Live Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Overs Limit</div>
            <div className="font-score text-base font-bold text-slate-900 mt-0.5">
              {formatOvers(activeInn.legalBalls)} / {c.oversLimit}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Current Run Rate</div>
            <div className="font-score text-base font-bold text-blue-700 mt-0.5">{crr}</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Required Run Rate</div>
            <div className="font-score text-base font-bold text-orange-600 mt-0.5">
              {rrr || '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Active Players</div>
            <div className="text-xs font-semibold text-slate-800 mt-1 truncate">
              {c.striker || 'Striker TBD'} · {c.bowler || 'Bowler TBD'}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderFootballBoard = (m: Match) => {
    const fb = m.football;
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Match Clock</div>
          <div className="font-score text-xl font-bold text-slate-900 mt-0.5">
            {formatClock(liveClockSeconds)}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Half</div>
          <div className="font-display text-sm font-bold text-blue-700 mt-1">{fb.half}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">{m.teamA.shortName} Discipline</div>
          <div className="font-score text-sm font-semibold text-slate-900 mt-1">
            {fb.yellowCardsA} YC · {fb.redCardsA} RC
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">{m.teamB.shortName} Discipline</div>
          <div className="font-score text-sm font-semibold text-slate-900 mt-1">
            {fb.yellowCardsB} YC · {fb.redCardsB} RC
          </div>
        </div>
      </div>
    );
  };

  const renderKabaddiBoard = (m: Match) => {
    const kb = m.kabaddi;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500">Mat Timer</div>
            <div className="font-score text-xl font-bold text-slate-900 mt-0.5">
              {formatClock(liveClockSeconds)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500">Current Half</div>
            <div className="font-display text-sm font-bold text-blue-700 mt-1">{kb.half}</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500">Raid Points</div>
            <div className="font-score text-sm font-bold text-slate-900 mt-1">
              {kb.raidPointsA} — {kb.raidPointsB}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500">Tackle Points</div>
            <div className="font-score text-sm font-bold text-slate-900 mt-1">
              {kb.tacklePointsA} — {kb.tacklePointsB}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs flex justify-between">
            <span className="text-slate-500">All-Out Points</span>
            <span className="font-score font-bold text-slate-900">
              {kb.allOutPointsA} — {kb.allOutPointsB}
            </span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs flex justify-between">
            <span className="text-slate-500">Bonus Points</span>
            <span className="font-score font-bold text-slate-900">
              {kb.bonusPointsA} — {kb.bonusPointsB}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Live Scores</span>
          </Link>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Radio className={`w-3.5 h-3.5 ${connected ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>{connected ? 'Real-time Socket Connected' : 'Connecting...'}</span>
            </span>
            {match && user && (user.id === match.scorer?._id || user.role === 'admin') && (
              <Link
                to="/dashboard/scorer"
                className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold"
              >
                Open Scorer Console
              </Link>
            )}
          </div>
        </div>

        {loading ? (
          <div className="h-72 bg-white rounded-3xl border border-slate-200 animate-pulse" />
        ) : !match ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <h1 className="font-display font-bold text-lg text-slate-900">Match not found</h1>
          </div>
        ) : (
          <>
            {/* Hero Scoreboard */}
            <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white border border-slate-200">
              <img
                src={SPORT_IMAGES[match.sport]}
                alt={match.sport}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-25"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-900/90 to-blue-950/85" />

              <div className="relative z-10 p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    {match.status === 'Live' ? (
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        LIVE
                      </span>
                    ) : (
                      <span className="font-bold text-orange-400">{match.status.toUpperCase()}</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{match.tournament?.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{match.sport}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-orange-400" />
                      {match.venue}
                    </span>
                    <span className="inline-flex items-center gap-1 font-score">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(match.scheduledAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="my-7 grid grid-cols-1 md:grid-cols-11 items-center gap-5">
                  <div className="md:col-span-5 flex items-center gap-4">
                    <TeamEmblem
                      name={match.teamA.name}
                      shortName={match.teamA.shortName}
                      primaryColor={match.teamA.primaryColor}
                      logoUrl={match.teamA.logoUrl}
                      size="lg"
                    />
                    <div>
                      <Link
                        to={`/teams/${match.teamA._id}`}
                        className="font-display text-xl font-bold text-white hover:text-orange-300"
                      >
                        {match.teamA.name}
                      </Link>
                      <div className="font-score text-3xl font-extrabold text-orange-400 mt-1">
                        {match.sport === 'Cricket'
                          ? match.cricket.innings1.battingTeam === 'teamA'
                            ? `${match.cricket.innings1.runs}/${match.cricket.innings1.wickets}`
                            : `${match.cricket.innings2.runs}/${match.cricket.innings2.wickets}`
                          : match.sport === 'Football'
                          ? match.football.scoreA
                          : match.kabaddi.scoreA}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-1 text-center font-display text-xs font-bold tracking-widest text-slate-400">
                    VS
                  </div>

                  <div className="md:col-span-5 flex items-center md:justify-end gap-4">
                    <div className="md:text-right order-2 md:order-1">
                      <Link
                        to={`/teams/${match.teamB._id}`}
                        className="font-display text-xl font-bold text-white hover:text-blue-300"
                      >
                        {match.teamB.name}
                      </Link>
                      <div className="font-score text-3xl font-extrabold text-blue-300 mt-1">
                        {match.sport === 'Cricket'
                          ? match.cricket.innings1.battingTeam === 'teamB'
                            ? `${match.cricket.innings1.runs}/${match.cricket.innings1.wickets}`
                            : `${match.cricket.innings2.runs}/${match.cricket.innings2.wickets}`
                          : match.sport === 'Football'
                          ? match.football.scoreB
                          : match.kabaddi.scoreB}
                      </div>
                    </div>
                    <div className="order-1 md:order-2">
                      <TeamEmblem
                        name={match.teamB.name}
                        shortName={match.teamB.shortName}
                        primaryColor={match.teamB.primaryColor}
                        logoUrl={match.teamB.logoUrl}
                        size="lg"
                      />
                    </div>
                  </div>
                </div>

                {match.resultSummary && (
                  <div className="pt-4 border-t border-white/15 text-sm font-semibold text-emerald-300">
                    {match.resultSummary}
                  </div>
                )}
              </div>
            </div>

            {/* Sport-Specific Live Scorecard */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="font-display font-bold text-base text-slate-900 mb-4">
                Live Scorecard Breakdown
              </h2>
              {match.sport === 'Cricket' && renderCricketBoard(match)}
              {match.sport === 'Football' && renderFootballBoard(match)}
              {match.sport === 'Kabaddi' && renderKabaddiBoard(match)}
            </div>

            {/* Timeline & Squads */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
                <h2 className="font-display font-bold text-base text-slate-900 mb-4">
                  Live Match Events ({match.events.length})
                </h2>
                {match.events.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Commentary and scoring events will stream here live once play starts.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {[...match.events].reverse().map((ev, idx) => (
                      <div
                        key={ev._id || idx}
                        className={`flex items-start justify-between gap-4 p-3 rounded-xl border ${
                          ev.isUndone
                            ? 'bg-slate-50/50 border-slate-100 opacity-55'
                            : ev.eventType === 'correction'
                            ? 'bg-amber-50/60 border-amber-200'
                            : 'bg-slate-50 border-slate-100'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-medium ${
                              ev.isUndone
                                ? 'line-through text-slate-400'
                                : ev.eventType === 'correction'
                                ? 'text-amber-900'
                                : 'text-slate-900'
                            }`}
                          >
                            {ev.description}
                          </div>
                          {ev.isUndone && (
                            <span className="inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Undone
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-score text-slate-500 shrink-0">
                          {ev.periodLabel || new Date(ev.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-slate-900">Squads</h2>
                  <Users className="w-4 h-4 text-slate-400" />
                </div>

                {[match.teamA, match.teamB].map((team) => (
                  <div key={team._id} className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                      <span>{team.name}</span>
                      <span className="text-slate-500 font-normal">Capt: {team.captainName}</span>
                    </div>
                    {team.players?.length ? (
                      <div className="flex flex-wrap gap-1.5 text-xs text-slate-600">
                        {team.players.map((p, idx) => (
                          <span key={p._id || idx} className="bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                            {p.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">Roster not listed</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
