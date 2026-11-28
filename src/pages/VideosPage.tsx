import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clapperboard, Play, Sparkles } from 'lucide-react';
import { SPORT_IMAGES, STADIUM_BANNER_IMAGE } from '../assets/sportImages.ts';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { statsApi } from '../services/api.ts';
import { HighlightItem, SportType } from '../types/index.ts';

export function VideosPage() {
  const [sportFilter, setSportFilter] = useState<'All' | SportType>('All');
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    statsApi
      .getHighlights(sportFilter)
      .then(setHighlights)
      .catch(() => setHighlights([]))
      .finally(() => setLoading(false));
  }, [sportFilter]);

  return (
    <DashboardLayout selectedSport={sportFilter} onSelectSport={setSportFilter}>
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-6 sm:p-8">
          <img
            src={STADIUM_BANNER_IMAGE}
            alt="Match highlights stadium"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/75 to-transparent" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400">
                <Clapperboard className="w-4 h-4" />
                <span>Match Replays & Key Moments</span>
              </div>
              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold">
                Live & Completed Match Highlights
              </h1>
              <p className="mt-1 text-sm text-slate-300 max-w-xl">
                Key goals, boundaries, wickets, and super raids captured directly from official live match timelines.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-white/10 backdrop-blur-xs rounded-xl">
              {(['All', 'Cricket', 'Football', 'Kabaddi'] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSportFilter(sp)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                    sportFilter === sp
                      ? 'bg-orange-500 text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div key={n} className="h-56 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : highlights.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <Sparkles className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 font-display font-bold text-base text-slate-900">
              No match highlights recorded yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Highlight reels automatically compile key moments as soon as matches go live or finish.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {highlights.map((item) => (
              <div
                key={item.matchId}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-44 bg-slate-900">
                  <img
                    src={SPORT_IMAGES[item.sport]}
                    alt={`${item.sport} highlight`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-70"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                  <div className="absolute inset-0 p-5 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-orange-300">
                        {item.tournament?.name}
                      </span>
                      <span className="font-score">{item.status}</span>
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="font-display font-bold text-lg">
                          {item.teamA.name} vs {item.teamB.name}
                        </div>
                        <div className="text-xs text-slate-200 mt-0.5">
                          {item.resultSummary || `${item.totalEvents} match events logged`}
                        </div>
                      </div>
                      <Link
                        to={`/matches/${item.matchId}`}
                        className="w-10 h-10 rounded-full bg-orange-500 hover:bg-orange-600 flex items-center justify-center shrink-0 transition-colors"
                        aria-label="Open match timeline"
                      >
                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-500">Key Moments</div>
                  {item.keyMoments.length === 0 ? (
                    <p className="text-xs text-slate-500">Open full scorecard for play-by-play logs.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {item.keyMoments.map((ev, idx) => (
                        <li
                          key={ev._id || idx}
                          className="flex items-center justify-between text-xs text-slate-700"
                        >
                          <span className="truncate pr-2">{ev.description}</span>
                          <span className="font-score text-[11px] text-slate-400 shrink-0">
                            {ev.periodLabel || ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
