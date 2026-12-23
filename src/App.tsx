import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Timer, Trophy, Swords, BookOpen, LogIn, LogOut, User as UserIcon, Shield, Palette } from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './lib/api';
import { generateScramble3x3 } from './lib/cubeEngine';
import {
  applyUiTheme,
  getCachedUiTheme,
  isValidUiTheme,
  type UiThemeId,
} from './lib/themes';
import { TimerView } from './components/TimerView';
import { AuthModal, type LoginRoleMode } from './components/AuthModal';
import type { CfopCategoryKey } from './data/cfopHandbook';

const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);
const SoloBattleView = lazy(() =>
  import('./components/SoloBattleView').then((m) => ({ default: m.SoloBattleView }))
);
const HandbookView = lazy(() =>
  import('./components/HandbookView').then((m) => ({ default: m.HandbookView }))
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
  const [initialWatchCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('watch');
      return code ? code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : null;
    } catch {
      return null;
    }
  });
  const [tab, setTab] = useState<'timer' | 'leaderboard' | 'solo' | 'handbook' | 'admin'>(() =>
    initialWatchCode ? 'solo' : 'timer'
  );
  const [user, setUser] = useState<UserDto | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [handbookInitialCat, setHandbookInitialCat] = useState<CfopCategoryKey | null>(null);
  const [roleMode, setRoleMode] = useState<LoginRoleMode>(() => {
    try {
      return sessionStorage.getItem(ROLE_MODE_KEY) === 'user' ? 'user' : 'admin';
    } catch {
      return 'admin';
    }
  });
  const isAdmin = user?.role === USER_ROLE.ADMIN && roleMode === 'admin';
  const [showAuth, setShowAuth] = useState(false);
  const [activeTheme, setActiveTheme] = useState<UiThemeId>(() => getCachedUiTheme());

  const [scramble, setScramble] = useState(() => generateScramble3x3());
  const [sessions, setSessions] = useState<SessionDto[]>([
    { id: 'guest', name: '3x3x3 Local', eventType: '333', isDefault: true, solveCount: 0, createdAt: '' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState('guest');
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

  // Sync global UI theme on mount (fallback to cached / default Bento Glass)
  useEffect(() => {
    applyUiTheme(activeTheme);
    api
      .getActiveTheme()
      .then((res) => {
        if (isValidUiTheme(res.theme)) {
          setActiveTheme(res.theme);
          applyUiTheme(res.theme);
        }
      })
      .catch(() => {
        // Offline / backend unreachable: keep cached or default Bento Glass
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleThemeChange = useCallback(async (nextTheme: UiThemeId) => {
    const prevTheme = activeTheme;
    setActiveTheme(nextTheme);
    applyUiTheme(nextTheme);
    try {
      await api.adminUpdateTheme(nextTheme);
    } catch (err) {
      setActiveTheme(prevTheme);
      applyUiTheme(prevTheme);
      throw err;
    }
  }, [activeTheme]);

  // Bootstrap auth on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      loadGuestData();
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        return loadUserSessions();
      })
      .catch(() => {
        setStoredToken(null);
        loadGuestData();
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

  async function handleSaveSolve(rawMs: number, penalty: SolvePenalty, usedScramble: string) {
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
    setStoredToken(null);
    try {
      sessionStorage.removeItem(ROLE_MODE_KEY);
    } catch {
      // ignore storage errors
    }
    setUser(null);
    setRoleMode('admin');
    if (tab === 'admin') setTab('timer');
    loadGuestData();
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Theme-Reactive Navbar (fades out cleanly in True Focus Mode) */}
      <header
        className={`app-header sticky top-0 z-30 px-3 md:px-5 py-2.5 md:py-3 transition-opacity duration-200 ${
          focusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 md:gap-3">
          {/* Brand Logo (Rubik 6-color mini grid) */}
          <div className="flex items-center gap-2.5">
            <div className="grid grid-cols-2 gap-0.5 p-1.5 bg-zinc-900 rounded-xl shadow-sm">
              <span className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-[2px] bg-[#ef4444]" />
              <span className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-[2px] bg-[#3b82f6]" />
              <span className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-[2px] bg-[#facc15]" />
              <span className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-[2px] bg-[#22c55e]" />
            </div>
            <div>
              <h1 className="app-brand-title text-sm md:text-base font-black tracking-tight leading-none">
                RUBIKTRAINER
              </h1>
              <span className="hidden sm:inline text-[11px] font-semibold text-zinc-500">
                WCA Timer • BXH • Solo 1v1 • Cẩm nang
              </span>
            </div>
          </div>

          {/* Desktop Navigation Pills */}
          <nav className="app-nav-shell hidden md:flex items-center gap-1">
            <button
              onClick={() => setTab('timer')}
              className={`app-nav-pill px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                tab === 'timer' ? 'is-active' : ''
              }`}
            >
              <Timer className="w-3.5 h-3.5" /> Timer
            </button>
            <button
              onClick={() => setTab('leaderboard')}
              className={`app-nav-pill px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                tab === 'leaderboard' ? 'is-active' : ''
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> BXH
            </button>
            <button
              onClick={() => setTab('solo')}
              className={`app-nav-pill px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                tab === 'solo' ? 'is-active' : ''
              }`}
            >
              <Swords className="w-3.5 h-3.5" /> Solo 1v1
            </button>
            <button
              onClick={() => setTab('handbook')}
              className={`app-nav-pill px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                tab === 'handbook' ? 'is-active' : ''
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Cẩm nang
            </button>
            {isAdmin && (
              <button
                onClick={() => setTab('admin')}
                className={`app-nav-pill px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                  tab === 'admin' ? 'is-active' : ''
                }`}
              >
                <Shield className="w-3.5 h-3.5" /> Admin
              </button>
            )}
          </nav>

          {/* Auth Controls */}
          <div className="flex items-center gap-1.5 md:gap-2">
            {isAdmin && tab !== 'admin' && (
              <button
                onClick={() => setTab('admin')}
                className="neo-btn bg-white px-2.5 py-1.5 text-xs hidden lg:flex items-center gap-1.5"
                title="Đổi mẫu giao diện trong trang Admin"
              >
                <Palette className="w-3.5 h-3.5" /> Giao diện
              </button>
            )}
            {user ? (
              <>
                <div className="app-user-chip px-2.5 md:px-3 py-1 md:py-1.5 text-xs font-bold flex items-center gap-1.5 max-w-[130px] md:max-w-none truncate">
                  <UserIcon className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{user.displayName}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="neo-btn bg-white px-2 md:px-2.5 py-1 md:py-1.5 text-xs flex items-center gap-1"
                  title="Đăng xuất"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="neo-btn px-3 md:px-3.5 py-1.5 text-xs flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                <LogIn className="w-3.5 h-3.5 md:w-4 md:h-4" /> Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-3 pt-3 pb-24 md:p-4 flex-1">
        {tab === 'timer' && (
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
            isGuest={!user}
            playerName={user?.displayName ?? 'Cuber'}
            onFocusModeChange={setFocusMode}
            onOpenHandbookCategory={(cat) => {
              setHandbookInitialCat(cat);
              setTab('handbook');
            }}
          />
        )}

        <Suspense
          fallback={
            <div className="neo-card p-8 text-center text-sm font-black text-zinc-600">
              Đang tải màn hình...
            </div>
          }
        >
          {tab === 'leaderboard' && (
            <LeaderboardView user={user} onRequireLogin={() => setShowAuth(true)} />
          )}

          {tab === 'solo' && (
            <SoloBattleView
              user={user}
              onRequireLogin={() => setShowAuth(true)}
              initialWatchCode={initialWatchCode}
            />
          )}

          {tab === 'handbook' && (
            <HandbookView user={user} initialCategory={handbookInitialCat} />
          )}

          {tab === 'admin' && isAdmin && user && (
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
            onClick={() => setTab('timer')}
            className={`app-nav-pill py-2 px-1 text-[11px] flex items-center justify-center gap-1 ${
              tab === 'timer' ? 'is-active' : ''
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" /> Timer
          </button>
          <button
            onClick={() => setTab('solo')}
            className={`app-nav-pill py-2 px-1 text-[11px] flex items-center justify-center gap-1 ${
              tab === 'solo' ? 'is-active' : ''
            }`}
          >
            <Swords className="w-3.5 h-3.5 shrink-0" /> Solo
          </button>
          <button
            onClick={() => setTab('leaderboard')}
            className={`app-nav-pill py-2 px-1 text-[11px] flex items-center justify-center gap-1 ${
              tab === 'leaderboard' ? 'is-active' : ''
            }`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" /> BXH
          </button>
          <button
            onClick={() => setTab('handbook')}
            className={`app-nav-pill py-2 px-1 text-[11px] flex items-center justify-center gap-1 ${
              tab === 'handbook' ? 'is-active' : ''
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" /> CFOP
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab('admin')}
              className={`app-nav-pill py-2 px-1 text-[11px] flex items-center justify-center gap-1 ${
                tab === 'admin' ? 'is-active' : ''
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
            const effectiveMode: LoginRoleMode =
              u.role === USER_ROLE.ADMIN ? chosenMode : 'user';
            setRoleMode(effectiveMode);
            try {
              sessionStorage.setItem(ROLE_MODE_KEY, effectiveMode);
            } catch {
              // ignore storage errors
            }
            setTab(effectiveMode === 'admin' ? 'admin' : 'timer');
            void loadUserSessions();
          }}
        />
      )}
    </div>
  );
}
