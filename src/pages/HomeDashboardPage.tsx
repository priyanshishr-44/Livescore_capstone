import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  Radio,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { SPORT_IMAGES, STADIUM_BANNER_IMAGE } from '../assets/sportImages.ts';
import {
  formatClock,
  getMatchProgressText,
  getTeamScoreDisplay,
  useMatchLiveClock,
} from '../components/MatchScoreUtils.tsx';
import { TeamEmblem } from '../components/TeamEmblem.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useDashboardSocket } from '../hooks/useSocket.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { matchApi, statsApi, tournamentApi } from '../services/api.ts';
import { Match, SportType, StandingRow, Tournament } from '../types/index.ts';

export function HomeDashboardPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSport = (searchParams.get('sport') as SportType) || 'All';
  const [selectedSport, setSelectedSport] = useState<'All' | SportType>(
    ['Cricket', 'Football', 'Kabaddi'].includes(initialSport) ? initialSport : 'All'
  );
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');

  const [matches, setMatches] = useState<Match[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [selectedFeaturedId, setSelectedFeaturedId] = useState<string>('');
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [topTeams, setTopTeams] = useState<
    Array<{
      teamId: string;
      teamName: string;
      shortName: string;
      primaryColor: string;
      sport?: string;
      tournamentName?: string;
      played: number;
      won: number;
      points: number;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(async () => {
    try {
      const [matchList, tournamentList, topList] = await Promise.all([
        matchApi.list({
          sport: selectedSport,
          search: searchQuery || undefined,
          limit: 50,
        }),
        tournamentApi.list({
          sport: selectedSport,
          search: searchQuery || undefined,
        }),
        statsApi.getTopTeams(5),
      ]);

      const safeMatches = Array.isArray(matchList) ? matchList : [];
      const safeTournaments = Array.isArray(tournamentList) ? tournamentList : [];
      const safeTop = Array.isArray(topList) ? topList : [];

      setMatches(safeMatches);
      setTournaments(safeTournaments);
      setTopTeams(safeTop);

      if (safeTournaments.length > 0) {
        setSelectedTournamentId((prev) =>
          safeTournaments.some((t) => t._id === prev) ? prev : safeTournaments[0]._id
        );
      } else {
        setSelectedTournamentId('');
        setStandings([]);
      }
    } catch {
      // Handled by empty UI states
    } finally {
      setLoading(false);
    }
  }, [selectedSport, searchQuery]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (!selectedTournamentId) return;
    statsApi
      .getStandings(selectedTournamentId)
      .then(setStandings)
      .catch(() => setStandings([]));
  }, [selectedTournamentId]);

  useDashboardSocket(
    (updatedMatch) => {
      setMatches((prev) => {
        const idx = prev.findIndex((m) => m._id === updatedMatch._id);
        if (idx === -1) return [updatedMatch, ...prev];
        const next = [...prev];
        next[idx] = updatedMatch;
        return next;
      });
      if (updatedMatch.status === 'Completed' && selectedTournamentId) {
        statsApi
          .getStandings(selectedTournamentId)
          .then(setStandings)
          .catch(() => {});
        statsApi.getTopTeams(5).then(setTopTeams).catch(() => {});
      }
    },
    undefined,
    (deletedMatchId) => {
      setMatches((prev) => prev.filter((m) => m._id !== deletedMatchId));
      if (selectedTournamentId) {
        statsApi
          .getStandings(selectedTournamentId)
          .then(setStandings)
          .catch(() => {});
        statsApi.getTopTeams(5).then(setTopTeams).catch(() => {});
      }
    },
    (updatedTournament) => {
      setTournaments((prev) =>
        prev.map((t) => (t._id === updatedTournament._id ? { ...t, ...updatedTournament } : t))
      );
    }
  );

  const handleSportSelect = (sport: 'All' | SportType) => {
    setSelectedSport(sport);
    const nextParams = new URLSearchParams(searchParams);
    if (sport === 'All') nextParams.delete('sport');
    else nextParams.set('sport', sport);
    setSearchParams(nextParams, { replace: true });
  };

  const safeMatches = useMemo(() => (Array.isArray(matches) ? matches : []), [matches]);
  const liveMatches = useMemo(
    () => safeMatches.filter((m) => m.status === 'Live'),
    [safeMatches]
  );

  const featuredMatch = useMemo(() => {
    if (selectedFeaturedId) {
      const explicit = safeMatches.find((m) => m._id === selectedFeaturedId);
      if (explicit) return explicit;
    }
    const live =
      liveMatches.find((m) => m.isFeatured) ||
      liveMatches[0];
    if (live) return live;
    return (
      safeMatches.find((m) => m.isFeatured) ||
      safeMatches.find((m) => m.status === 'Upcoming') ||
      safeMatches[0] ||
      null
    );
  }, [safeMatches, liveMatches, selectedFeaturedId]);

  const featuredClockSeconds = useMatchLiveClock(featuredMatch);

  const nextMatches = useMemo(
    () => safeMatches.filter((m) => m.status === 'Upcoming').slice(0, 6),
    [safeMatches]
  );

  const recentResults = useMemo(
    () => safeMatches.filter((m) => m.status === 'Completed').slice(0, 4),
    [safeMatches]
  );

  const sportMetrics = useMemo(
    () => ({
      Cricket: {
        total: safeMatches.filter((m) => m.sport === 'Cricket').length,
        live: liveMatches.filter((m) => m.sport === 'Cricket').length,
      },
      Football: {
        total: safeMatches.filter((m) => m.sport === 'Football').length,
        live: liveMatches.filter((m) => m.sport === 'Football').length,
      },
      Kabaddi: {
        total: safeMatches.filter((m) => m.sport === 'Kabaddi').length,
        live: liveMatches.filter((m) => m.sport === 'Kabaddi').length,
      },
    }),
    [safeMatches, liveMatches]
  );

  return (
    <DashboardLayout
      selectedSport={selectedSport}
      onSelectSport={handleSportSelect}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Center Column: Featured Match + Other Games + Next Matches */}
        <div className="xl:col-span-8 space-y-6">
          {/* Featured Match */}
          <section aria-label="Featured Match">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-extrabold text-lg sm:text-xl text-slate-900">
                  Featured Match
                </h1>
                {liveMatches.length > 0 && (
                  <span className="text-xs font-score font-semibold text-emerald-700">
                    · {liveMatches.length} Live Now
                  </span>
                )}
              </div>

              {liveMatches.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {liveMatches.slice(0, 4).map((lm) => {
                    const active = featuredMatch?._id === lm._id;
                    return (
                      <button
                        key={lm._id}
                        type="button"
                        onClick={() => setSelectedFeaturedId(lm._id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lm.teamA.shortName} vs {lm.teamB.shortName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {loading ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-6 h-72 animate-pulse" />
            ) : featuredMatch ? (
              <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white shadow-sm border border-slate-200/70">
                <img
                  src={SPORT_IMAGES[featuredMatch.sport] || STADIUM_BANNER_IMAGE}
                  alt={`${featuredMatch.sport} match arena`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-40"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-blue-950/65" />

                <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between min-h-[276px]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-200">
                      {featuredMatch.status === 'Live' ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          LIVE NOW
                        </span>
                      ) : (
                        <span className="font-semibold text-orange-400">
                          {featuredMatch.status.toUpperCase()}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-white">{featuredMatch.tournament?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{featuredMatch.sport}</span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-300">
                      {featuredMatch.status === 'Live' &&
                        (featuredMatch.sport === 'Football' || featuredMatch.sport === 'Kabaddi') && (
                          <span className="font-score font-bold text-orange-300 tabular-nums">
                            {formatClock(featuredClockSeconds)}
                          </span>
                        )}
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-orange-400" />
                        <span>{featuredMatch.venue}</span>
                      </span>
                    </div>
                  </div>

                  {/* Teams & Scoreboard */}
                  <div className="my-6 grid grid-cols-1 sm:grid-cols-11 items-center gap-4">
                    <div className="sm:col-span-5 flex items-center gap-3.5">
                      <TeamEmblem
                        name={featuredMatch.teamA.name}
                        shortName={featuredMatch.teamA.shortName}
                        primaryColor={featuredMatch.teamA.primaryColor}
                        logoUrl={featuredMatch.teamA.logoUrl}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-lg sm:text-xl text-white truncate">
                          {featuredMatch.teamA.name}
                        </div>
                        <div className="font-score text-2xl sm:text-3xl font-bold text-orange-400 mt-0.5 tabular-nums">
                          {getTeamScoreDisplay(featuredMatch, 'teamA')}
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-1 text-center font-display text-xs font-bold tracking-widest text-slate-400 uppercase">
                      VS
                    </div>

                    <div className="sm:col-span-5 flex items-center sm:justify-end gap-3.5">
                      <div className="min-w-0 sm:text-right order-2 sm:order-1">
                        <div className="font-display font-bold text-lg sm:text-xl text-white truncate">
                          {featuredMatch.teamB.name}
                        </div>
                        <div className="font-score text-2xl sm:text-3xl font-bold text-blue-300 mt-0.5 tabular-nums">
                          {getTeamScoreDisplay(featuredMatch, 'teamB')}
                        </div>
                      </div>
                      <div className="order-1 sm:order-2">
                        <TeamEmblem
                          name={featuredMatch.teamB.name}
                          shortName={featuredMatch.teamB.shortName}
                          primaryColor={featuredMatch.teamB.primaryColor}
                          logoUrl={featuredMatch.teamB.logoUrl}
                          size="lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Progress & CTA */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/15">
                    <div className="text-sm text-slate-200 font-medium">
                      {getMatchProgressText(featuredMatch)}
                    </div>
                    <Link
                      to={`/matches/${featuredMatch._id}`}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open Match Center</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              /* Clean Empty State when DB has no matches yet */
              <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white border border-slate-200/70">
                <img
                  src={STADIUM_BANNER_IMAGE}
                  alt="Local tournament stadium"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-900/80 to-blue-950/75" />
                <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="max-w-xl">
                    <div className="text-xs font-semibold text-orange-400 tracking-wide uppercase">
                      LiveScore Tournament Platform
                    </div>
                    <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
                      Every Match. Every Moment. Live.
                    </h2>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                      No matches are scheduled in the database yet. Register as an Organiser to create your first tournament, add teams, and launch real-time scoring.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 shrink-0">
                    {user ? (
                      <Link
                        to={
                          user.role === 'organiser'
                            ? '/dashboard/organiser'
                            : user.role === 'admin'
                            ? '/dashboard/admin'
                            : '/series'
                        }
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        <span>
                          {user.role === 'organiser' ? 'Create Tournament' : 'Explore Tournaments'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    ) : (
                      <Link
                        to="/auth"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        <span>Get Started</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Other Games Cards with Sports Images */}
          <section aria-label="Other Games">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">Other Games</h2>
                <p className="text-xs text-slate-500">
                  Filter live scoreboards and schedules by sport discipline
                </p>
              </div>
              {selectedSport !== 'All' && (
                <button
                  type="button"
                  onClick={() => handleSportSelect('All')}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Show all sports
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(['Cricket', 'Football', 'Kabaddi'] as SportType[]).map((sport) => {
                const isSelected = selectedSport === sport;
                const metrics = sportMetrics[sport];
                return (
                  <button
                    key={sport}
                    type="button"
                    onClick={() => handleSportSelect(isSelected ? 'All' : sport)}
                    className={`group relative h-44 rounded-2xl overflow-hidden text-left border sports-card-interactive ${
                      isSelected
                        ? 'ring-2 ring-orange-500 border-orange-500 shadow-md'
                        : 'border-slate-200 hover:border-blue-400 shadow-xs'
                    }`}
                  >
                    <img
                      src={SPORT_IMAGES[sport]}
                      alt={`${sport} tournament`}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
                    <div className="relative z-10 h-full p-4 flex flex-col justify-between text-white">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-orange-300">
                          {isSelected ? 'Selected' : 'View Sport'}
                        </span>
                        {metrics.live > 0 && (
                          <span className="text-emerald-300 font-score">
                            {metrics.live} Live
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="font-display font-bold text-lg leading-tight">{sport}</div>
                        <div className="text-xs text-slate-200 font-score mt-0.5 tabular-nums">
                          {metrics.total} match{metrics.total === 1 ? '' : 'es'} scheduled
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Next Matches Schedule */}
          <section aria-label="Next Matches">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">Next Matches</h2>
                <p className="text-xs text-slate-500">
                  Upcoming fixtures synced from approved tournaments
                </p>
              </div>
              <Link
                to="/series"
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                Full schedule →
              </Link>
            </div>

            {nextMatches.length === 0 ? (
              <div className="sports-card-surface rounded-2xl p-8 text-center">
                <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
                <h3 className="mt-3 font-display font-semibold text-sm text-slate-900">
                  No upcoming fixtures scheduled
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  When organisers schedule matches inside approved tournaments, next matches appear here automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {nextMatches.map((match) => {
                  const dt = new Date(match.scheduledAt);
                  return (
                    <Link
                      key={match._id}
                      to={`/matches/${match._id}`}
                      className="sports-card-surface sports-card-interactive rounded-2xl hover:border-blue-300 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700 truncate">
                          {match.tournament?.name}
                        </span>
                        <span className="text-blue-700 font-semibold shrink-0">{match.sport}</span>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamEmblem
                              name={match.teamA.name}
                              shortName={match.teamA.shortName}
                              primaryColor={match.teamA.primaryColor}
                              logoUrl={match.teamA.logoUrl}
                              size="sm"
                            />
                            <span className="font-semibold text-sm text-slate-900 truncate">
                              {match.teamA.name}
                            </span>
                          </div>
                          <span className="text-xs font-score text-slate-400 shrink-0">
                            {match.teamA.shortName}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamEmblem
                              name={match.teamB.name}
                              shortName={match.teamB.shortName}
                              primaryColor={match.teamB.primaryColor}
                              logoUrl={match.teamB.logoUrl}
                              size="sm"
                            />
                            <span className="font-semibold text-sm text-slate-900 truncate">
                              {match.teamB.name}
                            </span>
                          </div>
                          <span className="text-xs font-score text-slate-400 shrink-0">
                            {match.teamB.shortName}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5 font-score truncate">
                          <Clock className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span>
                            {dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                            {dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </span>
                        <span className="font-semibold text-blue-700 shrink-0">{match.venue}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Tournament Standings + Recent Results + Top Teams */}
        <aside className="xl:col-span-4 space-y-6">
          {/* Tournament Standings */}
          <section className="sports-card-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display font-bold text-base text-slate-900">
                Tournament Standings
              </h2>
              <Link to="/stats" className="text-xs font-semibold text-blue-700 hover:underline">
                Full table
              </Link>
            </div>

            {tournaments.length > 0 && (
              <select
                value={selectedTournamentId}
                onChange={(e) => setSelectedTournamentId(e.target.value)}
                aria-label="Select tournament standings"
                className="w-full mb-3 px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-600"
              >
                {tournaments.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.sport})
                  </option>
                ))}
              </select>
            )}

            {standings.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Standings populate automatically once teams join and matches complete.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-100">
                      <th className="text-left font-semibold pb-2">Team</th>
                      <th className="text-right font-semibold pb-2 px-1.5">P</th>
                      <th className="text-right font-semibold pb-2 px-1.5">W</th>
                      <th className="text-right font-semibold pb-2 px-1.5">L</th>
                      <th className="text-right font-semibold pb-2 pl-1.5">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standings.slice(0, 6).map((row, idx) => (
                      <tr key={row.teamId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-2">
                          <Link
                            to={`/teams/${row.teamId}`}
                            className="flex items-center gap-2 font-medium text-slate-900 hover:text-blue-700"
                          >
                            <span className="font-score text-slate-400 w-4">{idx + 1}</span>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: row.primaryColor }}
                            />
                            <span className="truncate max-w-[125px]">{row.teamName}</span>
                          </Link>
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-score text-slate-600">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-score text-slate-600">
                          {row.won}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-score text-slate-600">
                          {row.lost}
                        </td>
                        <td className="py-2.5 pl-1.5 text-right font-score font-bold text-slate-900">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent Results */}
          <section className="sports-card-surface rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-base text-slate-900">Recent Results</h2>
              <Radio className="w-4 h-4 text-slate-400" />
            </div>

            {recentResults.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500">
                Completed match scorecards will appear here.
              </div>
            ) : (
              <div className="space-y-3">
                {recentResults.map((m) => (
                  <Link
                    key={m._id}
                    to={`/matches/${m._id}`}
                    className="block rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 hover:border-blue-200 p-3 transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                      <span className="truncate">{m.tournament?.name}</span>
                      <span>{m.sport}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{m.teamA.shortName}</span>
                      <span className="font-score">{getTeamScoreDisplay(m, 'teamA')}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mt-1">
                      <span>{m.teamB.shortName}</span>
                      <span className="font-score">{getTeamScoreDisplay(m, 'teamB')}</span>
                    </div>
                    <div className="mt-2 text-[11px] font-medium text-blue-700">
                      {m.resultSummary}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Top Teams */}
          <section className="sports-card-surface rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-base text-slate-900">Top Teams</h2>
              <Trophy className="w-4 h-4 text-orange-500" />
            </div>

            {topTeams.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500">
                Rankings update from completed match results.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {topTeams.map((team, idx) => (
                  <Link
                    key={team.teamId}
                    to={`/teams/${team.teamId}`}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-score text-xs font-semibold text-slate-400 w-4">
                        #{idx + 1}
                      </span>
                      <TeamEmblem
                        name={team.teamName}
                        shortName={team.shortName}
                        primaryColor={team.primaryColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {team.teamName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {team.won}W · {team.played}P
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-score font-bold text-blue-700 shrink-0">
                      {team.points} pts
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Quick Role Access Card for Guests */}
          {!user && (
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-blue-950 text-white p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Organiser · Scorer · Admin</span>
              </div>
              <h3 className="mt-1.5 font-display font-bold text-sm">
                Run Your Local Tournament
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Create tournaments, register squads, and broadcast live ball-by-ball updates in real time.
              </p>
              <Link
                to="/auth"
                className="mt-4 inline-flex items-center justify-center w-full py-2 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition-colors"
              >
                Create Account
              </Link>
            </div>
          )}
        </aside>
      </div>
    </DashboardLayout>
  );
}
