import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Shield, Trophy, UserCheck } from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { authApi } from '../services/api.ts';
import { UserRole } from '../types/index.ts';

export function AuthPage() {
  const { user, login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [bootstrapInfo, setBootstrapInfo] = useState<{
    adminExists: boolean;
    passcodeConfigured: boolean;
  }>({ adminExists: true, passcodeConfigured: false });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    authApi
      .bootstrapStatus()
      .then(setBootstrapInfo)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      navigate(redirectTarget || getDashboardPathForRole(user.role), { replace: true });
    }
  }, [user, navigate, redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        showToast(`Welcome back, ${loggedUser.name}`, 'success');
        navigate(redirectTarget || getDashboardPathForRole(loggedUser.role), { replace: true });
      } else {
        const createdUser = await register({
          name,
          email,
          password,
          role,
          adminPasscode: role === 'admin' ? adminPasscode : undefined,
        });
        showToast(`Account created as ${createdUser.role}`, 'success');
        navigate(getDashboardPathForRole(createdUser.role), { replace: true });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto my-4 sm:my-8 grid grid-cols-1 md:grid-cols-12 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        {/* Left Informational Panel */}
        <div className="md:col-span-5 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-orange-400 text-xs font-semibold">
              <Trophy className="w-4 h-4" />
              <span>LiveScore Platform</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-balance">
              Every Match. Every Moment. Live.
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Sign in or register an account for your tournament role. All sessions use encrypted JWT tokens and role-verified server permissions.
            </p>
          </div>

          <div className="mt-8 space-y-3 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Organiser:</span> Create tournaments, squads, and schedule fixtures.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Scorer:</span> Broadcast ball-by-ball and timer updates live.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Admin:</span> Approve tournaments and moderate users.
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-7 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>

          {!bootstrapInfo.adminExists && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
              <strong>Initial Setup:</strong> No Administrator account has been claimed yet. Switch to{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setRole('admin');
                }}
                className="underline font-semibold text-amber-950"
              >
                Create Account (Admin)
              </button>{' '}
              {bootstrapInfo.passcodeConfigured
                ? 'and enter your configured ADMIN_PASSCODE to claim the initial Admin account.'
                : 'to claim the first platform Admin account.'}
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Account Role
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { value: 'viewer', label: 'Viewer', desc: 'Follow matches & stats' },
                      { value: 'organiser', label: 'Organiser', desc: 'Host tournaments' },
                      { value: 'scorer', label: 'Scorer', desc: 'Update live scores' },
                      ...(!bootstrapInfo.adminExists || bootstrapInfo.passcodeConfigured
                        ? [{ value: 'admin' as const, label: 'Admin', desc: 'Platform control' }]
                        : []),
                    ] as Array<{ value: UserRole; label: string; desc: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRole(opt.value)}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        role === opt.value
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'register' && role === 'admin' && bootstrapInfo.passcodeConfigured && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Server admin passcode"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting
                ? 'Processing...'
                : mode === 'login'
                ? 'Sign In to LiveScore'
                : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
