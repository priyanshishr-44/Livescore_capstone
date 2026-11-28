import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Trophy } from 'lucide-react';
import { useDashboardSocket } from '../hooks/useSocket.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { matchApi, statsApi, tournamentApi } from '../services/api.ts';
import { Match, SportType, StandingRow, Tournament } from '../types/index.ts';

export function SeriesPage() {
  const [sportFilter, setSportFilter] = useState<'All' | SportType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    tournamentApi
      .list({ sport: sportFilter, search: searchQuery || undefined })
      .then((list) => {
        setTournaments(list);
        if (list.length > 0) {
          setSelectedId((prev) => (list.some((t) => t._id === prev) ? prev : list[0]._id));
        } else {
          setSelectedId('');
          setMatches([]);
          setStandings([]);
        }
      })
      .finally(() => setLoading(false));
  }, [sportFilter, searchQuery]);

  useEffect(() => {
    if (!selectedId) return;
    Promise.all([
      matchApi.list({ tournamentId: selectedId }),
      statsApi.getStandings(selectedId),
    ])
      .then(([mList, sList]) => {
        setMatches(mList);
        setStandings(sList);
      })
      .catch(() => {});
  }, [selectedId]);

  useDashboardSocket(
    (updatedMatch) => {
      setMatches((prev) =>
        prev.map((m) => (m._id === updatedMatch._id ? updatedMatch : m))
      );
      if (updatedMatch.status === 'Completed' && selectedId) {
        statsApi.getStandings(selectedId).then(setStandings).catch(() => {});
      }
    },
    undefined,
    (deletedMatchId) => {
      setMatches((prev) => prev.filter((m) => m._id !== deletedMatchId));
      if (selectedId) {
        statsApi.getStandings(selectedId).then(setStandings).catch(() => {});
      }
    },
    (updatedTournament) => {
      setTournaments((prev) =>
        prev.map((t) => (t._id === updatedTournament._id ? { ...t, ...updatedTournament } : t))
      );
    }
  );

  const selectedTournament = tournaments.find((t) => t._id === selectedId) || null;

  return (
    <DashboardLayout
      selectedSport={sportFilter}
      onSelectSport={setSportFilter}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Tournaments & Series
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Browse approved leagues, fixtures, and aggregated tournament standings.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
            {(['All', 'Cricket', 'Football', 'Kabaddi'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSportFilter(sp)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  sportFilter === sp
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sp}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-36 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : tournaments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 font-display font-bold text-base text-slate-900">
              No approved tournaments found
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Once an organiser creates a tournament and an administrator approves it, it will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              {tournaments.map((t) => {
                const active = t._id === selectedId;
                return (
                  <button
                    key={t._id}
                    type="button"
                    onClick={() => setSelectedId(t._id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all ${
                      active
                        ? 'bg-blue-50/70 border-blue-600 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-blue-700">{t.sport}</span>
                      <span>{t.status}</span>
                    </div>
                    <div className="mt-1 font-display font-bold text-base text-slate-900">
                      {t.name}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-orange-500" />
                        {t.location}
                      </span>
                      <span className="inline-flex items-center gap-1 font-score">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(t.startDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs text-slate-600 font-score">
                      {t.teamCount ?? 0} Teams · {t.matchCount ?? 0} Matches · {t.format}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedTournament && (
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-blue-700">
                        {selectedTournament.sport} · {selectedTournament.format}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900">
                        {selectedTournament.name}
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-600">
                        {selectedTournament.description || 'Official local tournament scoreboard.'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">
                      {selectedTournament.status}
                    </span>
                  </div>
                </div>

                {/* Points Table */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <h3 className="font-display font-bold text-base text-slate-900 mb-4">
                    Points Table
                  </h3>
                  {standings.length === 0 ? (
                    <p className="text-xs text-slate-500">No teams registered in this tournament yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-slate-400 border-b border-slate-100">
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
                            <tr key={row.teamId}>
                              <td className="py-2.5">
                                <Link
                                  to={`/teams/${row.teamId}`}
                                  className="font-semibold text-slate-900 hover:text-blue-700"
                                >
                                  {idx + 1}. {row.teamName}
                                </Link>
                              </td>
                              <td className="py-2.5 px-2 text-right font-score">{row.played}</td>
                              <td className="py-2.5 px-2 text-right font-score">{row.won}</td>
                              <td className="py-2.5 px-2 text-right font-score">{row.lost}</td>
                              <td className="py-2.5 px-2 text-right font-score">{row.drawn}</td>
                              <td className="py-2.5 px-2 text-right font-score">{row.scoreDiff}</td>
                              <td className="py-2.5 pl-2 text-right font-score font-bold text-blue-700">
                                {row.points}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Tournament Fixtures */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <h3 className="font-display font-bold text-base text-slate-900 mb-4">
                    Fixtures ({matches.length})
                  </h3>
                  {matches.length === 0 ? (
                    <p className="text-xs text-slate-500">No matches scheduled for this tournament yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {matches.map((m) => (
                        <Link
                          key={m._id}
                          to={`/matches/${m._id}`}
                          className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-100 hover:border-blue-300 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {m.teamA.name} vs {m.teamB.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {m.venue} · {new Date(m.scheduledAt).toLocaleString()}
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-blue-700 shrink-0">
                            {m.status}
                          </span>
                        </Link>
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
