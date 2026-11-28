import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { getTeamScoreDisplay } from '../../components/MatchScoreUtils.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { DashboardLayout } from '../../layouts/DashboardLayout.tsx';
import { matchApi, teamApi, tournamentApi } from '../../services/api.ts';
import { Match, Team, Tournament } from '../../types/index.ts';

export function ViewerDashboard() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);

  useEffect(() => {
    Promise.all([
      matchApi.list({ search: search || undefined, limit: 30 }),
      tournamentApi.list({ search: search || undefined }),
      teamApi.list({ search: search || undefined }),
    ])
      .then(([m, tr, tm]) => {
        setMatches(m);
        setTournaments(tr);
        setTeams(tm);
      })
      .catch(() => {});
  }, [search]);

  return (
    <DashboardLayout searchQuery={search} onSearchChange={setSearch}>
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Viewer Hub · Welcome, {user?.name}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Follow live matches, search approved tournaments, and explore team statistics.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournaments or teams..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to="/"
            className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 p-5"
          >
            <div className="font-score text-2xl font-bold text-blue-700">
              {matches.filter((m) => m.status === 'Live').length}
            </div>
            <div className="text-sm font-semibold text-slate-900 mt-1">Live Matches Now</div>
            <div className="text-xs text-slate-500 mt-0.5">Open real-time scoreboard →</div>
          </Link>
          <Link
            to="/series"
            className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 p-5"
          >
            <div className="font-score text-2xl font-bold text-orange-600">
              {tournaments.length}
            </div>
            <div className="text-sm font-semibold text-slate-900 mt-1">Active Tournaments</div>
            <div className="text-xs text-slate-500 mt-0.5">Browse standings & fixtures →</div>
          </Link>
          <Link
            to="/teams"
            className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 p-5"
          >
            <div className="font-score text-2xl font-bold text-slate-900">{teams.length}</div>
            <div className="text-sm font-semibold text-slate-900 mt-1">Registered Teams</div>
            <div className="text-xs text-slate-500 mt-0.5">View squad stats & history →</div>
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">
            Matches Feed ({matches.length})
          </h2>
          {matches.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No matches match your filter yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matches.map((m) => (
                <Link
                  key={m._id}
                  to={`/matches/${m._id}`}
                  className="rounded-xl border border-slate-200 hover:border-blue-300 p-4 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>{m.tournament?.name}</span>
                    <span className="font-semibold text-blue-700">{m.status}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-slate-900">
                    <span>{m.teamA.name}</span>
                    <span className="font-score">{getTeamScoreDisplay(m, 'teamA')}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-slate-900 mt-1">
                    <span>{m.teamB.name}</span>
                    <span className="font-score">{getTeamScoreDisplay(m, 'teamB')}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
