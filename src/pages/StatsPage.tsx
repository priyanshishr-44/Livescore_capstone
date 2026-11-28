import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronDown, Search, Trophy } from 'lucide-react';
import { getTeamScoreDisplay } from '../components/MatchScoreUtils.tsx';
import { TeamEmblem } from '../components/TeamEmblem.tsx';
import { useDashboardSocket } from '../hooks/useSocket.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { matchApi, statsApi, tournamentApi } from '../services/api.ts';
import { Match, PaginationMeta, SportType, StandingRow, Tournament } from '../types/index.ts';

const HISTORY_PAGE_SIZE = 6;

export function StatsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState('');
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [completedMatches, setCompletedMatches] = useState<Match[]>([]);
  const [historyPagination, setHistoryPagination] = useState<PaginationMeta>({
    page: 1,
    limit: HISTORY_PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [historySport, setHistorySport] = useState<'All' | SportType>('All');
  const [historySearch, setHistorySearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);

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

  useEffect(() => {
    Promise.all([tournamentApi.list(), statsApi.getTopTeams(10)]).then(([tList, top]) => {
      setTournaments(tList);
      setTopTeams(top);
      if (tList.length > 0) setSelectedTournamentId(tList[0]._id);
    });
  }, []);

  const loadHistory = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) {
        setLoadingMoreHistory(true);
      } else {
        setHistoryLoading(true);
      }
      try {
        const res = await matchApi.listPaginated({
          status: 'Completed',
          sport: historySport,
          search: historySearch.trim() || undefined,
          page: pageNum,
          limit: HISTORY_PAGE_SIZE,
        });
        setCompletedMatches((prev) => {
          if (!append) return res.items;
          const existingIds = new Set(prev.map((m) => m._id));
          const uniqueNew = res.items.filter((m) => !existingIds.has(m._id));
          return [...prev, ...uniqueNew];
        });
        setHistoryPagination(res.pagination);
      } catch {
        if (!append) {
          setCompletedMatches([]);
        }
      } finally {
        setHistoryLoading(false);
        setLoadingMoreHistory(false);
      }
    },
    [historySport, historySearch]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadHistory(1, false);
    }, 150);
    return () => clearTimeout(timer);
  }, [loadHistory]);

  useEffect(() => {
    if (!selectedTournamentId) return;
    statsApi
      .getStandings(selectedTournamentId)
      .then(setStandings)
      .catch(() => setStandings([]));
  }, [selectedTournamentId]);

  useDashboardSocket(
    (updatedMatch) => {
      if (updatedMatch.status === 'Completed') {
        loadHistory(1, false);
        statsApi.getTopTeams(10).then(setTopTeams).catch(() => {});
        if (selectedTournamentId) {
          statsApi.getStandings(selectedTournamentId).then(setStandings).catch(() => {});
        }
      }
    },
    undefined,
    (deletedMatchId) => {
      setCompletedMatches((prev) => prev.filter((m) => m._id !== deletedMatchId));
      statsApi.getTopTeams(10).then(setTopTeams).catch(() => {});
      if (selectedTournamentId) {
        statsApi.getStandings(selectedTournamentId).then(setStandings).catch(() => {});
      }
    },
    (updatedTournament) => {
      setTournaments((prev) =>
        prev.map((t) => (t._id === updatedTournament._id ? { ...t, ...updatedTournament } : t))
      );
    }
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Statistics & Points Tables
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time MongoDB aggregation standings, team leaderboards, and completed match history.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Points Table */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-700" />
                <h2 className="font-display font-bold text-base text-slate-900">
                  Tournament Points Table
                </h2>
              </div>
              {tournaments.length > 0 && (
                <select
                  value={selectedTournamentId}
                  onChange={(e) => setSelectedTournamentId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {tournaments.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} ({t.sport}) — {t.status}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {standings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Select an approved tournament with teams to view live aggregated standings.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-100">
                      <th className="text-left pb-2 font-semibold">#</th>
                      <th className="text-left pb-2 font-semibold">Team</th>
                      <th className="text-right pb-2 px-2 font-semibold">P</th>
                      <th className="text-right pb-2 px-2 font-semibold">W</th>
                      <th className="text-right pb-2 px-2 font-semibold">L</th>
                      <th className="text-right pb-2 px-2 font-semibold">D</th>
                      <th className="text-right pb-2 px-2 font-semibold">Diff</th>
                      <th className="text-right pb-2 pl-2 font-semibold">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standings.map((row, idx) => (
                      <tr key={row.teamId} className="hover:bg-slate-50/70">
                        <td className="py-3 font-score text-slate-400">{idx + 1}</td>
                        <td className="py-3">
                          <Link
                            to={`/teams/${row.teamId}`}
                            className="flex items-center gap-2 font-semibold text-slate-900 hover:text-blue-700"
                          >
                            <TeamEmblem
                              name={row.teamName}
                              shortName={row.shortName}
                              primaryColor={row.primaryColor}
                              logoUrl={row.logoUrl}
                              size="sm"
                            />
                            <span>{row.teamName}</span>
                          </Link>
                        </td>
                        <td className="py-3 px-2 text-right font-score">{row.played}</td>
                        <td className="py-3 px-2 text-right font-score">{row.won}</td>
                        <td className="py-3 px-2 text-right font-score">{row.lost}</td>
                        <td className="py-3 px-2 text-right font-score">{row.drawn}</td>
                        <td className="py-3 px-2 text-right font-score">{row.scoreDiff}</td>
                        <td className="py-3 pl-2 text-right font-score font-bold text-blue-700">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Top Teams Leaderboard */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-4 h-4 text-orange-500" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Top Performing Teams
              </h2>
            </div>

            {topTeams.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Leaderboard ranks teams after completed matches.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {topTeams.map((t, idx) => (
                  <Link
                    key={t.teamId}
                    to={`/teams/${t.teamId}`}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-score text-xs font-bold text-slate-400 w-5">
                        {idx + 1}
                      </span>
                      <TeamEmblem
                        name={t.teamName}
                        shortName={t.shortName}
                        primaryColor={t.primaryColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {t.teamName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {t.tournamentName} · {t.sport}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-score shrink-0">
                      <div className="text-xs font-bold text-blue-700">{t.points} pts</div>
                      <div className="text-[11px] text-slate-500">
                        {t.won}W / {t.played}P
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Completed Match History (Backend Paginated) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Completed Match History
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-score">
                Showing {completedMatches.length} of {historyPagination.total} completed match
                {historyPagination.total === 1 ? '' : 'es'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search team, venue, tournament..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-50 border border-slate-200 rounded-xl">
                {(['All', 'Cricket', 'Football', 'Kabaddi'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setHistorySport(sp)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                      historySport === sp
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {historyLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-32 rounded-xl bg-slate-50 border border-slate-100 animate-pulse" />
              ))}
            </div>
          ) : completedMatches.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No completed matches matched your filter criteria.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedMatches.map((m) => (
                  <Link
                    key={m._id}
                    to={`/matches/${m._id}`}
                    className="rounded-xl border border-slate-200 hover:border-blue-300 p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                      <span className="truncate">{m.tournament?.name}</span>
                      <span>{m.sport}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{m.teamA.name}</span>
                      <span className="font-score">{getTeamScoreDisplay(m, 'teamA')}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mt-1">
                      <span>{m.teamB.name}</span>
                      <span className="font-score">{getTeamScoreDisplay(m, 'teamB')}</span>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs font-medium text-blue-700">
                      {m.resultSummary}
                    </div>
                  </Link>
                ))}
              </div>

              {historyPagination.hasMore && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreHistory}
                    onClick={() => loadHistory(historyPagination.page + 1, true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 disabled:opacity-60 transition-colors"
                  >
                    <ChevronDown className="w-4 h-4" />
                    <span>
                      {loadingMoreHistory ? 'Loading...' : 'Load More Matches'}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
