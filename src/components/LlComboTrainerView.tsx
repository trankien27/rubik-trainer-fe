import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Box,
  Eye,
  EyeOff,
  Flame,
  RefreshCw,
  Shuffle,
  Sparkles,
  Tag,
  Target,
  Timer as TimerIcon,
  Trash2,
  TrendingDown,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import {
  ALL_OLL_CASES,
  ALL_PLL_CASES,
  OLL_BY_ID,
  PLL_BY_ID,
  buildComboSetupScramble,
  computeLlComboAnalytics,
  type ComboStatRow,
} from '../lib/llComboUtils';
import { OllPllTagModal } from './OllPllTagModal';
import type { LlComboSolveDto, SolveDto, SolvePenalty, UserDto } from '../types/api';

const Cube3DPreview = lazy(() =>
  import('./Cube3DPreview').then((m) => ({ default: m.Cube3DPreview }))
);

const LOCAL_COMBO_KEY = 'rubik_trainer_ll_combos_v1';

type DrillMode = 'random' | 'learned' | 'weakest' | 'targeted';

interface ActiveCombo {
  ollCaseId: string;
  pllCaseId: string;
  setupScramble: string;
}

interface LlComboTrainerViewProps {
  user: UserDto | null;
  learnedIds: Set<string>;
  timerSolves?: SolveDto[];
  onTagSolveCombo?: (solveId: string, ollCaseId: string, pllCaseId: string) => Promise<void>;
  onBack: () => void;
}

function loadLocalCombos(): LlComboSolveDto[] {
  try {
    const raw = localStorage.getItem(LOCAL_COMBO_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LlComboSolveDto[]) : [];
  } catch {
    return [];
  }
}

