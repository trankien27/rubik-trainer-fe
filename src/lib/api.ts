import type {
  AdminDashboardDto,
  AdminResetPasswordResponse,
  AdminSqlResponse,
  AdminUserAchievementsDto,
  AdminUserDto,
  AlgPracticeSolveDto,
  AlgPracticeStateResponse,
  AuthResponse,
  DailyChallengeStateDto,
  DailySolveItemDto,
  FriendsOverviewDto,
  GlobalLeaderboardEntryDto,
  LlComboSolveDto,
  LlComboStateResponse,
  MatchHistoryDto,
  PersonalLeaderboardDto,
  PlayerAnalyticsResponse,
  SessionDto,
  SessionSolvesResponse,
  SolveDto,
  SolvePenalty,
  ThemeSettingDto,
  UserDto,
  UserSearchItemDto,
} from '../types/api';

const API_BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'rubik_trainer_token';
const REFRESH_TOKEN_KEY = 'rubik_trainer_refresh_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setStoredRefreshToken(refreshToken: string | null) {
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  else localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function setAuthTokens(token: string, refreshToken?: string | null) {
  setStoredToken(token);
  if (refreshToken) setStoredRefreshToken(refreshToken);
}

export function clearAuthTokens() {
  setStoredToken(null);
  setStoredRefreshToken(null);
  clearApiCache();
}

// Lightweight client-side TTL cache for frequently loaded GET endpoints
const responseCache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearApiCache(prefix?: string) {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) responseCache.delete(key);
  }
}

async function cachedGet<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = responseCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }

  const pending = inFlightGets.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const p = fetcher()
    .then((data) => {
      responseCache.set(key, { expiresAt: Date.now() + ttlMs, data });
      return data;
    })
    .finally(() => {
      inFlightGets.delete(key);
    });

  inFlightGets.set(key, p);
  return p;
}

function isJwtExpiringSoon(token: string, bufferSec = 120): boolean {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return false;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: number };
    if (!payload.exp) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    return payload.exp - nowSec <= bufferSec;
  } catch {
    return false;
  }
}

let inFlightRefresh: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;

  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  inFlightRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          clearAuthTokens();
        }
        return null;
      }

      const data = (await res.json()) as AuthResponse;
      if (!data?.token) return null;
      setAuthTokens(data.token, data.refreshToken ?? refreshToken);
      return data.token;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function ensureFreshAccessToken(): Promise<string> {
  const current = getStoredToken();
  if (current && !isJwtExpiringSoon(current)) {
    return current;
  }
  const refreshed = await refreshAccessToken();
  return refreshed ?? current ?? '';
}

