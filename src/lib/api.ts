import type {
  AdminDashboardDto,
  AdminResetPasswordResponse,
  AdminUserAchievementsDto,
  AdminUserDto,
  AlgPracticeSolveDto,
  AlgPracticeStateResponse,
  AuthResponse,
  DailyChallengeStateDto,
  DailySolveItemDto,
  GlobalLeaderboardEntryDto,
  LlComboSolveDto,
  LlComboStateResponse,
  MatchHistoryDto,
  PersonalLeaderboardDto,
  SessionDto,
  SessionSolvesResponse,
  SolveDto,
  SolvePenalty,
  ThemeSettingDto,
  UserDto,
} from '../types/api';

const API_BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'rubik_trainer_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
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
  me: () => request<UserDto>('/api/auth/me'),

  // Sessions
  getSessions: () => request<SessionDto[]>('/api/sessions'),
  createSession: (name: string, eventType = '333') =>
    request<SessionDto>('/api/sessions', { method: 'POST', body: JSON.stringify({ name, eventType }) }),
  renameSession: (id: string, name: string) =>
    request<SessionDto>(`/api/sessions/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, { method: 'DELETE' }),

  // Solves
  getSessionSolves: (sessionId: string) =>
    request<SessionSolvesResponse>(`/api/solves/session/${sessionId}`),
  getRecentSolves: (take = 300) =>
    request<SolveDto[]>(`/api/solves/recent?take=${take}`),
  createSolve: (body: {
    sessionId: string;
    rawMs: number;
    penalty: SolvePenalty;
    scramble: string;
    comment?: string;
    inspectionMs?: number | null;
    ollCaseId?: string | null;
    pllCaseId?: string | null;
  }) => request<SolveDto>('/api/solves', { method: 'POST', body: JSON.stringify(body) }),
  updateSolve: (
    id: string,
    body: {
      penalty: SolvePenalty;
      comment?: string;
      ollCaseId?: string | null;
      pllCaseId?: string | null;
    }
  ) => request<SolveDto>(`/api/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSolve: (id: string) => request<void>(`/api/solves/${id}`, { method: 'DELETE' }),

  // Leaderboards
  getPersonalLeaderboard: (eventType = '333') =>
    request<PersonalLeaderboardDto>(`/api/leaderboard/personal?eventType=${eventType}`),
  getGlobalLeaderboard: (metric: 'single' | 'ao5' | 'ao12', eventType = '333') =>
    request<GlobalLeaderboardEntryDto[]>(`/api/leaderboard/global?metric=${metric}&eventType=${eventType}`),

  // Solo Match History
  getMatchHistory: () => request<MatchHistoryDto[]>('/api/matches/history'),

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

  // CFOP Algorithm Practice & Learned Progress
  getAlgPracticeState: () => request<AlgPracticeStateResponse>('/api/alg-practice/state'),
  createAlgPracticeSolve: (body: {
    caseId: string;
    category: 'f2l' | 'oll' | 'pll';
    rawMs: number;
    penalty: SolvePenalty;
  }) => request<AlgPracticeSolveDto>('/api/alg-practice/solves', { method: 'POST', body: JSON.stringify(body) }),
  updateAlgPracticeSolve: (id: string, body: { penalty: SolvePenalty }) =>
    request<AlgPracticeSolveDto>(`/api/alg-practice/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteAlgPracticeSolve: (id: string) =>
    request<void>(`/api/alg-practice/solves/${id}`, { method: 'DELETE' }),
  clearAlgPracticeCaseSolves: (caseId: string) =>
    request<void>(`/api/alg-practice/cases/${encodeURIComponent(caseId)}/solves`, { method: 'DELETE' }),
  setAlgLearned: (caseId: string, body: { category: 'f2l' | 'oll' | 'pll'; learned: boolean }) =>
    request<void>(`/api/alg-practice/learned/${encodeURIComponent(caseId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resetAlgCategoryLearned: (category: 'f2l' | 'oll' | 'pll') =>
    request<void>(`/api/alg-practice/learned/category/${category}`, { method: 'DELETE' }),

  // Global UI Theme Settings
  getActiveTheme: () => request<ThemeSettingDto>('/api/settings/theme'),
  adminUpdateTheme: (theme: string) =>
    request<ThemeSettingDto>('/api/admin/theme', {
      method: 'PUT',
      body: JSON.stringify({ theme }),
    }),

  // Daily Ao5 Challenge
  getDailyChallenge: () => request<DailyChallengeStateDto>('/api/daily'),
  submitDailyChallenge: (solves: DailySolveItemDto[]) =>
    request<DailyChallengeStateDto>('/api/daily/submit', {
      method: 'POST',
      body: JSON.stringify({ solves }),
    }),

  // Last Layer (OLL + PLL) Combo Trainer & Analytics
  getLlComboState: () => request<LlComboStateResponse>('/api/ll-combos/state'),
  createLlComboSolve: (body: {
    ollCaseId: string;
    pllCaseId: string;
    setupScramble: string;
    rawMs: number;
    inspectionMs?: number | null;
    penalty: SolvePenalty;
  }) => request<LlComboSolveDto>('/api/ll-combos/solves', { method: 'POST', body: JSON.stringify(body) }),
  updateLlComboSolve: (id: string, body: { penalty: SolvePenalty }) =>
    request<LlComboSolveDto>(`/api/ll-combos/solves/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteLlComboSolve: (id: string) => request<void>(`/api/ll-combos/solves/${id}`, { method: 'DELETE' }),
};
