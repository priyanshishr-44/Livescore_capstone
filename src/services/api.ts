import {
  AuthUser,
  HighlightItem,
  Match,
  NotificationItem,
  PaginationMeta,
  StandingRow,
  Team,
  Tournament,
  UserRole,
} from '../types/index.ts';

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setInMemoryAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function performRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const json = await res.json();
        const token = json?.data?.accessToken || null;
        inMemoryAccessToken = token;
        return token;
      } catch {
        inMemoryAccessToken = null;
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuthFailure = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOnAuthFailure && !path.includes('/api/auth/')) {
    const newToken = await performRefresh();
    if (newToken) {
      return request<T>(path, options, false);
    }
  }

  const payload = await res.json().catch(() => ({
    success: false,
    message: 'Unexpected server response',
  }));

  if (!res.ok) {
    throw new Error(payload?.message || `Request failed (${res.status})`);
  }

  return payload.data as T;
}

async function requestPaginated<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuthFailure = true
): Promise<{ items: T[]; pagination: PaginationMeta }> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOnAuthFailure && !path.includes('/api/auth/')) {
    const newToken = await performRefresh();
    if (newToken) {
      return requestPaginated<T>(path, options, false);
    }
  }

  const payload = await res.json().catch(() => ({
    success: false,
    message: 'Unexpected server response',
  }));

  if (!res.ok) {
    throw new Error(payload?.message || `Request failed (${res.status})`);
  }

  const items = Array.isArray(payload.data) ? (payload.data as T[]) : [];
  const pagination: PaginationMeta = payload.pagination || {
    page: 1,
    limit: items.length || 10,
    total: items.length,
    totalPages: 1,
    hasMore: false,
  };
  return { items, pagination };
}

export const authApi = {
  bootstrapStatus: () =>
    request<{ adminExists: boolean; passcodeConfigured: boolean }>('/api/auth/bootstrap-status'),
  register: (body: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    adminPasscode?: string;
  }) =>
    request<{ accessToken: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  refresh: async () => {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data as { accessToken: string; user: AuthUser }) || null;
  },
  logout: () =>
    request<unknown>('/api/auth/logout', {
      method: 'POST',
    }),
};

export const tournamentApi = {
  list: (params?: { scope?: string; sport?: string; search?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.sport && params.sport !== 'All') qs.set('sport', params.sport);
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Tournament[]>(`/api/tournaments${suffix}`);
  },
  getById: (id: string) => request<Tournament>(`/api/tournaments/${id}`),
  create: (body: Record<string, unknown>) =>
    request<Tournament>('/api/tournaments', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: Record<string, unknown>) =>
    request<Tournament>(`/api/tournaments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id: string) => request<unknown>(`/api/tournaments/${id}`, { method: 'DELETE' }),
  complete: (id: string) =>
    request<Tournament>(`/api/tournaments/${id}/complete`, { method: 'PATCH' }),
  approve: (id: string) =>
    request<Tournament>(`/api/tournaments/${id}/approve`, { method: 'PATCH' }),
  reject: (id: string, reason: string, suspend = false) =>
    request<Tournament>(`/api/tournaments/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason, suspend }),
    }),
};

