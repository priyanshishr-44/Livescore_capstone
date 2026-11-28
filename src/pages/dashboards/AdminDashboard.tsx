import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Shield, Slash, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { DashboardLayout } from '../../layouts/DashboardLayout.tsx';
import { adminApi, matchApi, tournamentApi } from '../../services/api.ts';
import { Match, Tournament, UserRole } from '../../types/index.ts';

export function AdminDashboard() {
  const { user } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [stats, setStats] = useState<{
    totalUsers: number;
    totalTournaments: number;
    totalTeams: number;
    totalMatches: number;
    tournamentsByStatus: Record<string, number>;
    matchesByStatus: Record<string, number>;
  } | null>(null);

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [users, setUsers] = useState<
    Array<{
      _id: string;
      name: string;
      email: string;
      role: UserRole;
      isActive: boolean;
      createdAt: string;
    }>
  >([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const loadAdminData = useCallback(async () => {
    try {
      const [s, tList, uList, mList] = await Promise.all([
        adminApi.getStats(),
        tournamentApi.list({ scope: 'all' }),
        adminApi.listUsers(),
        matchApi.list({ limit: 30 }),
      ]);
      setStats(s);
      setTournaments(tList);
      setUsers(uList);
      setMatches(mList);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin console', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleApprove = async (id: string) => {
    try {
      await tournamentApi.approve(id);
      showToast('Tournament approved and published', 'success');
      await loadAdminData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleRejectOrSuspend = async (t: Tournament, suspend: boolean) => {
    const ok = await confirmAction({
      title: suspend ? 'Suspend Tournament' : 'Reject Tournament',
      description: `${suspend ? 'Suspend' : 'Reject'} "${t.name}"?`,
      confirmLabel: suspend ? 'Suspend' : 'Reject',
      destructive: true,
    });
    if (!ok) return;

    try {
      await tournamentApi.reject(
        t._id,
        rejectReason[t._id] || (suspend ? 'Suspended by administrator' : 'Rejected by administrator'),
        suspend
      );
      showToast(`Tournament ${suspend ? 'suspended' : 'rejected'}`, 'info');
      await loadAdminData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleUserUpdate = async (
    targetId: string,
    updates: { role?: UserRole; isActive?: boolean }
  ) => {
    try {
      await adminApi.updateUser(targetId, updates);
      showToast('User account updated', 'success');
      await loadAdminData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to update user', 'error');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600">
              <Shield className="w-4 h-4" />
              <span>Platform Governance</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5">
              Admin Control Center
            </h1>
          </div>
        </div>

        {/* Real DB Platform Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Registered Users</div>
            <div className="font-score text-2xl font-extrabold text-slate-900 mt-1">
              {stats?.totalUsers ?? 0}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Tournaments</div>
            <div className="font-score text-2xl font-extrabold text-blue-700 mt-1">
              {stats?.totalTournaments ?? 0}
            </div>
            <div className="text-[11px] text-amber-700 mt-1 font-score">
              {stats?.tournamentsByStatus?.['Pending Approval'] ?? 0} pending review
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Registered Teams</div>
            <div className="font-score text-2xl font-extrabold text-slate-900 mt-1">
              {stats?.totalTeams ?? 0}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Total Matches</div>
            <div className="font-score text-2xl font-extrabold text-orange-600 mt-1">
              {stats?.totalMatches ?? 0}
            </div>
            <div className="text-[11px] text-emerald-700 mt-1 font-score">
              {stats?.matchesByStatus?.['Live'] ?? 0} live now
            </div>
          </div>
        </div>

        {/* Tournament Moderation */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">
            Tournament Moderation ({tournaments.length})
          </h2>
          {tournaments.length === 0 ? (
            <p className="text-xs text-slate-500">No tournaments submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {tournaments.map((t) => {
                const org = t.organiser as { name?: string; email?: string };
                return (
                  <div
                    key={t._id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-blue-700">{t.sport}</span>
                        <span>·</span>
                        <span className="font-semibold text-slate-900">{t.status}</span>
                      </div>
                      <div className="font-display font-bold text-sm text-slate-900 mt-1">
                        {t.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Organiser: {org?.name || 'User'} ({org?.email || ''}) · {t.location}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={rejectReason[t._id] || ''}
                        onChange={(e) =>
                          setRejectReason((prev) => ({ ...prev, [t._id]: e.target.value }))
                        }
                        placeholder="Optional reason..."
                        className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                      />
                      {t.status !== 'Approved' && t.status !== 'Ongoing' && (
                        <button
                          type="button"
                          onClick={() => handleApprove(t._id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {t.status === 'Pending Approval' && (
                        <button
                          type="button"
                          onClick={() => handleRejectOrSuspend(t, false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                      {(t.status === 'Approved' || t.status === 'Ongoing') && (
                        <button
                          type="button"
                          onClick={() => handleRejectOrSuspend(t, true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                        >
                          <Slash className="w-3.5 h-3.5" />
                          <span>Suspend</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* User Management */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">
            Registered Users ({users.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-100">
                  <th className="text-left pb-2 font-semibold">Name</th>
                  <th className="text-left pb-2 font-semibold">Email</th>
                  <th className="text-left pb-2 font-semibold">Role</th>
                  <th className="text-left pb-2 font-semibold">Status</th>
                  <th className="text-right pb-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u._id === user?.id;
                  return (
                    <tr key={u._id}>
                      <td className="py-3 font-semibold text-slate-900">{u.name}</td>
                      <td className="py-3 text-slate-600">{u.email}</td>
                      <td className="py-3">
                        <select
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            handleUserUpdate(u._id, { role: e.target.value as UserRole })
                          }
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs disabled:opacity-60"
                        >
                          <option value="viewer">viewer</option>
                          <option value="organiser">organiser</option>
                          <option value="scorer">scorer</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-3">
                        <span
                          className={`font-semibold ${
                            u.isActive ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleUserUpdate(u._id, { isActive: !u.isActive })}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                              u.isActive
                                ? 'border border-red-200 text-red-600 hover:bg-red-50'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Platform Match Activity */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">
            Match Activity Monitor ({matches.length})
          </h2>
          {matches.length === 0 ? (
            <p className="text-xs text-slate-500">No matches scheduled across the platform yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {matches.map((m) => (
                <Link
                  key={m._id}
                  to={`/matches/${m._id}`}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {m.teamA.name} vs {m.teamB.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {m.tournament?.name} · Scorer: {m.scorer?.name}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-blue-700">{m.status}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
