import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, User, Users } from 'lucide-react';
import { getTeamScoreDisplay } from '../components/MatchScoreUtils.tsx';
import { TeamEmblem } from '../components/TeamEmblem.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { teamApi } from '../services/api.ts';
import { Match, Team, Tournament } from '../types/index.ts';

export function TeamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    team: Team;
    stats: { played: number; won: number; lost: number; drawn: number; winRate: number };
    matches: Match[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    teamApi
      .getById(id)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <Link
          to="/teams"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Teams</span>
        </Link>

        {loading ? (
          <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        ) : !data ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <h1 className="font-display font-bold text-lg text-slate-900">Team not found</h1>
          </div>
        ) : (
          <>
            {/* Profile Header */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <TeamEmblem
                  name={data.team.name}
                  shortName={data.team.shortName}
                  primaryColor={data.team.primaryColor}
                  logoUrl={data.team.logoUrl}
                  size="lg"
                />
                <div>
                  <div className="text-xs font-semibold text-blue-700">
                    {(data.team.tournament as Tournament)?.name} ·{' '}
                    {(data.team.tournament as Tournament)?.sport}
                  </div>
                  <h1 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5">
                    {data.team.name}
                  </h1>
                  <div className="text-xs text-slate-600 mt-1">
                    Captain: <span className="font-semibold text-slate-900">{data.team.captainName}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-4 sm:gap-6 pt-4 sm:pt-0 border-t sm:border-t-0 border-slate-100 text-center">
                <div>
                  <div className="font-score text-xl font-bold text-slate-900">
                    {data.stats.played}
                  </div>
                  <div className="text-[11px] text-slate-500">Played</div>
                </div>
                <div>
                  <div className="font-score text-xl font-bold text-emerald-700">
                    {data.stats.won}
                  </div>
                  <div className="text-[11px] text-slate-500">Won</div>
                </div>
                <div>
                  <div className="font-score text-xl font-bold text-slate-700">
                    {data.stats.lost}
                  </div>
                  <div className="text-[11px] text-slate-500">Lost</div>
                </div>
                <div>
                  <div className="font-score text-xl font-bold text-blue-700">
                    {data.stats.winRate}%
                  </div>
                  <div className="text-[11px] text-slate-500">Win Rate</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Squad Roster */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display font-bold text-base text-slate-900">Squad Roster</h2>
                  <Users className="w-4 h-4 text-slate-400" />
                </div>

                {data.team.players.length === 0 ? (
                  <p className="text-xs text-slate-500">No players added to this squad yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.team.players.map((p, idx) => (
                      <div key={p._id || idx} className="py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-500">{p.role}</div>
                          </div>
                        </div>
                        {p.jerseyNumber !== undefined && (
                          <span className="font-score text-xs font-semibold text-slate-500">
                            #{p.jerseyNumber}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Match History */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
                <h2 className="font-display font-bold text-base text-slate-900 mb-4">
                  Team Match History
                </h2>

                {data.matches.length === 0 ? (
                  <p className="text-xs text-slate-500">No matches scheduled for this team yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.matches.map((m) => (
                      <Link
                        key={m._id}
                        to={`/matches/${m._id}`}
                        className="block rounded-xl border border-slate-200 hover:border-blue-300 p-4 transition-colors"
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                          <span>{m.tournament?.name}</span>
                          <span className="font-semibold text-blue-700">{m.status}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm font-semibold text-slate-900">
                          <span>
                            {m.teamA.name} vs {m.teamB.name}
                          </span>
                          <span className="font-score text-xs text-slate-700">
                            {getTeamScoreDisplay(m, 'teamA')} — {getTeamScoreDisplay(m, 'teamB')}
                          </span>
                        </div>
                        {m.resultSummary && (
                          <div className="mt-1.5 text-xs text-blue-700 font-medium">
                            {m.resultSummary}
                          </div>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
