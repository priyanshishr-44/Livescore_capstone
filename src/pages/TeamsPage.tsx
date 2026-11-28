import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { TeamEmblem } from '../components/TeamEmblem.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { teamApi } from '../services/api.ts';
import { SportType, Team, Tournament } from '../types/index.ts';

export function TeamsPage() {
  const [sportFilter, setSportFilter] = useState<'All' | SportType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    teamApi
      .list({ sport: sportFilter, search: searchQuery || undefined })
      .then(setTeams)
      .catch(() => setTeams([]))
      .finally(() => setLoading(false));
  }, [sportFilter, searchQuery]);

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
            <h1 className="font-display text-2xl font-extrabold text-slate-900">Teams Directory</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Registered squads, captains, rosters, and win/loss records across active tournaments.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : teams.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 font-display font-bold text-base text-slate-900">
              No teams registered yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Teams added to approved tournaments will appear here with full squad profiles.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map((team) => {
              const tObj = team.tournament as Tournament;
              return (
                <Link
                  key={team._id}
                  to={`/teams/${team._id}`}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-sm p-5 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <TeamEmblem
                      name={team.name}
                      shortName={team.shortName}
                      primaryColor={team.primaryColor}
                      logoUrl={team.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-slate-900 truncate">
                        {team.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {tObj?.name || 'Tournament'} · {tObj?.sport || ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      Captain: <span className="font-semibold text-slate-900">{team.captainName}</span>
                    </div>
                    <div>
                      Squad size: <span className="font-score">{team.players?.length || 0} players</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-score">
                    <span className="text-slate-500">
                      {team.stats?.played || 0}P · {team.stats?.won || 0}W · {team.stats?.lost || 0}L
                    </span>
                    <span className="font-sans font-semibold text-blue-700">View Profile →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
