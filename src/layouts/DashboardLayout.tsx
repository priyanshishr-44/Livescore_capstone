import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ChevronDown,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Search,
  Shield,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { SPORT_IMAGES } from '../assets/sportImages.ts';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.tsx';
import { useDashboardSocket } from '../hooks/useSocket.ts';
import { matchApi, statsApi } from '../services/api.ts';
import { Match, NotificationItem, SportType } from '../types/index.ts';
import { getMatchProgressText, getTeamScoreDisplay } from '../components/MatchScoreUtils.tsx';
import { TeamEmblem } from '../components/TeamEmblem.tsx';

interface DashboardLayoutProps {
  children: React.ReactNode;
  selectedSport?: 'All' | SportType;
  onSelectSport?: (sport: 'All' | SportType) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function DashboardLayout({
  children,
  selectedSport = 'All',
  onSelectSport,
  searchQuery = '',
  onSearchChange,
}: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [liveMatches, setLiveMatches] = useState<Match[]>([]);
  const [allMatchesCount, setAllMatchesCount] = useState<{
    Cricket: number;
    Football: number;
    Kabaddi: number;
    liveCricket: number;
    liveFootball: number;
    liveKabaddi: number;
  }>({
    Cricket: 0,
    Football: 0,
    Kabaddi: 0,
    liveCricket: 0,
    liveFootball: 0,
    liveKabaddi: 0,
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const loadSidebarData = async () => {
    try {
      const [rawMatches, rawNotes] = await Promise.all([
        matchApi.list({ limit: 40 }),
        statsApi.getNotifications().catch(() => []),
      ]);
      const matches = Array.isArray(rawMatches) ? rawMatches : [];
      const notes = Array.isArray(rawNotes) ? rawNotes : [];
      const live = matches.filter((m) => m.status === 'Live');
      setLiveMatches(live);
      setAllMatchesCount({
        Cricket: matches.filter((m) => m.sport === 'Cricket').length,
        Football: matches.filter((m) => m.sport === 'Football').length,
        Kabaddi: matches.filter((m) => m.sport === 'Kabaddi').length,
        liveCricket: live.filter((m) => m.sport === 'Cricket').length,
        liveFootball: live.filter((m) => m.sport === 'Football').length,
        liveKabaddi: live.filter((m) => m.sport === 'Kabaddi').length,
      });
      setNotifications(notes);
    } catch {
      // Silent fallback when API is momentarily unavailable
    }
  };

  useEffect(() => {
    loadSidebarData();
  }, [user?.id]);

  useDashboardSocket(
    (updatedMatch) => {
      setLiveMatches((prev) => {
        const exists = prev.some((m) => m._id === updatedMatch._id);
        let next = prev;
        if (updatedMatch.status === 'Live') {
          next = exists
            ? prev.map((m) => (m._id === updatedMatch._id ? updatedMatch : m))
            : [updatedMatch, ...prev];
        } else {
          next = prev.filter((m) => m._id !== updatedMatch._id);
        }
        setAllMatchesCount((counts) => ({
          ...counts,
          liveCricket: next.filter((m) => m.sport === 'Cricket').length,
          liveFootball: next.filter((m) => m.sport === 'Football').length,
          liveKabaddi: next.filter((m) => m.sport === 'Kabaddi').length,
        }));
        return next;
      });
    },
    (newNote) => {
      setNotifications((prev) => [newNote, ...prev.slice(0, 19)]);
    },
    (deletedMatchId) => {
      setLiveMatches((prev) => prev.filter((m) => m._id !== deletedMatchId));
      loadSidebarData();
    }
  );

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleCategoryClick = (sport: 'All' | SportType) => {
    if (onSelectSport) {
      onSelectSport(sport);
    } else {
      navigate(sport === 'All' ? '/' : `/?sport=${sport}`);
    }
    setSidebarOpen(false);
  };

  const handleSearchInput = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else if (location.pathname !== '/') {
      navigate(`/?search=${encodeURIComponent(val)}`);
    }
  };

  const filteredLiveMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveMatches.filter((m) => {
      if (selectedSport !== 'All' && m.sport !== selectedSport) return false;
      if (!q) return true;
      return (
        m.teamA.name.toLowerCase().includes(q) ||
        m.teamA.shortName.toLowerCase().includes(q) ||
        m.teamB.name.toLowerCase().includes(q) ||
        m.teamB.shortName.toLowerCase().includes(q) ||
        (m.tournament?.name || '').toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q)
      );
    });
  }, [liveMatches, selectedSport, searchQuery]);

  const handleToggleNotifications = async () => {
    const nextState = !notifOpen;
    setNotifOpen(nextState);
    if (nextState && user) {
      try {
        await statsApi.markNotificationsRead();
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      } catch {
        // Ignore read mark failure
      }
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navItems = [
    { label: 'Live Scores', to: '/' },
    { label: 'Series', to: '/series' },
    { label: 'Teams', to: '/teams' },
    { label: 'Videos', to: '/videos' },
    { label: 'Stats', to: '/stats' },
  ];

  const sportCards: Array<{
    key: SportType;
    label: string;
    totalCount: number;
    liveCount: number;
    subtitle: string;
  }> = [
    {
      key: 'Cricket',
      label: 'Cricket',
      totalCount: allMatchesCount.Cricket,
      liveCount: allMatchesCount.liveCricket,
      subtitle: 'Overs, wickets & extras',
    },
    {
      key: 'Football',
      label: 'Football',
      totalCount: allMatchesCount.Football,
      liveCount: allMatchesCount.liveFootball,
      subtitle: 'Live clock & goals',
    },
    {
      key: 'Kabaddi',
      label: 'Kabaddi',
      totalCount: allMatchesCount.Kabaddi,
      liveCount: allMatchesCount.liveKabaddi,
      subtitle: 'Raids, tackles & bonuses',
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80">
      {/* LiveScore Brand */}
      <div className="px-5 h-16 border-b border-slate-100 flex items-center justify-between shrink-0">
        <Link
          to="/"
          className="flex items-center gap-2.5 group whitespace-nowrap shrink-0"
          onClick={() => setSidebarOpen(false)}
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-blue-900 flex items-center justify-center text-white shadow-xs">
            <Trophy className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <div className="font-display font-extrabold text-lg tracking-tight text-slate-900 leading-none">
              Live<span className="text-orange-500">Score</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 leading-none">
              Every Match. Every Moment.
            </div>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* LIVE DATA Heading & Match Search */}
        <div>
          <div className="flex items-center justify-between mb-2.5 px-1">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-orange-500" />
              <span className="text-xs font-extrabold tracking-wider uppercase text-slate-700">
                LIVE DATA
              </span>
            </div>
            <span className="text-xs font-score font-bold text-blue-700 tabular-nums">
              {liveMatches.length} Live
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search matches or series..."
              aria-label="Search matches or tournaments"
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
            />
          </div>
        </div>

        {/* Sports Cards */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-500">Sports</span>
            {selectedSport !== 'All' && (
              <button
                type="button"
                onClick={() => handleCategoryClick('All')}
                className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                All Sports ({allMatchesCount.Cricket + allMatchesCount.Football + allMatchesCount.Kabaddi})
              </button>
            )}
          </div>

          <div className="space-y-2">
            {sportCards.map((card) => {
              const active = selectedSport === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => handleCategoryClick(active ? 'All' : card.key)}
                  className={`w-full text-left rounded-2xl p-2.5 transition-all border flex items-center gap-3 ${
                    active
                      ? 'bg-gradient-to-r from-blue-700 to-blue-800 text-white border-blue-700 shadow-sm'
                      : 'bg-slate-50/80 text-slate-900 border-slate-200/80 hover:border-blue-300 hover:bg-white'
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-800">
                    <img
                      src={SPORT_IMAGES[card.key]}
                      alt={`${card.label} thumbnail`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm truncate">{card.label}</span>
                      <span
                        className={`text-[11px] font-score font-semibold shrink-0 tabular-nums ${
                          active
                            ? 'text-orange-300'
                            : card.liveCount > 0
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {card.liveCount > 0 ? `${card.liveCount} live` : `${card.totalCount} total`}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] truncate mt-0.5 ${
                        active ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {card.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Matches Section */}
        <div>
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold text-slate-500">Live Matches</span>
            <Activity className="w-3.5 h-3.5 text-orange-500" />
          </div>

          {filteredLiveMatches.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-xs text-slate-500 leading-relaxed">
              {liveMatches.length === 0
                ? 'No matches are live right now. Scheduled fixtures appear under Next Matches.'
                : 'No live matches match your current sport or search filter.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredLiveMatches.slice(0, 6).map((m) => (
                <Link
                  key={m._id}
                  to={`/matches/${m._id}`}
                  onClick={() => setSidebarOpen(false)}
                  className="block rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs p-3 transition-all"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                    <span className="truncate max-w-[135px] font-medium">
                      {m.tournament?.name || m.sport}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      LIVE
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamEmblem
                          name={m.teamA.name}
                          shortName={m.teamA.shortName}
                          primaryColor={m.teamA.primaryColor}
                          logoUrl={m.teamA.logoUrl}
                          size="sm"
                        />
                        <span className="font-semibold text-slate-900 truncate">
                          {m.teamA.shortName}
                        </span>
                      </div>
                      <span className="font-score font-bold text-slate-900 shrink-0 tabular-nums">
                        {getTeamScoreDisplay(m, 'teamA')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamEmblem
                          name={m.teamB.name}
                          shortName={m.teamB.shortName}
                          primaryColor={m.teamB.primaryColor}
                          logoUrl={m.teamB.logoUrl}
                          size="sm"
                        />
                        <span className="font-semibold text-slate-900 truncate">
                          {m.teamB.shortName}
                        </span>
                      </div>
                      <span className="font-score font-bold text-slate-900 shrink-0 tabular-nums">
                        {getTeamScoreDisplay(m, 'teamB')}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-slate-100 text-[11px] text-blue-700 font-medium truncate">
                    {getMatchProgressText(m)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Role Dashboard Quick Link */}
      <div className="p-4 border-t border-slate-100">
        {user ? (
          <Link
            to={getDashboardPathForRole(user.role)}
            onClick={() => setSidebarOpen(false)}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-orange-400" />
            <span>Open {user.role.charAt(0).toUpperCase() + user.role.slice(1)} Console</span>
          </Link>
        ) : (
          <Link
            to="/auth"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Flame className="w-3.5 h-3.5 text-orange-300" />
            <span>Sign In / Register</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[276px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav className="flex items-center gap-3 sm:gap-6 overflow-x-auto no-scrollbar">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `relative py-5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                      isActive
                        ? 'text-blue-700 border-orange-500'
                        : 'text-slate-600 border-transparent hover:text-slate-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notifications Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={handleToggleNotifications}
                className="relative p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-slate-900">
                      Notifications
                    </span>
                    <span className="text-xs text-slate-500">{notifications.length} recent</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-500">
                        No tournament or match alerts yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n._id}
                          to={n.link || '/'}
                          onClick={() => setNotifOpen(false)}
                          className="block px-4 py-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                          <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile / Sign In */}
            {user ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-700 text-white text-xs font-bold flex items-center justify-center">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-900 leading-none max-w-[110px] truncate">
                      {user.name}
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize mt-0.5 leading-none">
                      {user.role}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 py-1.5">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <div className="text-xs font-bold text-slate-900 truncate">{user.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                    </div>
                    <Link
                      to={getDashboardPathForRole(user.role)}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-blue-700" />
                      <span>My {user.role.charAt(0).toUpperCase() + user.role.slice(1)} Dashboard</span>
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/dashboard/admin"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Shield className="w-3.5 h-3.5 text-orange-500" />
                        <span>Platform Moderation</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate('/');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/auth"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