export function LlComboTrainerView({
  user,
  learnedIds,
  timerSolves = [],
  onTagSolveCombo,
  onBack,
}: LlComboTrainerViewProps) {
  const [solves, setSolves] = useState<LlComboSolveDto[]>(() => (user ? [] : loadLocalCombos()));
  const [recentTimerSolves, setRecentTimerSolves] = useState<SolveDto[]>(timerSolves);
  const [workspaceMode, setWorkspaceMode] = useState<'analytics' | 'drill'>('analytics');
  const [analyticsTab, setAnalyticsTab] = useState<'timer' | 'drill'>('timer');
  const [taggingSolve, setTaggingSolve] = useState<SolveDto | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(user));
  const [drillMode, setDrillMode] = useState<DrillMode>('random');
  const [targetedKey, setTargetedKey] = useState<string | null>(null);
  const [inspectionEnabled, setInspectionEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [randomAuf, setRandomAuf] = useState(true);
  const [blindMode, setBlindMode] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const [lastCompletedCombo, setLastCompletedCombo] = useState<ActiveCombo | null>(null);

  // Load history from backend when logged in (both LL Drill solves & real Timer solves across sessions)
  useEffect(() => {
    if (!user) {
      setSolves(loadLocalCombos());
      setRecentTimerSolves(timerSolves);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.getLlComboState().catch(() => ({ solves: loadLocalCombos() })),
      api.getRecentSolves(300).catch(() => timerSolves),
    ])
      .then(([comboRes, realSolves]) => {
        if (cancelled) return;
        setSolves(comboRes.solves);
        setRecentTimerSolves(realSolves.length > 0 ? realSolves : timerSolves);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, timerSolves]);

  // Persist guest drill solves locally
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(LOCAL_COMBO_KEY, JSON.stringify(solves.slice(0, 500)));
    } catch {
      // ignore storage errors
    }
  }, [solves, user]);

  // Convert tagged real Timer solves into LlComboSolveDto entries so they feed directly into Weakness Analytics
  const taggedTimerAsCombos = useMemo<LlComboSolveDto[]>(() => {
    return recentTimerSolves
      .filter((s) => Boolean(s.ollCaseId && s.pllCaseId))
      .map((s) => ({
        id: `timer-${s.id}`,
        ollCaseId: s.ollCaseId!,
        pllCaseId: s.pllCaseId!,
        setupScramble: s.scramble,
        rawMs: s.rawMs,
        inspectionMs: s.inspectionMs ?? null,
        penalty: s.penalty,
        effectiveMs: s.effectiveMs,
        createdAt: s.createdAt,
      }));
  }, [recentTimerSolves]);

  // Identify slowest untagged real Timer solves so user can 1-click tag their real scrambles
  const timerMeanMs = useMemo(() => {
    const valid = recentTimerSolves
      .map((s) => s.effectiveMs)
      .filter((x): x is number => x !== null);
    return valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null;
  }, [recentTimerSolves]);

  const slowUntaggedTimerSolves = useMemo(() => {
    return [...recentTimerSolves]
      .filter((s) => s.effectiveMs !== null && (!s.ollCaseId || !s.pllCaseId))
      .sort((a, b) => (b.effectiveMs ?? 0) - (a.effectiveMs ?? 0))
      .slice(0, 6);
  }, [recentTimerSolves]);

  // Separate apples-to-apples analytics:
  // 1) Pure LL Drill analytics (only OLL + PLL execution time)
  const drillAnalytics = useMemo(() => computeLlComboAnalytics(solves), [solves]);
  // 2) Full-solve Timer analytics (impact of OLL + PLL on full solve time vs session mean)
  const timerAnalytics = useMemo(
    () => computeLlComboAnalytics(taggedTimerAsCombos),
    [taggedTimerAsCombos]
  );

  const activeAnalytics = analyticsTab === 'timer' ? timerAnalytics : drillAnalytics;
  const topWeakCombos = useMemo(() => {
    const primary = drillAnalytics.comboRows.length > 0 ? drillAnalytics.comboRows : timerAnalytics.comboRows;
    return primary.slice(0, 5);
  }, [drillAnalytics.comboRows, timerAnalytics.comboRows]);

  async function handleSaveTimerTag(solve: SolveDto, ollId: string, pllId: string) {
    setRecentTimerSolves((prev) =>
      prev.map((s) => (s.id === solve.id ? { ...s, ollCaseId: ollId, pllCaseId: pllId } : s))
    );
    if (onTagSolveCombo) {
      await onTagSolveCombo(solve.id, ollId, pllId);
    } else if (user) {
      await api
        .updateSolve(solve.id, { penalty: solve.penalty, ollCaseId: ollId, pllCaseId: pllId })
        .catch(() => {});
    }
  }

  const pickNextCombo = useCallback(
    (mode: DrillMode, forceTargetKey?: string | null): ActiveCombo => {
      let ollId = ALL_OLL_CASES[0].item.id;
      let pllId = ALL_PLL_CASES[0].item.id;

      const tKey = forceTargetKey ?? targetedKey;
      if (mode === 'targeted' && tKey) {
        const [o, p] = tKey.split('__');
        if (OLL_BY_ID[o] && PLL_BY_ID[p]) {
          ollId = o;
          pllId = p;
        }
      } else if (mode === 'weakest' && topWeakCombos.length > 0) {
        const pick = topWeakCombos[Math.floor(Math.random() * topWeakCombos.length)];
        ollId = pick.ollCaseId;
        pllId = pick.pllCaseId;
      } else if (mode === 'learned') {
        const learnedOlls = ALL_OLL_CASES.filter((c) => learnedIds.has(c.item.id));
        const learnedPlls = ALL_PLL_CASES.filter((c) => learnedIds.has(c.item.id));
        const oPool = learnedOlls.length > 0 ? learnedOlls : ALL_OLL_CASES;
        const pPool = learnedPlls.length > 0 ? learnedPlls : ALL_PLL_CASES;
        ollId = oPool[Math.floor(Math.random() * oPool.length)].item.id;
        pllId = pPool[Math.floor(Math.random() * pPool.length)].item.id;
      } else {
        ollId = ALL_OLL_CASES[Math.floor(Math.random() * ALL_OLL_CASES.length)].item.id;
        pllId = ALL_PLL_CASES[Math.floor(Math.random() * ALL_PLL_CASES.length)].item.id;
      }

      const ollAlg = OLL_BY_ID[ollId]?.item.algorithm ?? '';
      const pllAlg = PLL_BY_ID[pllId]?.item.algorithm ?? '';
      return {
        ollCaseId: ollId,
        pllCaseId: pllId,
        setupScramble: buildComboSetupScramble(ollAlg, pllAlg, randomAuf),
      };
    },
    [learnedIds, randomAuf, targetedKey, topWeakCombos]
  );

  const [activeCombo, setActiveCombo] = useState<ActiveCombo>(() => pickNextCombo('random'));

  const handleFinishCombo = useCallback(
    async (
      rawMs: number,
      penalty: SolvePenalty,
      _splits?: number[],
      inspectionUsedMs?: number | null
    ) => {
      const finished = activeCombo;
      const eff = penalty === 'DNF' ? null : penalty === 'PLUS2' ? rawMs + 2000 : rawMs;
      const tempId = `temp-${crypto.randomUUID()}`;
      const optimistic: LlComboSolveDto = {
        id: tempId,
        ollCaseId: finished.ollCaseId,
        pllCaseId: finished.pllCaseId,
        setupScramble: finished.setupScramble,
        rawMs,
        inspectionMs: inspectionUsedMs ?? null,
        penalty,
        effectiveMs: eff,
        createdAt: new Date().toISOString(),
      };

      setSolves((prev) => [optimistic, ...prev]);
      setLastCompletedCombo(finished);
      setRevealed(false);
      setActiveCombo(pickNextCombo(drillMode));

      if (!user) return;
      try {
        const saved = await api.createLlComboSolve({
          ollCaseId: finished.ollCaseId,
          pllCaseId: finished.pllCaseId,
          setupScramble: finished.setupScramble,
          rawMs,
          inspectionMs: inspectionUsedMs ?? null,
          penalty,
        });
        setSolves((prev) => prev.map((s) => (s.id === tempId ? saved : s)));
      } catch {
        // keep optimistic record
      }
    },
    [activeCombo, drillMode, pickNextCombo, user]
  );

  const { phase, elapsedMs, inspectionLeft, inspectionPenalty, handlePressDown, handlePressUp } =
    useWcaTimer({
      inspectionEnabled,
      soundEnabled,
      onFinish: handleFinishCombo,
    });

  const latestSolve = solves[0] ?? null;

  async function handleUpdateLatestPenalty(penalty: SolvePenalty) {
    if (!latestSolve) return;
    const eff =
      penalty === 'DNF' ? null : penalty === 'PLUS2' ? latestSolve.rawMs + 2000 : latestSolve.rawMs;
    setSolves((prev) =>
      prev.map((s) => (s.id === latestSolve.id ? { ...s, penalty, effectiveMs: eff } : s))
    );
    if (user && !latestSolve.id.startsWith('temp-')) {
      await api.updateLlComboSolve(latestSolve.id, { penalty }).catch(() => {});
    }
  }

  async function handleDeleteSolve(id: string) {
    setSolves((prev) => prev.filter((s) => s.id !== id));
    if (user && !id.startsWith('temp-')) {
      await api.deleteLlComboSolve(id).catch(() => {});
    }
  }

  function startDrillForCombo(row: ComboStatRow) {
    setTargetedKey(row.key);
    setDrillMode('targeted');
    setRevealed(false);
    setActiveCombo(pickNextCombo('targeted', row.key));
    setWorkspaceMode('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const activeOll = OLL_BY_ID[activeCombo.ollCaseId]?.item;
  const activePll = PLL_BY_ID[activeCombo.pllCaseId]?.item;
  const lastOll = lastCompletedCombo ? OLL_BY_ID[lastCompletedCombo.ollCaseId]?.item : null;
  const lastPll = lastCompletedCombo ? PLL_BY_ID[lastCompletedCombo.pllCaseId]?.item : null;

  const timerColor =
    phase === 'HOLDING'
      ? 'text-[#ef4444]'
      : phase === 'READY'
        ? 'text-[#16a34a]'
        : phase === 'INSPECTING'
          ? inspectionLeft <= 3
            ? 'text-[#ef4444]'
            : 'text-[#f97316]'
          : 'text-zinc-900';

  const displayTime =
    phase === 'INSPECTING'
      ? inspectionPenalty === 'PLUS2'
        ? '+2'
        : `${Math.max(0, inspectionLeft)}`
      : phase === 'RUNNING' || phase === 'HOLDING' || phase === 'READY'
        ? formatMs(phase === 'HOLDING' || phase === 'READY' ? 0 : elapsedMs)
        : latestSolve
          ? formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty)
          : '0.00';

  return (
    <div className="space-y-4">
      {/* Clean Workspace Header + 2-Mode Switcher */}
      <div className="neo-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Cẩm nang
          </button>
          <div>
            <h2 className="text-base md:text-lg font-black tracking-tight flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-orange-500" />
              Combo OLL + PLL
            </h2>
            <p className="text-xs font-semibold text-zinc-500">
              {workspaceMode === 'analytics'
                ? 'Phân tích cặp combo OLL + PLL làm bạn chậm nhất'
                : 'Luyện lặp lại Setup ngược — đo Khảo sát + Tổng LL'}
            </p>
          </div>
        </div>

        {/* Clean 2-Mode Switcher: Phân tích điểm yếu vs Phòng Luyện */}
        <div className="inline-flex p-1 rounded-xl bg-zinc-500/8 gap-1">
          <button
            type="button"
            onClick={() => setWorkspaceMode('analytics')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              workspaceMode === 'analytics' ? 'shadow-xs' : 'text-zinc-600 hover:bg-white/60'
            }`}
            style={
              workspaceMode === 'analytics'
                ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                : undefined
            }
          >
            <BarChart3 className="w-3.5 h-3.5" /> Phân tích điểm yếu
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('drill')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              workspaceMode === 'drill' ? 'shadow-xs' : 'text-zinc-600 hover:bg-white/60'
            }`}
            style={
              workspaceMode === 'drill'
                ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                : undefined
            }
          >
            <Target className="w-3.5 h-3.5" /> Phòng Luyện (Drill)
          </button>
        </div>
      </div>

      {workspaceMode === 'drill' ? (
        /* FOCUSED DRILL WORKSPACE */
        <div className="max-w-3xl mx-auto space-y-3.5">
          {/* Drill Mode Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'random', label: 'Ngẫu nhiên (57×21)', icon: Shuffle },
                  { id: 'learned', label: 'Case đã thuộc', icon: Sparkles },
                  {
                    id: 'weakest',
                    label: `Top ${Math.min(5, topWeakCombos.length)} chậm nhất`,
                    icon: Target,
                    disabled: topWeakCombos.length === 0,
                  },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = drillMode === m.id;
                const isDisabled = 'disabled' in m && m.disabled;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      setDrillMode(m.id);
                      setTargetedKey(null);
                      setRevealed(false);
                      setActiveCombo(pickNextCombo(m.id));
                    }}
                    className={`neo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                      active ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {m.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceMode('analytics')}
              className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              Xem bảng điểm yếu →
            </button>
          </div>

          {/* Setup Scramble Card */}
          <div className="neo-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-black"
                  style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                >
                  {drillMode === 'targeted'
                    ? 'LUYỆN CẶP CHỈ ĐỊNH'
                    : drillMode === 'weakest'
                      ? 'DRILL TOP CHẬM NHẤT'
                      : 'SETUP NGƯỢC TỪ KHỐI ĐÃ GIẢI'}
                </span>
                <span className="text-[11px] font-bold text-zinc-500">
                  Tráo từ khối giải sẵn (Vàng trên)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBlindMode((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1 ${
                    blindMode ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-700'
                  }`}
                  title="Ẩn tên OLL/PLL trước khi giải để tự nhận diện như thi thật"
                >
                  {blindMode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {blindMode ? 'Ẩn đáp án' : 'Hiện đáp án'}
                </button>
                <button
                  type="button"
                  onClick={() => setShow3D((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1 ${
                    show3D ? 'bg-sky-600 text-white' : 'bg-white text-zinc-700'
                  }`}
                >
                  <Box className="w-3 h-3" /> 3D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(false);
                    setActiveCombo(pickNextCombo(drillMode));
                  }}
                  className="neo-btn bg-[#facc15] text-zinc-900 px-2.5 py-1 text-[11px] flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Cặp khác
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 border border-zinc-200 font-mono text-sm md:text-base font-extrabold tracking-wide text-center select-all">
              {activeCombo.setupScramble}
            </div>

            {/* Target Case Reveal (Hidden in Blind Mode until clicked or solved) */}
            {(!blindMode || revealed) && activeOll && activePll ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="neo-card-sm p-2.5 flex items-center gap-2.5">
                  <img
                    src={activeOll.image}
                    alt={activeOll.label}
                    className="w-11 h-11 object-contain rounded-lg bg-white p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-amber-600">OLL</div>
                    <div className="text-xs font-black truncate">{activeOll.label}</div>
                    <div className="font-mono text-[10px] text-zinc-500 truncate">
                      {activeOll.algorithm}
                    </div>
                  </div>
                </div>
                <div className="neo-card-sm p-2.5 flex items-center gap-2.5">
                  <img
                    src={activePll.image}
                    alt={activePll.label}
                    className="w-11 h-11 object-contain rounded-lg bg-white p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-blue-600">PLL</div>
                    <div className="text-xs font-black truncate">{activePll.label}</div>
                    <div className="font-mono text-[10px] text-zinc-500 truncate">
                      {activePll.algorithm}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs text-zinc-500 px-1">
                <span>Đang ẩn OLL &amp; PLL để bạn tự khảo sát &amp; nhận diện trên khối thật.</span>
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="font-bold text-indigo-600 hover:underline cursor-pointer shrink-0 ml-2"
                >
                  Xem gợi ý
                </button>
              </div>
            )}

            {show3D && (
              <Suspense
                fallback={
                  <div className="h-[248px] flex items-center justify-center text-xs font-bold text-zinc-500">
                    Đang tải khối 3D...
                  </div>
                }
              >
                <Cube3DPreview algorithm={activeCombo.setupScramble} category="pll" mode="scramble" />
              </Suspense>
            )}
          </div>

          {/* WCA Timer Box */}
          <div className="neo-card p-6 md:p-8 flex flex-col items-center justify-between min-h-[260px] select-none">
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInspectionEnabled((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-600'
                  }`}
                  title="Bật để tự động đo Thời gian Khảo sát (Inspection ms)"
                >
                  <TimerIcon className="w-3.5 h-3.5" />
                  Khảo sát 15s: {inspectionEnabled ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  type="button"
                  onClick={() => setRandomAuf((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-xs ${
                    randomAuf ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-600'
                  }`}
                >
                  AUF ngẫu nhiên: {randomAuf ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  aria-label={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                  title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                  className="neo-btn bg-white p-1.5"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              </div>
              {latestSolve?.inspectionMs != null && phase === 'IDLE' && (
                <span className="text-xs font-mono font-bold text-amber-600">
                  Khảo sát lượt vừa rồi: {formatMs(latestSolve.inspectionMs)}
                </span>
              )}
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label="Khu vực bấm đồng hồ luyện OLL và PLL"
              onPointerDown={() => handlePressDown()}
              onPointerUp={() => handlePressUp()}
              className="py-5 text-center w-full flex-1 flex flex-col items-center justify-center touch-none cursor-pointer focus:outline-none"
            >
              <div className={`app-timer-glow text-7xl sm:text-8xl font-mono font-black tab-nums leading-none ${timerColor}`}>
                {displayTime}
              </div>
              <p className="text-xs font-bold text-zinc-500 mt-3">
                {phase === 'IDLE' &&
                  (inspectionEnabled
                    ? 'Chạm / Space bắt đầu khảo sát (tự đo ms khảo sát) • Giữ 0.3s để giải cả OLL + PLL'
                    : 'Giữ Space / Chạm 0.3s rồi thả để giải trọn cặp OLL + PLL')}
                {phase === 'INSPECTING' && 'Đang khảo sát Last Layer! Giữ 0.3s để bắt đầu xoay'}
                {phase === 'HOLDING' && 'Tiếp tục giữ...'}
                {phase === 'READY' && 'SẴN SÀNG! Thả tay để chạy'}
                {phase === 'RUNNING' && 'Đang giải OLL + PLL — Chạm bất kỳ để dừng'}
              </p>
            </div>

            {latestSolve ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(['OK', 'PLUS2', 'DNF'] as SolvePenalty[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleUpdateLatestPenalty(p)}
                    className={`neo-btn px-3 py-1 text-xs ${
                      latestSolve.penalty === p ? 'bg-indigo-600 text-white' : 'bg-white'
                    }`}
                  >
                    {p === 'PLUS2' ? '+2' : p}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleDeleteSolve(latestSolve.id)}
                  className="neo-btn bg-white text-red-600 px-3 py-1 text-xs flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa
                </button>
              </div>
            ) : (
              <div className="text-xs font-bold text-zinc-500">
                Giải lượt đầu tiên để bắt đầu xây dựng bản đồ điểm yếu OLL + PLL
              </div>
            )}
          </div>

          {/* Post-solve Reveal Card for the combo just finished */}
          {lastOll && lastPll && latestSolve && (
            <div className="neo-card-yellow p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-black">
                  Vừa giải xong: {lastOll.label} + {lastPll.label}
                </span>
                <span className="font-mono font-black">
                  Tổng LL: {formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty)}
                  {latestSolve.inspectionMs != null
                    ? ` • Khảo sát: ${formatMs(latestSolve.inspectionMs)}`
                    : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="neo-card-sm p-2 flex items-center gap-2">
                  <img src={lastOll.image} alt={lastOll.label} className="w-9 h-9 object-contain" />
                  <div className="min-w-0">
                    <div className="font-black">{lastOll.label}</div>
                    <div className="font-mono text-[11px] text-zinc-600 truncate">{lastOll.algorithm}</div>
                  </div>
                </div>
                <div className="neo-card-sm p-2 flex items-center gap-2">
                  <img src={lastPll.image} alt={lastPll.label} className="w-9 h-9 object-contain" />
                  <div className="min-w-0">
                    <div className="font-black">{lastPll.label}</div>
                    <div className="font-mono text-[11px] text-zinc-600 truncate">{lastPll.algorithm}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* SPACIOUS ANALYTICS WORKSPACE (Full-Width, Clean 2-Column) */
        <div className="space-y-4">
          {/* Top Bar: Source Switcher + KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
            <div className="md:col-span-4 neo-card p-2 flex flex-col justify-center gap-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAnalyticsTab('timer')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    analyticsTab === 'timer' ? 'shadow-xs' : 'bg-white/60 text-zinc-700 hover:bg-white'
                  }`}
                  style={
                    analyticsTab === 'timer'
                      ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                      : undefined
                  }
                >
                  Timer thật ({taggedTimerAsCombos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsTab('drill')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    analyticsTab === 'drill' ? 'shadow-xs' : 'bg-white/60 text-zinc-700 hover:bg-white'
                  }`}
                  style={
                    analyticsTab === 'drill'
                      ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                      : undefined
                  }
                >
                  LL Drill ({solves.length})
                </button>
              </div>
            </div>

            <div className="md:col-span-4 neo-card-sm p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-zinc-500">
                  {analyticsTab === 'timer' ? 'TB bài giải (Timer)' : 'TB riêng OLL + PLL'}
                </div>
                <div className="text-2xl font-mono font-black tab-nums mt-0.5">
                  {formatMs(analyticsTab === 'timer' ? timerMeanMs : drillAnalytics.overallMeanMs)}
                </div>
              </div>
              <div className="text-right text-[11px] text-zinc-500">
                <div>{activeAnalytics.totalSolves} lượt</div>
                <div>{activeAnalytics.uniqueCombos} cặp</div>
              </div>
            </div>

            <div className="md:col-span-4 neo-card-sm p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-zinc-500">Khảo sát TB (Inspection)</div>
                <div className="text-2xl font-mono font-black text-amber-600 tab-nums mt-0.5">
                  {formatMs(activeAnalytics.overallAvgInspectionMs)}
                </div>
              </div>
              <div className="text-right text-[11px] text-zinc-500">Tự động đo 15s</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div
              className={`${
                (analyticsTab === 'timer' && slowUntaggedTimerSolves.length > 0) ||
                activeAnalytics.slowestOlls.length > 0 ||
                activeAnalytics.slowestPlls.length > 0
                  ? 'lg:col-span-7'
                  : 'lg:col-span-12'
              } space-y-3`}
            >
          {/* Top Slowest OLL+PLL Combos */}
          <div className="neo-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-red-500" />
                {analyticsTab === 'timer'
                  ? 'Top Combo làm bài giải chậm nhất'
                  : 'Top Combo OLL + PLL chậm nhất (LL)'}
              </h3>
            </div>
            {loading && <div className="text-[11px] text-zinc-500">Đang đồng bộ dữ liệu...</div>}

            {activeAnalytics.comboRows.length === 0 ? (
              <div className="py-8 text-center text-xs font-semibold text-zinc-500">
                {analyticsTab === 'timer'
                  ? slowUntaggedTimerSolves.length > 0
                    ? 'Chưa có lượt Timer nào được gắn OLL/PLL. Hãy gắn nhanh ở danh sách bên cạnh hoặc bấm nút "Gắn OLL/PLL" trên trang WCA Timer!'
                    : 'Chưa có lượt Timer nào được gắn OLL/PLL. Hãy giải trên trang WCA Timer rồi bấm nút "Gắn OLL/PLL" sau mỗi lượt giải!'
                  : 'Chưa có lượt Drill nào. Hãy chuyển sang "Phòng Luyện (Drill)" để đo tốc độ riêng mặt cuối!'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-0.5">
                {activeAnalytics.comboRows.slice(0, 10).map((row, idx) => {
                  const deltaVsTimerMean =
                    analyticsTab === 'timer' && timerMeanMs && row.meanMs !== null
                      ? row.meanMs - timerMeanMs
                      : null;
                  return (
                    <div
                      key={row.key}
                      className={`neo-card-sm p-2.5 flex items-center justify-between gap-2 ${
                        targetedKey === row.key && drillMode === 'targeted'
                          ? 'ring-2 ring-indigo-500'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-black w-5 text-zinc-500 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="flex items-center -space-x-1.5 shrink-0">
                          {row.ollImage && (
                            <img
                              src={row.ollImage}
                              alt={row.ollLabel}
                              className="w-8 h-8 object-contain rounded-md bg-white border border-zinc-200 p-0.5"
                            />
                          )}
                          {row.pllImage && (
                            <img
                              src={row.pllImage}
                              alt={row.pllLabel}
                              className="w-8 h-8 object-contain rounded-md bg-white border border-zinc-200 p-0.5"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate">
                            {row.ollLabel} + {row.pllLabel}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                            <span>{row.solveCount} lượt</span>
                            {row.avgInspectionMs != null && (
                              <span>• KS: {formatMs(row.avgInspectionMs)}</span>
                            )}
                            {deltaVsTimerMean !== null && deltaVsTimerMean > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-red-500/15 text-red-700 font-mono font-bold">
                                +{formatMs(deltaVsTimerMean)} vs TB
                              </span>
                            )}
                            {analyticsTab === 'drill' && row.diagnosis === 'recognition' && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 font-bold">
                                Khảo sát lâu
                              </span>
                            )}
                            {analyticsTab === 'drill' && row.diagnosis === 'execution' && (
                              <span className="px-1.5 py-0.2 rounded bg-red-500/15 text-red-700 font-bold">
                                Xoay chậm
                              </span>
                            )}
                            {row.improvementMs !== null && row.improvementMs > 50 && (
                              <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5">
                                <TrendingDown className="w-3 h-3" /> -{formatMs(row.improvementMs)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div className="font-mono text-sm font-black text-red-600 tab-nums">
                            {row.meanMs !== null ? formatMs(row.meanMs) : 'DNF'}
                          </div>
                          {row.bestMs !== null && (
                            <div className="font-mono text-[10px] text-zinc-500">
                              PB {formatMs(row.bestMs)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => startDrillForCombo(row)}
                          className="neo-btn px-2 py-1 text-[10px]"
                          style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                        >
                          Luyện
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

            </div>
            <div className="lg:col-span-5 space-y-3">
          {/* Slowest Real Timer Solves Waiting for 1-Click OLL/PLL Tag (Shown on Timer Tab) */}
          {analyticsTab === 'timer' && slowUntaggedTimerSolves.length > 0 && (
            <div className="neo-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5 text-amber-600">
                    <Tag className="w-3.5 h-3.5" />
                    Lượt giải chậm từ Timer thật (chưa gắn OLL/PLL)
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Gắn nhanh OLL + PLL cho các scramble bạn vừa giải chậm trên Timer chính để đưa thẳng vào bảng phân tích
                  </p>
                </div>
              </div>
              <div className="space-y-1.5 max-h-[240px] overflow-y-auto">
                {slowUntaggedTimerSolves.map((s) => {
                  const delta =
                    timerMeanMs && s.effectiveMs ? s.effectiveMs - timerMeanMs : null;
                  return (
                    <div
                      key={s.id}
                      className="neo-card-sm px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black text-red-600 tab-nums">
                            {formatSolveDisplay(s.effectiveMs, s.penalty)}
                          </span>
                          {delta !== null && delta > 0 && (
                            <span className="text-[10px] font-mono font-bold text-amber-700 bg-amber-500/15 px-1.5 py-0.2 rounded">
                              +{formatMs(delta)} so với TB
                            </span>
                          )}
                          {s.inspectionMs != null && (
                            <span className="text-[10px] font-mono text-zinc-500">
                              KS: {formatMs(s.inspectionMs)}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500 truncate mt-0.5">
                          {s.scramble}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTaggingSolve(s)}
                        className="neo-btn bg-white px-2.5 py-1 text-[11px] shrink-0 flex items-center gap-1"
                      >
                        <Tag className="w-3 h-3 text-indigo-600" /> Gắn OLL/PLL
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rollup: Slowest Individual OLL & PLL */}
          {(activeAnalytics.slowestOlls.length > 0 || activeAnalytics.slowestPlls.length > 0) && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="neo-card p-3 space-y-1.5">
                <div className="text-[11px] font-black uppercase text-amber-600">
                  Top OLL chậm nhất
                </div>
                {activeAnalytics.slowestOlls.map((o) => (
                  <div key={o.caseId} className="flex items-center justify-between text-xs">
                    <span className="font-bold truncate">{o.label}</span>
                    <span className="font-mono font-black tab-nums">{formatMs(o.meanMs)}</span>
                  </div>
                ))}
              </div>
              <div className="neo-card p-3 space-y-1.5">
                <div className="text-[11px] font-black uppercase text-blue-600">
                  Top PLL chậm nhất
                </div>
                {activeAnalytics.slowestPlls.map((p) => (
                  <div key={p.caseId} className="flex items-center justify-between text-xs">
                    <span className="font-bold truncate">{p.label}</span>
                    <span className="font-mono font-black tab-nums">{formatMs(p.meanMs)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
            </div>
          </div>
        </div>
      )}
      {taggingSolve && (
        <OllPllTagModal
          solve={taggingSolve}
          onClose={() => setTaggingSolve(null)}
          onSave={async (ollId, pllId) => {
            await handleSaveTimerTag(taggingSolve, ollId, pllId);
          }}
        />
      )}
    </div>
  );
}