export const teamApi = {
  list: (params?: { tournamentId?: string; sport?: string; search?: string; scope?: string }) => {
    const qs = new URLSearchParams();
    if (params?.tournamentId) qs.set('tournamentId', params.tournamentId);
    if (params?.sport && params.sport !== 'All') qs.set('sport', params.sport);
    if (params?.search) qs.set('search', params.search);
    if (params?.scope) qs.set('scope', params.scope);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Team[]>(`/api/teams${suffix}`);
  },
  getById: (id: string) =>
    request<{
      team: Team;
      stats: { played: number; won: number; lost: number; drawn: number; winRate: number };
      matches: Match[];
    }>(`/api/teams/${id}`),
  create: (body: Record<string, unknown>) =>
    request<Team>('/api/teams', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: Record<string, unknown>) =>
    request<Team>(`/api/teams/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id: string) => request<unknown>(`/api/teams/${id}`, { method: 'DELETE' }),
};

export const matchApi = {
  list: (params?: {
    tournamentId?: string;
    sport?: string;
    status?: string;
    scope?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.tournamentId) qs.set('tournamentId', params.tournamentId);
    if (params?.sport && params.sport !== 'All') qs.set('sport', params.sport);
    if (params?.status) qs.set('status', params.status);
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Match[]>(`/api/matches${suffix}`);
  },
  listPaginated: (params?: {
    tournamentId?: string;
    sport?: string;
    status?: string;
    scope?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.tournamentId) qs.set('tournamentId', params.tournamentId);
    if (params?.sport && params.sport !== 'All') qs.set('sport', params.sport);
    if (params?.status) qs.set('status', params.status);
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestPaginated<Match>(`/api/matches${suffix}`);
  },
  getById: (id: string) => request<Match>(`/api/matches/${id}`),
  create: (body: Record<string, unknown>) =>
    request<Match>('/api/matches', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: Record<string, unknown>) =>
    request<Match>(`/api/matches/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id: string, force = false) =>
    request<unknown>(`/api/matches/${id}${force ? '?force=true' : ''}`, { method: 'DELETE' }),
  start: (id: string, body?: { battingFirst?: 'teamA' | 'teamB' }) =>
    request<Match>(`/api/matches/${id}/start`, {
      method: 'PATCH',
      body: JSON.stringify(body || {}),
    }),
  complete: (id: string, body?: { abandon?: boolean; resultSummary?: string }) =>
    request<Match>(`/api/matches/${id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify(body || {}),
    }),
};

export const scoringApi = {
  getScorecard: (matchId: string) => request<Match>(`/api/scoring/${matchId}`),
  applyAction: (matchId: string, body: Record<string, unknown>) =>
    request<Match>(`/api/scoring/${matchId}/action`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  undoLast: (matchId: string) =>
    request<Match>(`/api/scoring/${matchId}/undo`, {
      method: 'POST',
    }),
  correctLatest: (matchId: string, body: Record<string, unknown>, eventId?: string) =>
    request<Match>(
      eventId ? `/api/scoring/${matchId}/events/${eventId}` : `/api/scoring/${matchId}/latest`,
      {
        method: eventId ? 'PUT' : 'PATCH',
        body: JSON.stringify(body),
      }
    ),
};

export const statsApi = {
  getStandings: (tournamentId: string) =>
    request<StandingRow[]>(`/api/stats/standings/${tournamentId}`),
  getTopTeams: (limit = 6) =>
    request<
      Array<{
        teamId: string;
        teamName: string;
        shortName: string;
        primaryColor: string;
        sport?: string;
        tournamentName?: string;
        played: number;
        won: number;
        drawn: number;
        points: number;
      }>
    >(`/api/stats/top-teams?limit=${limit}`),
  getHighlights: (sport?: string) =>
    request<HighlightItem[]>(
      `/api/stats/highlights${sport && sport !== 'All' ? `?sport=${sport}` : ''}`
    ),
  getNotifications: () => request<NotificationItem[]>('/api/stats/notifications'),
  markNotificationsRead: () =>
    request<unknown>('/api/stats/notifications/read', { method: 'POST' }),
  listScorers: () =>
    request<Array<{ _id: string; name: string; email: string; role: UserRole }>>('/api/stats/scorers'),
};

export const adminApi = {
  getStats: () =>
    request<{
      totalUsers: number;
      usersByRole: Record<string, number>;
      totalTournaments: number;
      tournamentsByStatus: Record<string, number>;
      totalTeams: number;
      totalMatches: number;
      matchesByStatus: Record<string, number>;
    }>('/api/admin/stats'),
  listUsers: () =>
    request<
      Array<{
        _id: string;
        name: string;
        email: string;
        role: UserRole;
        isActive: boolean;
        createdAt: string;
      }>
    >('/api/admin/users'),
  updateUser: (id: string, body: { role?: UserRole; isActive?: boolean }) =>
    request<unknown>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
};
