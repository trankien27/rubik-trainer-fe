import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Timer,
  Trophy,
  Swords,
  BookOpen,
  LogIn,
  LogOut,
  User as UserIcon,
  Shield,
  Sparkles,
  Flame,
  Calendar,
  BarChart3,
  Activity,
  ListOrdered,
  FlaskConical,
  Menu,
  X,
  Pin,
  PinOff,
  ChevronDown,
  Dumbbell,
  Layers,
  Moon,
  Sun,
} from 'lucide-react';
import {
  api,
  clearAuthTokens,
  getStoredRefreshToken,
  getStoredToken,
} from './lib/api';
import { generateScramble3x3 } from './lib/cubeEngine';
import {
  applyUiTheme,
  getCachedUiTheme,
  normalizeUiTheme,
  type UiThemeId,
} from './lib/themes';
import { hasUnseenWhatsNew, markWhatsNewSeen } from './data/whatsNew';
import { ROUTES, useAppRoute } from './lib/router';
import { TimerView } from './components/TimerView';
import { AuthModal, type LoginRoleMode } from './components/AuthModal';
import { GlobalInviteToast } from './components/GlobalInviteToast';
import { RealtimeProvider, useRealtime } from './contexts/RealtimeContext';

function SoloNavBadge() {
  const { soloBadgeCount } = useRealtime();
  if (soloBadgeCount <= 0) return null;
  return (
    <span className="px-1.5 py-0.2 rounded-full bg-[#ef4444] text-white text-[9px] font-black shrink-0">
      {soloBadgeCount}
    </span>
  );
}

