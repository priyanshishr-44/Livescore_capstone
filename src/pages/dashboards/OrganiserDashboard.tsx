import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Edit3, Plus, Trash2, Trophy, Users } from 'lucide-react';
import { TeamEmblem } from '../../components/TeamEmblem.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useDashboardSocket } from '../../hooks/useSocket.ts';
import { DashboardLayout } from '../../layouts/DashboardLayout.tsx';
import { matchApi, statsApi, teamApi, tournamentApi } from '../../services/api.ts';
import { Match, SportType, Team, Tournament, UserRole } from '../../types/index.ts';

export function OrganiserDashboard() {
  const { user } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [activeTab, setActiveTab] = useState<'tournaments' | 'teams' | 'matches'>('tournaments');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [scorers, setScorers] = useState<
    Array<{ _id: string; name: string; email: string; role: UserRole }>
  >([]);
  const [loading, setLoading] = useState(true);

  // Create/Edit Tournament Form
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tSport, setTSport] = useState<SportType>('Cricket');
  const [tLocation, setTLocation] = useState('');
  const [tFormat, setTFormat] = useState<'Round Robin' | 'Knockout' | 'League + Playoffs'>(
    'League + Playoffs'
  );
  const [tStart, setTStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [tEnd, setTEnd] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [tMaxOvers, setTMaxOvers] = useState(20);
  const [tDesc, setTDesc] = useState('');

  // Create/Edit Team Form
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamTournamentId, setTeamTournamentId] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamShort, setTeamShort] = useState('');
  const [teamColor, setTeamColor] = useState('#1D4ED8');
  const [teamLogoUrl, setTeamLogoUrl] = useState('');
  const [captainName, setCaptainName] = useState('');
  const [playersText, setPlayersText] = useState('');

  // Create/Edit Match Form
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [mTournamentId, setMTournamentId] = useState('');
  const [mTeamAId, setMTeamAId] = useState('');
  const [mTeamBId, setMTeamBId] = useState('');
  const [mScorerId, setMScorerId] = useState('');
  const [mVenue, setMVenue] = useState('');
  const [mScheduledAt, setMScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 3600000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [mFeatured, setMFeatured] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tList, teamList, mList, sList] = await Promise.all([
        tournamentApi.list({ scope: 'mine' }),
        teamApi.list({ scope: 'mine' }),
        matchApi.list({ scope: 'mine' }),
        statsApi.listScorers().catch(() => []),
      ]);
      setTournaments(tList);
      setTeams(teamList);
      setMatches(mList);
      setScorers(sList);

      if (tList.length > 0) {
        setTeamTournamentId((prev) => prev || tList[0]._id);
        const approved = tList.find((t) => ['Approved', 'Ongoing'].includes(t.status));
        if (approved) setMTournamentId((prev) => prev || approved._id);
      }
      if (sList.length > 0) {
        setMScorerId((prev) => prev || sList[0]._id);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load organiser data', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useDashboardSocket(
    (updatedMatch) => {
      setMatches((prev) =>
        prev.map((m) => (m._id === updatedMatch._id ? updatedMatch : m))
      );
    },
    undefined,
    (deletedMatchId) => {
      setMatches((prev) => prev.filter((m) => m._id !== deletedMatchId));
      if (editingMatchId === deletedMatchId) {
        setEditingMatchId(null);
      }
    },
    (updatedTournament) => {
      setTournaments((prev) =>
        prev.map((t) => (t._id === updatedTournament._id ? { ...t, ...updatedTournament } : t))
      );
    }
  );

  const handleTournamentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTournamentId) {
        await tournamentApi.update(editingTournamentId, {
          name: tName,
          location: tLocation,
          format: tFormat,
          startDate: tStart,
          endDate: tEnd,
          maxOvers: tMaxOvers,
          description: tDesc,
        });
        showToast('Tournament updated', 'success');
      } else {
        await tournamentApi.create({
          name: tName,
          sport: tSport,
          location: tLocation,
          format: tFormat,
          startDate: tStart,
          endDate: tEnd,
          maxOvers: tMaxOvers,
          description: tDesc,
        });
        showToast(
          user?.role === 'admin'
            ? 'Tournament created and approved'
            : 'Tournament submitted for Admin approval',
          'success'
        );
      }
      setEditingTournamentId(null);
      setTName('');
      setTLocation('');
      setTDesc('');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save tournament', 'error');
    }
  };

  const handleDeleteTournament = async (t: Tournament) => {
    const ok = await confirmAction({
      title: 'Delete Tournament',
      description: `Are you sure you want to delete "${t.name}" along with its teams and scheduled matches?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await tournamentApi.remove(t._id);
      showToast('Tournament deleted', 'success');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to delete tournament', 'error');
    }
  };

  const handleCompleteTournament = async (t: Tournament) => {
    const ok = await confirmAction({
      title: 'Mark Tournament Completed',
      description: `Mark "${t.name}" as Completed? All scheduled live play should be finished before closing this tournament.`,
      confirmLabel: 'Mark Completed',
    });
    if (!ok) return;
    try {
      await tournamentApi.complete(t._id);
      showToast(`"${t.name}" marked as Completed`, 'success');
      await loadData();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Unable to complete tournament',
        'error'
      );
    }
  };

  const handleTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const players = playersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name, role: 'Player' }));

    try {
      if (editingTeamId) {
        await teamApi.update(editingTeamId, {
          name: teamName,
          shortName: teamShort,
          primaryColor: teamColor,
          logoUrl: teamLogoUrl,
          captainName,
          players,
        });
        showToast('Team updated', 'success');
      } else {
        await teamApi.create({
          tournamentId: teamTournamentId,
          name: teamName,
          shortName: teamShort,
          primaryColor: teamColor,
          logoUrl: teamLogoUrl || undefined,
          captainName,
          players,
        });
        showToast('Team added to tournament', 'success');
      }
      setEditingTeamId(null);
      setTeamName('');
      setTeamShort('');
      setTeamLogoUrl('');
      setCaptainName('');
      setPlayersText('');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save team', 'error');
    }
  };

  const handleDeleteTeam = async (team: Team) => {
    const ok = await confirmAction({
      title: 'Delete Team',
      description: `Remove "${team.name}" from this tournament? Teams scheduled in matches cannot be deleted.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await teamApi.remove(team._id);
      showToast('Team deleted', 'success');
      if (editingTeamId === team._id) {
        setEditingTeamId(null);
        setTeamName('');
        setTeamShort('');
        setTeamLogoUrl('');
        setCaptainName('');
        setPlayersText('');
      }
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to delete team', 'error');
    }
  };

  const handleMatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatchId && mTeamAId === mTeamBId) {
      showToast('Please select two different teams', 'error');
      return;
    }
    try {
      if (editingMatchId) {
        await matchApi.update(editingMatchId, {
          scorerId: mScorerId,
          venue: mVenue,
          scheduledAt: new Date(mScheduledAt).toISOString(),
          isFeatured: mFeatured,
        });
        showToast('Match schedule & scorer assignment updated', 'success');
        setEditingMatchId(null);
      } else {
        await matchApi.create({
          tournamentId: mTournamentId,
          teamAId: mTeamAId,
          teamBId: mTeamBId,
          scorerId: mScorerId,
          venue: mVenue,
          scheduledAt: new Date(mScheduledAt).toISOString(),
          isFeatured: mFeatured,
        });
        showToast('Match fixture created and scorer notified', 'success');
      }
      setMVenue('');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save match fixture', 'error');
    }
  };

  const handleDeleteMatch = async (m: Match) => {
    const isProtectedStatus = m.status === 'Live' || m.status === 'Completed';
    if (isProtectedStatus && user?.role !== 'admin') {
      showToast(
        `${m.status} matches cannot be deleted by organisers. Only an Administrator can force-delete them.`,
        'error'
      );
      return;
    }

    const ok = await confirmAction({
      title: isProtectedStatus ? 'Force-Delete Protected Match' : 'Delete Match Fixture',
      description: isProtectedStatus
        ? `Admin override: permanently delete ${m.status.toLowerCase()} match "${m.teamA.name} vs ${m.teamB.name}"? This will also update tournament standings.`
        : `Delete scheduled match "${m.teamA.name} vs ${m.teamB.name}"? This action cannot be undone.`,
      confirmLabel: isProtectedStatus ? 'Force Delete' : 'Delete Match',
      destructive: true,
    });
    if (!ok) return;

    try {
      await matchApi.remove(m._id, isProtectedStatus);
      showToast('Match deleted', 'success');
      if (editingMatchId === m._id) {
        setEditingMatchId(null);
        setMVenue('');
      }
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to delete match', 'error');
    }
  };

  const approvedTournaments = tournaments.filter((t) =>
    ['Approved', 'Ongoing'].includes(t.status)
  );
  const teamsInSelectedMatchTournament = teams.filter((team) => {
    const tid = typeof team.tournament === 'string' ? team.tournament : team.tournament._id;
    return tid === mTournamentId;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Organiser Workspace
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Create tournaments, manage team rosters, schedule fixtures, and assign scorers.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
            {(
              [
                { key: 'tournaments', label: `Tournaments (${tournaments.length})` },
                { key: 'teams', label: `Teams (${teams.length})` },
                { key: 'matches', label: `Matches (${matches.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  activeTab === tab.key
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: TOURNAMENTS */}
        {activeTab === 'tournaments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleTournamentSubmit}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900">
                  {editingTournamentId ? 'Edit Tournament' : 'Create New Tournament'}
                </h2>
                {editingTournamentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTournamentId(null);
                      setTName('');
                      setTLocation('');
                      setTDesc('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tournament Name
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g., Inter-College Premier Cup"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sport</label>
                  <select
                    value={tSport}
                    disabled={Boolean(editingTournamentId)}
                    onChange={(e) => setTSport(e.target.value as SportType)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-60"
                  >
                    <option value="Cricket">Cricket</option>
                    <option value="Football">Football</option>
                    <option value="Kabaddi">Kabaddi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Format</label>
                  <select
                    value={tFormat}
                    onChange={(e) =>
                      setTFormat(
                        e.target.value as 'Round Robin' | 'Knockout' | 'League + Playoffs'
                      )
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="League + Playoffs">League + Playoffs</option>
                    <option value="Round Robin">Round Robin</option>
                    <option value="Knockout">Knockout</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
                <input
                  type="text"
                  required
                  value={tLocation}
                  onChange={(e) => setTLocation(e.target.value)}
                  placeholder="City / Stadium Ground"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={tStart}
                    onChange={(e) => setTStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={tEnd}
                    onChange={(e) => setTEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {tSport === 'Cricket' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Overs per Innings
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={tMaxOvers}
                    onChange={(e) => setTMaxOvers(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  placeholder="Rules, eligibility, and prize details..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{editingTournamentId ? 'Save Changes' : 'Create Tournament'}</span>
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {loading ? (
                <div className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ) : tournaments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                  <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    You have not created any tournaments yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Use the form on the left to submit your first tournament.
                  </p>
                </div>
              ) : (
                tournaments.map((t) => (
                  <div
                    key={t._id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-blue-700">{t.sport}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            t.status === 'Approved' || t.status === 'Ongoing'
                              ? 'text-emerald-700'
                              : t.status === 'Completed'
                              ? 'text-blue-700'
                              : t.status === 'Rejected' || t.status === 'Suspended'
                              ? 'text-red-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display font-bold text-base text-slate-900">
                        {t.name}
                      </h3>
                      <div className="mt-1 text-xs text-slate-500">
                        {t.location} · {t.teamCount ?? 0} Teams · {t.matchCount ?? 0} Matches
                      </div>
                      {t.rejectionReason && (
                        <div className="mt-1.5 text-xs text-red-600">
                          Note: {t.rejectionReason}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {t.status === 'Ongoing' && (
                        <button
                          type="button"
                          onClick={() => handleCompleteTournament(t)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
                          title="Mark tournament as completed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Complete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTournamentId(t._id);
                          setTName(t.name);
                          setTSport(t.sport);
                          setTLocation(t.location);
                          setTFormat(t.format);
                          setTStart(t.startDate.slice(0, 10));
                          setTEnd(t.endDate.slice(0, 10));
                          setTMaxOvers(t.maxOvers);
                          setTDesc(t.description || '');
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Edit tournament"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTournament(t)}
                        className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                        title="Delete tournament"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: TEAMS */}
        {activeTab === 'teams' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleTeamSubmit}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900">
                  {editingTeamId ? 'Edit Team' : 'Add Participating Team'}
                </h2>
                {editingTeamId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTeamId(null);
                      setTeamName('');
                      setTeamShort('');
                      setCaptainName('');
                      setPlayersText('');
                    }}
                    className="text-xs text-slate-500"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              {!editingTeamId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tournament
                  </label>
                  <select
                    required
                    value={teamTournamentId}
                    onChange={(e) => setTeamTournamentId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {tournaments.length === 0 ? (
                      <option value="">Create a tournament first</option>
                    ) : (
                      tournaments.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name} ({t.sport})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Team Name
                  </label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g., Metro Strikers"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Code (2-5)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={5}
                    value={teamShort}
                    onChange={(e) => setTeamShort(e.target.value.toUpperCase())}
                    placeholder="MTS"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Captain Name
                  </label>
                  <input
                    type="text"
                    required
                    value={captainName}
                    onChange={(e) => setCaptainName(e.target.value)}
                    placeholder="Captain full name"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Crest Color
                  </label>
                  <input
                    type="color"
                    value={teamColor}
                    onChange={(e) => setTeamColor(e.target.value)}
                    className="w-full h-10 p-1 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Logo URL (optional)
                </label>
                <input
                  type="url"
                  value={teamLogoUrl}
                  onChange={(e) => setTeamLogoUrl(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Squad Players (comma-separated)
                </label>
                <textarea
                  rows={3}
                  value={playersText}
                  onChange={(e) => setPlayersText(e.target.value)}
                  placeholder="Aarav Sharma, Rohan Patel, Vikram Singh..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={tournaments.length === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {editingTeamId ? 'Save Team Changes' : 'Add Team'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {teams.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                  <Users className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">No teams added yet.</p>
                </div>
              ) : (
                teams.map((team) => {
                  const tObj = team.tournament as Tournament;
                  return (
                    <div
                      key={team._id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <TeamEmblem
                          name={team.name}
                          shortName={team.shortName}
                          primaryColor={team.primaryColor}
                          logoUrl={team.logoUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <Link
                            to={`/teams/${team._id}`}
                            className="font-display font-bold text-sm text-slate-900 hover:text-blue-700 truncate block"
                          >
                            {team.name} ({team.shortName})
                          </Link>
                          <div className="text-xs text-slate-500 truncate">
                            {tObj?.name} · Capt: {team.captainName} · {team.players.length} players
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeamId(team._id);
                            setTeamName(team.name);
                            setTeamShort(team.shortName);
                            setTeamColor(team.primaryColor);
                            setTeamLogoUrl(team.logoUrl || '');
                            setCaptainName(team.captainName);
                            setPlayersText(team.players.map((p) => p.name).join(', '));
                          }}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          title="Edit team"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(team)}
                          className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                          title="Delete team"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SCHEDULE MATCHES */}
        {activeTab === 'matches' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleMatchSubmit}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900">
                  {editingMatchId ? 'Edit Match & Reassign Scorer' : 'Schedule Fixture & Assign Scorer'}
                </h2>
                {editingMatchId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMatchId(null);
                      setMVenue('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              {!editingMatchId && approvedTournaments.length === 0 ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  Matches can only be scheduled once a tournament is Approved by an Admin.
                </div>
              ) : (
                <>
                  {!editingMatchId && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Approved Tournament
                        </label>
                        <select
                          required
                          value={mTournamentId}
                          onChange={(e) => {
                            setMTournamentId(e.target.value);
                            setMTeamAId('');
                            setMTeamBId('');
                          }}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          {approvedTournaments.map((t) => (
                            <option key={t._id} value={t._id}>
                              {t.name} ({t.sport})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Home / Team A
                          </label>
                          <select
                            required
                            value={mTeamAId}
                            onChange={(e) => setMTeamAId(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                          >
                            <option value="">Select Team A</option>
                            {teamsInSelectedMatchTournament.map((tm) => (
                              <option key={tm._id} value={tm._id}>
                                {tm.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Away / Team B
                          </label>
                          <select
                            required
                            value={mTeamBId}
                            onChange={(e) => setMTeamBId(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                          >
                            <option value="">Select Team B</option>
                            {teamsInSelectedMatchTournament
                              .filter((tm) => tm._id !== mTeamAId)
                              .map((tm) => (
                                <option key={tm._id} value={tm._id}>
                                  {tm.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assign Official Scorer
                    </label>
                    <select
                      required
                      value={mScorerId}
                      onChange={(e) => setMScorerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="">Select Scorer</option>
                      {scorers.map((sc) => (
                        <option key={sc._id} value={sc._id}>
                          {sc.name} ({sc.role}) — {sc.email}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Venue
                    </label>
                    <input
                      type="text"
                      required
                      value={mVenue}
                      onChange={(e) => setMVenue(e.target.value)}
                      placeholder="Main Ground / Pitch 1"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Match Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={mScheduledAt}
                      onChange={(e) => setMScheduledAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={mFeatured}
                      onChange={(e) => setMFeatured(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span>Highlight as Featured Match on Home Dashboard</span>
                  </label>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
                  >
                    {editingMatchId ? 'Save Match Changes' : 'Create Fixture'}
                  </button>
                </>
              )}
            </form>

            <div className="lg:col-span-7 space-y-3">
              {matches.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                  <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    No fixtures scheduled yet.
                  </p>
                </div>
              ) : (
                matches.map((m) => (
                  <div
                    key={m._id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs text-slate-500">
                        {m.tournament?.name} · <span className="font-semibold text-blue-700">{m.status}</span>
                      </div>
                      <div className="font-display font-bold text-sm text-slate-900 mt-1">
                        {m.teamA.name} vs {m.teamB.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Scorer: {m.scorer?.name} · {m.venue} ·{' '}
                        {new Date(m.scheduledAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMatchId(m._id);
                          setMScorerId(m.scorer?._id || '');
                          setMVenue(m.venue);
                          const dt = new Date(m.scheduledAt);
                          setMScheduledAt(
                            new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
                              .toISOString()
                              .slice(0, 16)
                          );
                          setMFeatured(Boolean(m.isFeatured));
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Edit schedule or reassign scorer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMatch(m)}
                        disabled={(m.status === 'Live' || m.status === 'Completed') && user?.role !== 'admin'}
                        className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        title={
                          (m.status === 'Live' || m.status === 'Completed') && user?.role !== 'admin'
                            ? `${m.status} matches can only be force-deleted by an Admin`
                            : 'Delete match'
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <Link
                        to={`/matches/${m._id}`}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
                      >
                        Open Match
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