async function request<T>(path: string, options: RequestInit = {}, allowRetry = true): Promise<T> {
  const isAuthBypass =
    path.startsWith('/api/auth/login') ||
    path.startsWith('/api/auth/register') ||
    path.startsWith('/api/auth/refresh') ||
    path.startsWith('/api/auth/logout');

  let token = getStoredToken();
  if (!isAuthBypass && ((!token && getStoredRefreshToken()) || (token && isJwtExpiringSoon(token, 60)))) {
    const fresh = await refreshAccessToken();
    if (fresh) token = fresh;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && allowRetry && !isAuthBypass) {
    if (getStoredRefreshToken()) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        return request<T>(path, options, false);
      }
    } else {
      clearAuthTokens();
    }
  }

  if (!res.ok) {
    let msg = `Lỗi HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.message) msg = data.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Auth
  register: (body: { email: string; username: string; displayName: string; password: string }) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { emailOrUsername: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: (refreshToken?: string | null) =>
    request<void>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refreshToken ?? null }),
    }),
  me: () => request<UserDto>('/api/auth/me'),

  // Sessions
  getSessions: () => cachedGet('sessions', 60_000, () => request<SessionDto[]>('/api/sessions')),
  createSession: async (name: string, eventType = '333') => {
    const res = await request<SessionDto>('/api/sessions', { method: 'POST', body: JSON.stringify({ name, eventType }) });
    clearApiCache('sessions');
    return res;
  },
  renameSession: async (id: string, name: string) => {
    const res = await request<SessionDto>(`/api/sessions/${id}`, { method: 'PUT', body: JSON.stringify({ name }) });
    clearApiCache('sessions');
    return res;
  },
  deleteSession: async (id: string) => {
    await request<void>(`/api/sessions/${id}`, { method: 'DELETE' });
    clearApiCache('sessions');
    clearApiCache('lb:');
  },

  // Solves
  getSessionSolves: (sessionId: string) =>
    request<SessionSolvesResponse>(`/api/solves/session/${sessionId}`),
  getRecentSolves: (take = 300) =>
    cachedGet(`solves:recent:${take}`, 45_000, () => request<SolveDto[]>(`/api/solves/recent?take=${take}`)),
  createSolve: async (body: {
    sessionId: string;
    rawMs: number;
    penalty: SolvePenalty;
    scramble: string;
    comment?: string;
    inspectionMs?: number | null;
    ollCaseId?: string | null;
    pllCaseId?: string | null;
  }) => {
    const res = await request<SolveDto>('/api/solves', { method: 'POST', body: JSON.stringify(body) });
    clearApiCache('lb:');
    clearApiCache('solves:recent');
    clearApiCache('sessions');
    return res;
  },
  updateSolve: async (
    id: string,
    body: {
      penalty: SolvePenalty;
      comment?: string;
      ollCaseId?: string | null;
      pllCaseId?: string | null;
    }
  ) => {
    const res = await request<SolveDto>(`/api/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    clearApiCache('lb:');
    clearApiCache('solves:recent');
    return res;
  },
  deleteSolve: async (id: string) => {
    await request<void>(`/api/solves/${id}`, { method: 'DELETE' });
    clearApiCache('lb:');
    clearApiCache('solves:recent');
    clearApiCache('sessions');
  },

  // Leaderboards (Cached 45s client-side + 60s server-side)
  getPersonalLeaderboard: (eventType = '333') =>
    cachedGet(`lb:personal:${eventType}`, 45_000, () =>
      request<PersonalLeaderboardDto>(`/api/leaderboard/personal?eventType=${eventType}`)
    ),
  getGlobalLeaderboard: (metric: 'single' | 'ao5' | 'ao12' | 'solves', eventType = '333', limit = 50) =>
    cachedGet(`lb:global:${eventType}:${metric}:${limit}`, 45_000, () =>
      request<GlobalLeaderboardEntryDto[]>(
        `/api/leaderboard/global?metric=${metric}&eventType=${eventType}&limit=${limit}`
      )
    ),

  // Solo Match History
  getMatchHistory: () =>
    cachedGet('matches:history', 30_000, () => request<MatchHistoryDto[]>('/api/matches/history')),

  // Friends & Online Invites
  getFriends: () => request<FriendsOverviewDto>('/api/friends'),
  searchUsers: (q: string) =>
    request<UserSearchItemDto[]>(`/api/friends/search?q=${encodeURIComponent(q.trim())}`),
  sendFriendRequest: (body: { targetUserId?: string; username?: string }) =>
    request<{ status: string; message: string }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  acceptFriendRequest: (friendshipId: string) =>
    request<{ status: string }>(`/api/friends/requests/${friendshipId}/accept`, {
      method: 'POST',
    }),
  declineFriendRequest: (friendshipId: string) =>
    request<void>(`/api/friends/requests/${friendshipId}/decline`, {
      method: 'POST',
    }),
  removeFriend: (friendUserId: string) =>
    request<void>(`/api/friends/${friendUserId}`, {
      method: 'DELETE',
    }),

  // Admin
  getAdminDashboard: (search?: string) =>
    request<AdminDashboardDto>(
      `/api/admin/dashboard${search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`
    ),
  getAdminUserAchievements: (userId: string) =>
    request<AdminUserAchievementsDto>(`/api/admin/users/${userId}/achievements`),
  adminResetPassword: (userId: string, newPassword?: string) =>
    request<AdminResetPasswordResponse>(`/api/admin/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword: newPassword?.trim() || null }),
    }),
  adminSetUserRole: (userId: string, role: number) =>
    request<AdminUserDto>(`/api/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    }),
  adminDeleteSolve: (solveId: string) =>
    request<void>(`/api/admin/solves/${solveId}`, { method: 'DELETE' }),
  adminExecuteSql: async (sql: string) => {
    const res = await request<AdminSqlResponse>('/api/admin/sql', {
      method: 'POST',
      body: JSON.stringify({ sql }),
    });
    clearApiCache();
    return res;
  },

  // CFOP Algorithm Practice & Learned Progress
  getAlgPracticeState: () => request<AlgPracticeStateResponse>('/api/alg-practice/state'),
  createAlgPracticeSolve: (body: {
    caseId: string;
    category: 'f2l' | 'oll' | 'pll' | 'zbll';
    rawMs: number;
    penalty: SolvePenalty;
  }) => request<AlgPracticeSolveDto>('/api/alg-practice/solves', { method: 'POST', body: JSON.stringify(body) }),
  updateAlgPracticeSolve: (id: string, body: { penalty: SolvePenalty }) =>
    request<AlgPracticeSolveDto>(`/api/alg-practice/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteAlgPracticeSolve: (id: string) =>
    request<void>(`/api/alg-practice/solves/${id}`, { method: 'DELETE' }),
  clearAlgPracticeCaseSolves: (caseId: string) =>
    request<void>(`/api/alg-practice/cases/${encodeURIComponent(caseId)}/solves`, { method: 'DELETE' }),
  setAlgLearned: (caseId: string, body: { category: 'f2l' | 'oll' | 'pll' | 'zbll'; learned: boolean }) =>
    request<void>(`/api/alg-practice/learned/${encodeURIComponent(caseId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resetAlgCategoryLearned: (category: 'f2l' | 'oll' | 'pll' | 'zbll') =>
    request<void>(`/api/alg-practice/learned/category/${category}`, { method: 'DELETE' }),

  // Global UI Theme Settings (Cached 5 min)
  getActiveTheme: () =>
    cachedGet('settings:theme', 300_000, () => request<ThemeSettingDto>('/api/settings/theme')),
  adminUpdateTheme: async (theme: string) => {
    const res = await request<ThemeSettingDto>('/api/admin/theme', {
      method: 'PUT',
      body: JSON.stringify({ theme }),
    });
    clearApiCache('settings:theme');
    return res;
  },

  // Daily Ao5 Challenge (Cached 30s)
  getDailyChallenge: () =>
    cachedGet('daily:today', 30_000, () => request<DailyChallengeStateDto>('/api/daily')),
  submitDailyChallenge: async (solves: DailySolveItemDto[]) => {
    const res = await request<DailyChallengeStateDto>('/api/daily/submit', {
      method: 'POST',
      body: JSON.stringify({ solves }),
    });
    clearApiCache('daily:');
    return res;
  },

  // Last Layer (OLL + PLL) Combo Trainer & Analytics (Cached 45s)
  getLlComboState: () =>
    cachedGet('ll:state', 45_000, () => request<LlComboStateResponse>('/api/ll-combos/state')),
  createLlComboSolve: async (body: {
    ollCaseId: string;
    pllCaseId: string;
    setupScramble: string;
    rawMs: number;
    inspectionMs?: number | null;
    penalty: SolvePenalty;
  }) => {
    const res = await request<LlComboSolveDto>('/api/ll-combos/solves', { method: 'POST', body: JSON.stringify(body) });
    clearApiCache('ll:');
    return res;
  },
  updateLlComboSolve: async (id: string, body: { penalty: SolvePenalty }) => {
    const res = await request<LlComboSolveDto>(`/api/ll-combos/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    clearApiCache('ll:');
    return res;
  },
  deleteLlComboSolve: async (id: string) => {
    await request<void>(`/api/ll-combos/solves/${id}`, { method: 'DELETE' });
    clearApiCache('ll:');
  },

  // Player Analytics (Cached 30s per filter key)
  getPlayerAnalytics: (eventType = '333', range = '30d', sessionId?: string | null) => {
    const qs = new URLSearchParams({ eventType, range });
    if (sessionId) qs.set('sessionId', sessionId);
    const cacheKey = `analytics:${qs.toString()}`;
    return cachedGet(cacheKey, 30_000, () =>
      request<PlayerAnalyticsResponse>(`/api/analytics/me?${qs.toString()}`)
    );
  },
};