const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);
const SoloBattleView = lazy(() =>
  import('./components/SoloBattleView').then((m) => ({ default: m.SoloBattleView }))
);
const HandbookView = lazy(() =>
  import('./components/HandbookView').then((m) => ({ default: m.HandbookView }))
);
const CfopSplitTimerView = lazy(() =>
  import('./components/CfopSplitTimerView').then((m) => ({ default: m.CfopSplitTimerView }))
);
const CfopLabView = lazy(() =>
  import('./components/CfopLabView').then((m) => ({ default: m.CfopLabView }))
);
const DailyOllPllView = lazy(() =>
  import('./components/DailyOllPllView').then((m) => ({ default: m.DailyOllPllView }))
);
const SolvesManagerView = lazy(() =>
  import('./components/SolvesManagerView').then((m) => ({ default: m.SolvesManagerView }))
);
const PlayerAnalyticsView = lazy(() =>
  import('./components/PlayerAnalyticsView').then((m) => ({ default: m.PlayerAnalyticsView }))
);
const WhatsNewView = lazy(() =>
  import('./components/WhatsNewView').then((m) => ({ default: m.WhatsNewView }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
import {
  USER_ROLE,
  type SessionDto,
  type SessionStatsDto,
  type SolveDto,
  type SolvePenalty,
  type UserDto,
} from './types/api';

const GUEST_SOLVES_KEY = 'rubik_trainer_guest_solves';
const ROLE_MODE_KEY = 'rubik_trainer_role_mode';
const SIDEBAR_PINNED_KEY = 'rubik_trainer_sidebar_pinned';
const CACHED_USER_KEY = 'rubik_trainer_cached_user';

function readCachedUser(): UserDto | null {
  try {
    if (!getStoredToken() && !getStoredRefreshToken()) return null;
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserDto;
    return parsed && typeof parsed.id === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: UserDto | null) {
  try {
    if (user) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

const EMPTY_STATS: SessionStatsDto = {
  totalSolves: 0,
  validSolves: 0,
  bestSingleMs: null,
  worstSingleMs: null,
  meanMs: null,
  currentAo5Ms: null,
  currentAo5Dnf: false,
  bestAo5Ms: null,
  currentAo12Ms: null,
  currentAo12Dnf: false,
  bestAo12Ms: null,
  currentAo50Ms: null,
  currentAo50Dnf: false,
};

function calcTrimmedAvg(values: (number | null)[]): { value: number | null; dnf: boolean } | null {
  const n = values.length;
  if (n < 3) return null;
  const trim = n <= 12 ? 1 : Math.ceil(n * 0.05);
  const dnfCount = values.filter((v) => v === null).length;
  if (dnfCount > trim) return { value: null, dnf: true };
  const sorted = values.map((v) => (v === null ? Number.MAX_SAFE_INTEGER : v)).sort((a, b) => a - b);
  let sum = 0;
  for (let i = trim; i < n - trim; i++) sum += sorted[i];
  return { value: Math.round(sum / (n - 2 * trim)), dnf: false };
}

function recomputeSolves(solvesDesc: SolveDto[]): { solves: SolveDto[]; stats: SessionStatsDto } {
  const asc = [...solvesDesc].reverse();
  const windowTimes: (number | null)[] = [];
  const updatedAsc = asc.map((s, i) => {
    const eff = s.penalty === 'DNF' ? null : s.penalty === 'PLUS2' ? s.rawMs + 2000 : s.rawMs;
    windowTimes.push(eff);
    const ao5 = i >= 4 ? calcTrimmedAvg(windowTimes.slice(i - 4, i + 1)) : null;
    const ao12 = i >= 11 ? calcTrimmedAvg(windowTimes.slice(i - 11, i + 1)) : null;
    return {
      ...s,
      effectiveMs: eff,
      ao5Ms: ao5?.value ?? null,
      ao5Dnf: ao5?.dnf ?? false,
      ao12Ms: ao12?.value ?? null,
      ao12Dnf: ao12?.dnf ?? false,
    };
  });

  const desc = updatedAsc.reverse();
  const valid = desc.map((s) => s.effectiveMs).filter((x): x is number => x !== null);
  const ao5Vals = desc.map((s) => s.ao5Ms).filter((x): x is number => x !== null);
  const ao12Vals = desc.map((s) => s.ao12Ms).filter((x): x is number => x !== null);
  const ao50 = desc.length >= 50 ? calcTrimmedAvg(desc.slice(0, 50).map((s) => s.effectiveMs)) : null;
  const latest = desc[0];

  const stats: SessionStatsDto = {
    totalSolves: desc.length,
    validSolves: valid.length,
    bestSingleMs: valid.length ? Math.min(...valid) : null,
    worstSingleMs: valid.length ? Math.max(...valid) : null,
    meanMs: valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null,
    currentAo5Ms: latest?.ao5Ms ?? null,
    currentAo5Dnf: latest?.ao5Dnf ?? false,
    bestAo5Ms: ao5Vals.length ? Math.min(...ao5Vals) : null,
    currentAo12Ms: latest?.ao12Ms ?? null,
    currentAo12Dnf: latest?.ao12Dnf ?? false,
    bestAo12Ms: ao12Vals.length ? Math.min(...ao12Vals) : null,
    currentAo50Ms: ao50?.value ?? null,
    currentAo50Dnf: ao50?.dnf ?? false,
  };

  return { solves: desc, stats };
}

export default function App() {
  const { route, navigate } = useAppRoute();
  const [user, setUser] = useState<UserDto | null>(() => readCachedUser());
  const [focusMode, setFocusMode] = useState(false);
  const [roleMode, setRoleMode] = useState<LoginRoleMode>(() => {
    try {
      return sessionStorage.getItem(ROLE_MODE_KEY) === 'user' ? 'user' : 'admin';
    } catch {
      return 'admin';
    }
  });
  const isAdmin = user?.role === USER_ROLE.ADMIN && roleMode === 'admin';
  const [showAuth, setShowAuth] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [practiceMenuOpen, setPracticeMenuOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_PINNED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const sidebarExpanded = sidebarPinned || sidebarHovered;
  const [hasUnreadWhatsNew, setHasUnreadWhatsNew] = useState<boolean>(() => hasUnseenWhatsNew());
  const [activeTheme, setActiveTheme] = useState<UiThemeId>(() => getCachedUiTheme());

  function toggleSidebarPinned() {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_PINNED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    if (route.screen === 'whats-new') {
      setHasUnreadWhatsNew(false);
      markWhatsNewSeen();
    }
  }, [route.screen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const [scramble, setScramble] = useState(() => generateScramble3x3());
  const [sessions, setSessions] = useState<SessionDto[]>(() =>
    readCachedUser()
      ? [{ id: 'loading', name: 'Đang đồng bộ phiên...', eventType: '333', isDefault: true, solveCount: 0, createdAt: '' }]
      : [{ id: 'guest', name: '3x3x3 Local', eventType: '333', isDefault: true, solveCount: 0, createdAt: '' }]
  );
  const [activeSessionId, setActiveSessionId] = useState(() => (readCachedUser() ? 'loading' : 'guest'));
  const [solves, setSolves] = useState<SolveDto[]>([]);
  const [stats, setStats] = useState<SessionStatsDto>(EMPTY_STATS);

  const solvesRef = useRef<SolveDto[]>(solves);
  solvesRef.current = solves;
  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const pendingCreatesRef = useRef<Map<string, Promise<SolveDto | null>>>(new Map());
  const deletedTempIdsRef = useRef<Set<string>>(new Set());

  const loadGuestData = useCallback(() => {
    try {
      const raw = localStorage.getItem(GUEST_SOLVES_KEY);
      const parsed: SolveDto[] = raw ? JSON.parse(raw) : [];
      const computed = recomputeSolves(parsed);
      setSolves(computed.solves);
      setStats(computed.stats);
      setSessions([
        {
          id: 'guest',
          name: '3x3x3 Local',
          eventType: '333',
          isDefault: true,
          solveCount: computed.solves.length,
          createdAt: '',
        },
      ]);
      setActiveSessionId('guest');
    } catch {
      setSolves([]);
      setStats(EMPTY_STATS);
    }
  }, []);

  const loadUserSessions = useCallback(async (preferredSessionId?: string) => {
    const list = await api.getSessions();
    setSessions(list);
    const chosenId =
      preferredSessionId && list.some((s) => s.id === preferredSessionId)
        ? preferredSessionId
        : list[0]?.id ?? '';
    setActiveSessionId(chosenId);
    if (chosenId) {
      const res = await api.getSessionSolves(chosenId);
      setSolves(res.solves);
      setStats(res.stats);
    }
  }, []);

  // Apply Apple Light / Dark theme on mount
  useEffect(() => {
    applyUiTheme(activeTheme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleDarkMode = useCallback(() => {
    setActiveTheme((prev) => {
      const next: UiThemeId = prev === 'dark' ? 'light' : 'dark';
      applyUiTheme(next);
      return next;
    });
  }, []);

  const handleThemeChange = useCallback(async (nextTheme: UiThemeId) => {
    const normalized = normalizeUiTheme(nextTheme);
    const prevTheme = activeTheme;
    setActiveTheme(normalized);
    applyUiTheme(normalized);
    try {
      await api.adminUpdateTheme(normalized);
    } catch (err) {
      setActiveTheme(prevTheme);
      applyUiTheme(prevTheme);
      throw err;
    }
  }, [activeTheme]);

  // Bootstrap auth on mount (hydrates immediately from cached user; verifies & refreshes silently in background)
  useEffect(() => {
    const token = getStoredToken();
    const refreshToken = getStoredRefreshToken();
    if (!token && !refreshToken) {
      writeCachedUser(null);
      setUser(null);
      loadGuestData();
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        writeCachedUser(u);
        return loadUserSessions();
      })
      .catch(() => {
        // Only clear session if tokens were actually invalidated (401/403)
        if (!getStoredToken() && !getStoredRefreshToken()) {
          clearAuthTokens();
          writeCachedUser(null);
          setUser(null);
          loadGuestData();
        }
      });
  }, [loadGuestData, loadUserSessions]);

  async function handleSelectSession(id: string) {
    setActiveSessionId(id);
    if (!user) return;
    const res = await api.getSessionSolves(id);
    setSolves(res.solves);
    setStats(res.stats);
  }

  async function handleCreateSession(name: string) {
    if (!user) return;
    const created = await api.createSession(name);
    await loadUserSessions(created.id);
  }

  async function handleDeleteSession(id: string) {
    if (!user) return;
    await api.deleteSession(id);
    await loadUserSessions();
  }

  async function handleSaveSolve(
    rawMs: number,
    penalty: SolvePenalty,
    usedScramble: string,
    inspectionMs?: number | null
  ) {
    const sessionId = user ? activeSessionId : 'guest';
    const tempId = user ? `temp-${crypto.randomUUID()}` : crypto.randomUUID();
    const next: SolveDto = {
      id: tempId,
      sessionId,
      eventType: '333',
      rawMs,
      penalty,
      effectiveMs: penalty === 'DNF' ? null : penalty === 'PLUS2' ? rawMs + 2000 : rawMs,
      scramble: usedScramble,
      inspectionMs: inspectionMs ?? null,
      ao5Ms: null,
      ao5Dnf: false,
      ao12Ms: null,
      ao12Dnf: false,
      createdAt: new Date().toISOString(),
    };

    // Optimistic UI update: hiển thị ngay trên FE trước khi sync ngầm xuống BE
    const computed = recomputeSolves([next, ...solvesRef.current]);
    solvesRef.current = computed.solves;
    setSolves(computed.solves);
    setStats(computed.stats);
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, solveCount: computed.solves.length } : s))
    );

    if (!user) {
      localStorage.setItem(GUEST_SOLVES_KEY, JSON.stringify(computed.solves));
      return;
    }

    const createPromise = api
      .createSolve({
        sessionId,
        rawMs,
        penalty,
        scramble: usedScramble,
        inspectionMs: inspectionMs ?? null,
      })
      .catch(() => null);

    pendingCreatesRef.current.set(tempId, createPromise);
    const saved = await createPromise;
    pendingCreatesRef.current.delete(tempId);

    if (deletedTempIdsRef.current.has(tempId)) {
      return;
    }

    if (!saved) {
      // Rollback nếu lưu BE thất bại
      if (activeSessionIdRef.current === sessionId) {
        const rolledBack = recomputeSolves(solvesRef.current.filter((s) => s.id !== tempId));
        solvesRef.current = rolledBack.solves;
        setSolves(rolledBack.solves);
        setStats(rolledBack.stats);
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, solveCount: rolledBack.solves.length } : s))
        );
      }
      return;
    }

    // Thay tempId bằng id thật từ DB, giữ nguyên penalty nếu user đã kịp chỉnh +2/DNF
    if (activeSessionIdRef.current === sessionId) {
      const synced = solvesRef.current.map((s) =>
        s.id === tempId ? { ...s, id: saved.id, createdAt: saved.createdAt } : s
      );
      solvesRef.current = synced;
      setSolves(synced);
    }
  }

  async function handleUpdatePenalty(solveId: string, penalty: SolvePenalty) {
    const updated = solvesRef.current.map((s) => (s.id === solveId ? { ...s, penalty } : s));
    const computed = recomputeSolves(updated);
    solvesRef.current = computed.solves;
    setSolves(computed.solves);
    setStats(computed.stats);

    if (!user) {
      localStorage.setItem(GUEST_SOLVES_KEY, JSON.stringify(computed.solves));
      return;
    }

    let targetId = solveId;
    if (solveId.startsWith('temp-')) {
      const pending = pendingCreatesRef.current.get(solveId);
      if (!pending) return;
      const created = await pending;
      if (!created || deletedTempIdsRef.current.has(solveId)) return;
      targetId = created.id;
    }

    await api.updateSolve(targetId, { penalty }).catch(() => {});
  }

  async function handleTagSolveCombo(solveId: string, ollCaseId: string, pllCaseId: string) {
    const target = solvesRef.current.find((s) => s.id === solveId);
    const updatedList = solvesRef.current.map((s) =>
      s.id === solveId ? { ...s, ollCaseId, pllCaseId } : s
    );
    solvesRef.current = updatedList;
    setSolves(updatedList);

    if (!user) {
      localStorage.setItem(GUEST_SOLVES_KEY, JSON.stringify(updatedList));
      return;
    }

    let targetId = solveId;
    if (solveId.startsWith('temp-')) {
      const pending = pendingCreatesRef.current.get(solveId);
      if (!pending) return;
      const created = await pending;
      if (!created || deletedTempIdsRef.current.has(solveId)) return;
      targetId = created.id;
    }

    await api
      .updateSolve(targetId, {
        penalty: target?.penalty ?? 'OK',
        ollCaseId,
        pllCaseId,
      })
      .catch(() => {});
  }

  async function handleDeleteSolve(solveId: string) {
    const sessionId = user ? activeSessionId : 'guest';
    const filtered = solvesRef.current.filter((s) => s.id !== solveId);
    const computed = recomputeSolves(filtered);
    solvesRef.current = computed.solves;
    setSolves(computed.solves);
    setStats(computed.stats);
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, solveCount: computed.solves.length } : s))
    );

    if (!user) {
      localStorage.setItem(GUEST_SOLVES_KEY, JSON.stringify(computed.solves));
      return;
    }

    if (solveId.startsWith('temp-')) {
      deletedTempIdsRef.current.add(solveId);
      const pending = pendingCreatesRef.current.get(solveId);
      if (pending) {
        const created = await pending;
        if (created) {
          await api.deleteSolve(created.id).catch(() => {});
        }
      }
      deletedTempIdsRef.current.delete(solveId);
      return;
    }

    await api.deleteSolve(solveId).catch(() => {});
  }

  function handleLogout() {
    const refreshToken = getStoredRefreshToken();
    void api.logout(refreshToken).catch(() => {});
    clearAuthTokens();
    writeCachedUser(null);
    try {
      sessionStorage.removeItem(ROLE_MODE_KEY);
    } catch {
      // ignore storage errors
    }
    setUser(null);
    setRoleMode('admin');
    if (route.screen === 'admin') navigate(ROUTES.timer, { replace: true });
    loadGuestData();
  }

  function go(path: string) {
    setMobileMenuOpen(false);
    if (path === ROUTES.whatsNew) {
      setHasUnreadWhatsNew(false);
      markWhatsNewSeen();
    }
    navigate(path);
  }

  const isDailyActive = route.screen === 'leaderboard' && route.scope === 'daily';
  const isLeaderboardActive = route.screen === 'leaderboard' && route.scope !== 'daily';
  const isComboActive = route.screen === 'handbook' && route.subview === 'combo';
  const isZbllActive = route.screen === 'handbook' && route.subview !== 'combo' && route.category === 'zbll';
  const isCfopActive = route.screen === 'handbook' && route.subview !== 'combo' && route.category !== 'zbll';

  const practiceItems: Array<{
    id: string;
    label: string;
    path: string;
    active: boolean;
    icon: typeof Timer;
    badge?: string;
  }> = [
    { id: 'cfop', label: 'Cẩm nang CFOP', path: ROUTES.cfop, active: isCfopActive, icon: BookOpen },
    { id: 'zbll', label: 'Công thức ZBLL', path: ROUTES.cfopCategory('zbll'), active: isZbllActive, icon: Layers, badge: 'Mới' },
    { id: 'daily-oll-pll', label: 'OLL + PLL Daily', path: ROUTES.cfopDaily, active: route.screen === 'daily-oll-pll', icon: Sparkles },
    { id: 'combo', label: 'Combo OLL + PLL', path: ROUTES.cfopCombo, active: isComboActive, icon: Flame },
    { id: 'splits', label: 'Đo 4 pha CFOP', path: ROUTES.cfopSplits, active: route.screen === 'cfop-splits', icon: BarChart3 },
    { id: 'cfop-lab', label: 'CFOP Lab', path: ROUTES.cfopLab, active: route.screen === 'cfop-lab', icon: FlaskConical },
    { id: 'solves', label: 'Quản lý lượt giải', path: ROUTES.solves, active: route.screen === 'solves', icon: ListOrdered },
    { id: 'analytics', label: 'Phân tích người chơi', path: ROUTES.analytics, active: route.screen === 'analytics', icon: Activity },
  ];

  const isAnyPracticeActive = practiceItems.some((item) => item.active);

  const sidebarGroups: Array<{
    label: string;
    items: Array<{
      id: string;
      label: string;
      path: string;
      active: boolean;
      icon: typeof Timer;
      badge?: string;
      dot?: boolean;
    }>;
  }> = [
    {
      label: 'Thi đấu & Xếp hạng',
      items: [
        { id: 'daily', label: 'Daily Ao5', path: ROUTES.daily, active: isDailyActive, icon: Calendar },
        { id: 'solo', label: 'Solo 1v1', path: ROUTES.solo, active: route.screen === 'solo', icon: Swords },
        { id: 'leaderboard', label: 'Bảng xếp hạng', path: ROUTES.leaderboard, active: isLeaderboardActive, icon: Trophy },
      ],
    },
    {
      label: 'Hệ thống',
      items: [
        {
          id: 'whats-new',
          label: 'Tính năng mới',
          path: ROUTES.whatsNew,
          active: route.screen === 'whats-new',
          icon: Sparkles,
          dot: hasUnreadWhatsNew,
        },
        ...(isAdmin
          ? [{ id: 'admin', label: 'Quản trị Admin', path: ROUTES.admin, active: route.screen === 'admin', icon: Shield }]
          : []),
      ],
    },
  ];

  return (
    <RealtimeProvider userId={user?.id ?? null}>
    <GlobalInviteToast onAcceptAndNavigate={() => navigate(ROUTES.solo)} />
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Left Sidebar — Pattern 4: Hover-to-Peek + Pin (Arc / Figma style) */}
      <div
        className={`hidden md:block shrink-0 relative z-40 transition-[width,opacity] duration-300 ease-[cubic-bezier(0.25,0.8,0.25,1)] ${
          sidebarPinned ? 'w-64' : 'w-[72px]'
        } ${focusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
      >
        <aside
          className={`app-sidebar fixed left-0 top-0 bottom-0 z-40 flex flex-col justify-between transition-[width,padding,box-shadow] duration-300 ease-[cubic-bezier(0.25,0.8,0.25,1)] ${
            sidebarExpanded
              ? `w-64 p-3.5 ${!sidebarPinned ? 'shadow-2xl' : ''}`
              : 'w-[72px] p-2.5'
          }`}
        >
          <div className="space-y-4 overflow-y-auto overflow-x-hidden pr-0.5">
            {/* Brand Logo + Pin Button (smoothly fades in when expanded) */}
            <div className="flex items-center justify-between gap-2 min-h-[40px] px-1">
              <button
                type="button"
                onClick={() => go(ROUTES.timer)}
                title="RubikTrainer"
                className="flex items-center gap-2.5 text-left cursor-pointer min-w-0 py-1 focus:outline-none"
              >
                <div className="grid grid-cols-2 gap-0.5 p-1.5 bg-zinc-900 rounded-xl shadow-sm shrink-0">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#ef4444]" />
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#3b82f6]" />
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#facc15]" />
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#22c55e]" />
                </div>
                <div
                  className={`min-w-0 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.25,0.8,0.25,1)] ${
                    sidebarExpanded ? 'opacity-100 max-w-[168px]' : 'opacity-0 max-w-0'
                  }`}
                >
                  <h1 className="app-brand-title text-[15px] font-black tracking-tight leading-none whitespace-nowrap">
                    RUBIKTRAINER
                  </h1>
                  <span className="text-[11px] font-semibold text-zinc-500 block mt-0.5 whitespace-nowrap">
                    Speedcubing Studio
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={toggleSidebarPinned}
                className={`p-1.5 rounded-lg transition-all duration-[400ms] shrink-0 cursor-pointer ${
                  sidebarExpanded ? 'opacity-100 scale-100' : 'opacity-0 scale-75 pointer-events-none w-0 p-0 overflow-hidden'
                } ${
                  sidebarPinned
                    ? 'bg-indigo-600/15 text-indigo-600'
                    : 'text-zinc-500 hover:bg-zinc-500/10 hover:text-zinc-900'
                }`}
                title={sidebarPinned ? 'Bỏ ghim (tự thu khi rê chuột ra)' : 'Ghim cố định Sidebar'}
                aria-label={sidebarPinned ? 'Bỏ ghim Sidebar' : 'Ghim Sidebar'}
              >
                {sidebarPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
              </button>
            </div>

            {/* Grouped Feature Tabs */}
            <nav className="space-y-3.5">
              {/* Main: WCA Timer + Collapsible Luyện tập Hub */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => go(ROUTES.timer)}
                  title="WCA Timer"
                  className={`app-nav-pill w-full text-xs flex items-center justify-between relative whitespace-nowrap overflow-hidden px-3 py-2 ${
                    route.screen === 'timer' ? 'is-active' : ''
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Timer className="w-4 h-4 shrink-0" />
                    <span
                      className={`transition-all duration-[450ms] ease-[cubic-bezier(0.25,0.8,0.25,1)] truncate ${
                        sidebarExpanded ? 'opacity-100 max-w-[140px]' : 'opacity-0 max-w-0'
                      }`}
                    >
                      WCA Timer
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPracticeMenuOpen((o) => !o)}
                  title="Luyện tập (CFOP, ZBLL, Combo, Lab, Phân tích)"
                  className={`app-nav-pill w-full text-xs flex items-center justify-between relative whitespace-nowrap overflow-hidden px-3 py-2 ${
                    isAnyPracticeActive ? 'is-active' : ''
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Dumbbell className="w-4 h-4 shrink-0" />
                    <span
                      className={`transition-all duration-[450ms] ease-[cubic-bezier(0.25,0.8,0.25,1)] truncate ${
                        sidebarExpanded ? 'opacity-100 max-w-[140px]' : 'opacity-0 max-w-0'
                      }`}
                    >
                      Luyện tập
                    </span>
                  </span>
                  {sidebarExpanded && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                        practiceMenuOpen || isAnyPracticeActive ? 'rotate-180' : ''
                      }`}
                    />
                  )}
                </button>

                {sidebarExpanded && (practiceMenuOpen || isAnyPracticeActive) && (
                  <div className="pl-3 ml-2 border-l-2 border-zinc-300/60 space-y-1 pt-0.5">
                    {practiceItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => go(item.path)}
                          title={item.label}
                          className={`app-nav-pill w-full text-xs flex items-center justify-between relative whitespace-nowrap overflow-hidden px-2.5 py-1.5 ${
                            item.active ? 'is-active' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && !item.active && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-purple-500/15 text-purple-600 shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {sidebarGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <div className="h-4 flex items-center px-2.5 overflow-hidden">
                    {sidebarExpanded ? (
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 whitespace-nowrap transition-opacity duration-[450ms] opacity-100">
                        {group.label}
                      </span>
                    ) : (
                      <div className="w-full border-t border-zinc-300/60" />
                    )}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go(item.path)}
                        title={item.label}
                        className={`app-nav-pill w-full text-xs flex items-center justify-between relative whitespace-nowrap overflow-hidden px-3 py-2 ${
                          item.active ? 'is-active' : ''
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span
                            className={`transition-all duration-[450ms] ease-[cubic-bezier(0.25,0.8,0.25,1)] truncate ${
                              sidebarExpanded ? 'opacity-100 max-w-[140px]' : 'opacity-0 max-w-0'
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        {item.id === 'solo' && <SoloNavBadge />}
                        {item.dot && (
                          <span
                            className={`flex h-2 w-2 shrink-0 ${
                              sidebarExpanded ? 'relative' : 'absolute top-1.5 right-1.5'
                            }`}
                          >
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                          </span>
                        )}
                        {!item.dot && item.badge && !item.active && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-black bg-orange-500/15 text-orange-600 shrink-0 transition-opacity duration-[400ms] ${
                              sidebarExpanded ? 'opacity-100' : 'opacity-0 w-0 px-0 overflow-hidden'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>

          {/* Sidebar Footer: Appearance + User / Auth */}
          <div className="pt-3 border-t border-zinc-200/70 space-y-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              title={activeTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label={activeTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className={`app-nav-pill w-full py-2 text-xs flex items-center whitespace-nowrap overflow-hidden ${
                sidebarExpanded ? 'px-3 justify-between' : 'px-0 justify-center'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {activeTheme === 'dark' ? (
                  <Sun className="w-4 h-4 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 shrink-0" />
                )}
                {sidebarExpanded && (
                  <span>{activeTheme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}</span>
                )}
              </span>
              {sidebarExpanded && (
                <span className="text-[10px] font-semibold opacity-60">
                  {activeTheme === 'dark' ? 'Dark' : 'Light'}
                </span>
              )}
            </button>

            {user ? (
              sidebarExpanded ? (
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="app-user-chip px-2.5 py-1.5 text-xs font-bold flex items-center gap-1.5 min-w-0 flex-1">
                    <UserIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{user.displayName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="neo-btn bg-white p-2 shrink-0"
                    title="Đăng xuất"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="app-user-chip w-9 h-9 text-xs font-black flex items-center justify-center"
                    title={user.displayName}
                  >
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                </div>
              )
            ) : (
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                title="Đăng nhập / Đăng ký"
                className={`neo-btn w-full py-2 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  sidebarExpanded ? 'px-3' : 'px-0'
                }`}
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                {sidebarExpanded && <span>Đăng nhập / Đăng ký</span>}
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Top Header */}
      <header
        className={`app-header md:hidden sticky top-0 z-30 px-3 py-2.5 flex items-center justify-between gap-2 transition-opacity duration-200 ${
          focusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="neo-btn bg-white min-h-[40px] min-w-[40px] p-2 flex items-center justify-center relative"
            aria-label="Mở menu tính năng"
          >
            <Menu className="w-4 h-4" />
            {hasUnreadWhatsNew && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => go(ROUTES.timer)}
            className="flex items-center gap-2 cursor-pointer"
          >
            <div className="grid grid-cols-2 gap-0.5 p-1 bg-zinc-900 rounded-lg">
              <span className="w-2 h-2 rounded-[2px] bg-[#ef4444]" />
              <span className="w-2 h-2 rounded-[2px] bg-[#3b82f6]" />
              <span className="w-2 h-2 rounded-[2px] bg-[#facc15]" />
              <span className="w-2 h-2 rounded-[2px] bg-[#22c55e]" />
            </div>
            <span className="app-brand-title text-sm font-black tracking-tight">RUBIKTRAINER</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleDarkMode}
            className="neo-btn bg-white min-h-[40px] min-w-[40px] p-2 flex items-center justify-center"
            title={activeTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            aria-label={activeTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          >
            {activeTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {user ? (
            <>
              <span className="app-user-chip px-2.5 py-1 text-xs font-bold max-w-[110px] truncate">
                {user.displayName}
              </span>
              <button onClick={handleLogout} className="neo-btn bg-white p-1.5" title="Đăng xuất">
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuth(true)}
              className="neo-btn min-h-[40px] px-3.5 py-2 text-xs flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
            >
              <LogIn className="w-3.5 h-3.5" /> Đăng nhập
            </button>
          )}
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu tính năng"
            className="app-sidebar w-64 max-w-[82vw] h-full p-4 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="app-brand-title text-sm font-black">TẤT CẢ TÍNH NĂNG</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Đóng menu"
                  className="neo-btn bg-white min-h-[40px] min-w-[40px] p-2 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => go(ROUTES.timer)}
                    className={`app-nav-pill w-full px-3 py-2.5 min-h-[40px] text-xs flex items-center gap-2.5 ${
                      route.screen === 'timer' ? 'is-active' : ''
                    }`}
                  >
                    <Timer className="w-4 h-4 shrink-0" />
                    <span>WCA Timer</span>
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    Luyện tập
                  </div>
                  {practiceItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go(item.path)}
                        className={`app-nav-pill w-full px-3 py-2.5 min-h-[40px] text-xs flex items-center justify-between gap-2 ${
                          item.active ? 'is-active' : ''
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge && !item.active && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-purple-500/15 text-purple-600">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {sidebarGroups.map((group) => (
                  <div key={group.label} className="space-y-1">
                    <div className="px-2 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => go(item.path)}
                          className={`app-nav-pill w-full px-3 py-2.5 min-h-[40px] text-xs flex items-center justify-between gap-2 ${
                            item.active ? 'is-active' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {item.dot && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area (Wide Full-Viewport Container) */}
      <main className="flex-1 min-w-0 max-w-[1520px] w-full mx-auto px-3 pt-3 pb-24 md:px-6 md:py-5">
        {route.screen === 'timer' && (
          <TimerView
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onCreateSession={handleCreateSession}
            onDeleteSession={handleDeleteSession}
            scramble={scramble}
            onNewScramble={() => setScramble(generateScramble3x3())}
            solves={solves}
            stats={stats}
            onSaveSolve={handleSaveSolve}
            onUpdatePenalty={handleUpdatePenalty}
            onDeleteSolve={handleDeleteSolve}
            onTagSolveCombo={handleTagSolveCombo}
            isGuest={!user}
            playerName={user?.displayName ?? 'Cuber'}
            onFocusModeChange={setFocusMode}
            onOpenDaily={() => go(ROUTES.daily)}
            onOpenHandbookCategory={(cat) => navigate(ROUTES.cfopCategory(cat))}
          />
        )}

        <Suspense
          fallback={
            <div className="neo-card p-8 text-center text-sm font-black text-zinc-600">
              Đang tải màn hình...
            </div>
          }
        >
          {route.screen === 'solves' && (
            <SolvesManagerView
              user={user}
              sessions={sessions}
              localSolves={solves}
              onMutateLocalPenalty={handleUpdatePenalty}
              onDeleteLocalSolve={handleDeleteSolve}
              onRemoteMutated={async () => {
                if (activeSessionId && activeSessionId !== 'loading' && activeSessionId !== 'guest') {
                  try {
                    const res = await api.getSessionSolves(activeSessionId);
                    solvesRef.current = res.solves;
                    setSolves(res.solves);
                    setStats(res.stats);
                  } catch {
                    // ignore
                  }
                }
              }}
            />
          )}

          {route.screen === 'leaderboard' && (
            <LeaderboardView
              user={user}
              onRequireLogin={() => setShowAuth(true)}
              scope={route.scope}
              onScopeChange={(next) =>
                navigate(
                  next === 'daily'
                    ? ROUTES.daily
                    : next === 'personal'
                      ? ROUTES.leaderboardPersonal
                      : ROUTES.leaderboard
                )
              }
            />
          )}

          {route.screen === 'solo' && (
            <SoloBattleView
              user={user}
              onRequireLogin={() => setShowAuth(true)}
              initialWatchCode={route.watchCode}
              onFocusModeChange={setFocusMode}
            />
          )}

          {route.screen === 'handbook' && (
            <HandbookView
              user={user}
              initialCategory={route.category}
              subview={route.subview}
              timerSolves={solves}
              onTagSolveCombo={handleTagSolveCombo}
              onNavigateRoute={(path) => navigate(path)}
            />
          )}

          {route.screen === 'daily-oll-pll' && <DailyOllPllView user={user} />}

          {route.screen === 'cfop-splits' && <CfopSplitTimerView />}

          {route.screen === 'cfop-lab' && (
            <CfopLabView recentSolves={solves} onNavigate={(path) => navigate(path)} />
          )}

          {route.screen === 'analytics' && (
            <PlayerAnalyticsView
              user={user}
              onRequireLogin={() => setShowAuth(true)}
              onNavigate={(path) => navigate(path)}
            />
          )}

          {route.screen === 'whats-new' && (
            <WhatsNewView onNavigate={(path) => navigate(path)} />
          )}

          {route.screen === 'admin' && isAdmin && user && (
            <AdminDashboardView
              currentUser={user}
              activeTheme={activeTheme}
              onChangeTheme={handleThemeChange}
            />
          )}
        </Suspense>
      </main>

      {/* Mobile Fixed Bottom Navigation (fades out cleanly in True Focus Mode) */}
      <nav
        className={`app-mobile-nav md:hidden fixed bottom-0 inset-x-0 z-40 px-2 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] transition-opacity duration-200 ${
          focusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className={`grid gap-1.5 max-w-md mx-auto ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'}`}>
          <button
            type="button"
            onClick={() => navigate(ROUTES.timer)}
            className={`app-nav-pill min-h-[44px] py-2.5 px-1 text-[11px] flex items-center justify-center gap-1 ${
              route.screen === 'timer' ? 'is-active' : ''
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" /> Timer
          </button>
          <button
            type="button"
            onClick={() => navigate(ROUTES.solo)}
            className={`app-nav-pill min-h-[44px] py-2.5 px-1 text-[11px] flex items-center justify-center gap-1 ${
              route.screen === 'solo' ? 'is-active' : ''
            }`}
          >
            <Swords className="w-3.5 h-3.5 shrink-0" /> Solo <SoloNavBadge />
          </button>
          <button
            type="button"
            onClick={() => navigate(ROUTES.daily)}
            className={`app-nav-pill min-h-[44px] py-2.5 px-1 text-[11px] flex items-center justify-center gap-1 ${
              route.screen === 'leaderboard' ? 'is-active' : ''
            }`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" /> BXH
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`app-nav-pill min-h-[44px] py-2.5 px-1 text-[11px] flex items-center justify-center gap-1 ${
              isAnyPracticeActive ? 'is-active' : ''
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5 shrink-0" /> Luyện tập
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate(ROUTES.admin)}
              className={`app-nav-pill min-h-[44px] py-2.5 px-1 text-[11px] flex items-center justify-center gap-1 ${
                route.screen === 'admin' ? 'is-active' : ''
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" /> Admin
            </button>
          )}
        </div>
      </nav>

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={(u, chosenMode) => {
            setUser(u);
            writeCachedUser(u);
            const effectiveMode: LoginRoleMode =
              u.role === USER_ROLE.ADMIN ? chosenMode : 'user';
            setRoleMode(effectiveMode);
            try {
              sessionStorage.setItem(ROLE_MODE_KEY, effectiveMode);
            } catch {
              // ignore storage errors
            }
            navigate(effectiveMode === 'admin' ? ROUTES.admin : ROUTES.timer);
            void loadUserSessions();
          }}
        />
      )}
    </div>
    </RealtimeProvider>
  );
}
