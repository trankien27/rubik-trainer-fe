import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  Volume2,
  VolumeX,
  Timer as TimerIcon,
  Plus,
  Trash2,
  TrendingUp,
  Grid2x2,
  X,
  Box,
  Layers,
  Sparkles,
  Share2,
  Check,
  Gauge,
  ArrowRight,
  Tag,
} from 'lucide-react';
import { CubeNet2D } from './CubeNet2D';
import { OllPllTagModal } from './OllPllTagModal';
import { OLL_BY_ID, PLL_BY_ID } from '../lib/llComboUtils';
import type { CfopCategoryKey } from '../data/cfopHandbook';
import { playPbChime } from '../lib/sound';
import {
  copyShareCardToClipboard,
  downloadShareCard,
  type ShareCardPayload,
} from '../lib/shareCard';

const SolveTrendChart = lazy(() =>
  import('./SolveTrendChart').then((m) => ({ default: m.SolveTrendChart }))
);
const Cube3DPreview = lazy(() =>
  import('./Cube3DPreview').then((m) => ({ default: m.Cube3DPreview }))
);
import { useWcaTimer } from '../hooks/useWcaTimer';
import {
  formatAverageDisplay,
  formatMs,
  formatSolveDisplay,
} from '../lib/cubeEngine';
import type { SessionDto, SessionStatsDto, SolveDto, SolvePenalty } from '../types/api';

const CFOP_PHASE_META = [
  { key: 'cross', label: 'Cross', targetPct: 12, color: '#3b82f6', handbookCat: null as CfopCategoryKey | null },
  { key: 'f2l', label: 'F2L', targetPct: 50, color: '#10b981', handbookCat: 'f2l' as CfopCategoryKey },
  { key: 'oll', label: 'OLL', targetPct: 17, color: '#f59e0b', handbookCat: 'oll' as CfopCategoryKey },
  { key: 'pll', label: 'PLL', targetPct: 21, color: '#8b5cf6', handbookCat: 'pll' as CfopCategoryKey },
] as const;

interface TimerViewProps {
  sessions: SessionDto[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: (name: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  scramble: string;
  onNewScramble: () => void;
  solves: SolveDto[];
  stats: SessionStatsDto;
  onSaveSolve: (
    rawMs: number,
    penalty: SolvePenalty,
    scramble: string,
    inspectionMs?: number | null
  ) => Promise<void>;
  onUpdatePenalty: (solveId: string, penalty: SolvePenalty) => Promise<void>;
  onDeleteSolve: (solveId: string) => Promise<void>;
  onTagSolveCombo?: (solveId: string, ollCaseId: string, pllCaseId: string) => Promise<void>;
  isGuest: boolean;
  playerName?: string;
  onFocusModeChange?: (focused: boolean) => void;
  onOpenHandbookCategory?: (category: CfopCategoryKey) => void;
}

export function TimerView({
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  scramble,
  onNewScramble,
  solves,
  stats,
  onSaveSolve,
  onUpdatePenalty,
  onDeleteSolve,
  onTagSolveCombo,
  isGuest,
  playerName = 'Cuber',
  onFocusModeChange,
  onOpenHandbookCategory,
}: TimerViewProps) {
  const [inspectionEnabled, setInspectionEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cfopSplitEnabled, setCfopSplitEnabled] = useState(false);
  const [ghostMode, setGhostMode] = useState<'off' | 'ao5' | 'pb'>('ao5');
  const [cubePreviewMode, setCubePreviewMode] = useState<'2d' | '3d'>('2d');
  const [newSessionName, setNewSessionName] = useState('');
  const [addingSession, setAddingSession] = useState(false);
  const [showMobileCube, setShowMobileCube] = useState(false);
  const [lastSplitsMs, setLastSplitsMs] = useState<number[] | null>(null);
  const [pbBanner, setPbBanner] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'downloaded'>('idle');
  const [tagModalSolve, setTagModalSolve] = useState<SolveDto | null>(null);

  const prevBestSingleRef = useRef<number | null>(stats.bestSingleMs);
  const prevBestAo5Ref = useRef<number | null>(stats.bestAo5Ms);
  const prevSolveCountRef = useRef<number>(solves.length);

  const latestSolve = solves[0] ?? null;

  const {
    phase,
    elapsedMs,
    inspectionLeft,
    inspectionPenalty,
    splitMarksMs,
    handlePressDown,
    handlePressUp,
  } = useWcaTimer({
    inspectionEnabled,
    soundEnabled,
    phaseCount: cfopSplitEnabled ? 4 : 1,
    onFinish: (rawMs, penalty, splits, inspectionUsedMs) => {
      if (splits && splits.length === 4) {
        const durations = [
          splits[0],
          Math.max(10, splits[1] - splits[0]),
          Math.max(10, splits[2] - splits[1]),
          Math.max(10, splits[3] - splits[2]),
        ];
        setLastSplitsMs(durations);
      } else {
        setLastSplitsMs(null);
      }
      void onSaveSolve(rawMs, penalty, scramble, inspectionUsedMs);
      onNewScramble();
    },
  });

  const isFocusHidden = phase === 'RUNNING' || phase === 'READY' || phase === 'HOLDING';

  useEffect(() => {
    onFocusModeChange?.(isFocusHidden);
    return () => {
      onFocusModeChange?.(false);
    };
  }, [isFocusHidden, onFocusModeChange]);

  // PB Celebration detector
  useEffect(() => {
    const grew = solves.length > prevSolveCountRef.current;
    if (grew && solves.length >= 2) {
      const beatSingle =
        stats.bestSingleMs !== null &&
        prevBestSingleRef.current !== null &&
        stats.bestSingleMs < prevBestSingleRef.current;
      const beatAo5 =
        stats.bestAo5Ms !== null &&
        prevBestAo5Ref.current !== null &&
        stats.bestAo5Ms < prevBestAo5Ref.current;

      if (beatSingle || beatAo5) {
        const msg =
          beatSingle && beatAo5
            ? `KỶ LỤC KÉP! PB Single ${formatMs(stats.bestSingleMs)} & PB Ao5 ${formatMs(stats.bestAo5Ms)}`
            : beatSingle
              ? `PHÁ KỶ LỤC PB SINGLE: ${formatMs(stats.bestSingleMs)}!`
              : `PHÁ KỶ LỤC PB Ao5: ${formatMs(stats.bestAo5Ms)}!`;
        setPbBanner(msg);
        if (soundEnabled) playPbChime();
        const t = window.setTimeout(() => setPbBanner(null), 6500);
        prevBestSingleRef.current = stats.bestSingleMs;
        prevBestAo5Ref.current = stats.bestAo5Ms;
        prevSolveCountRef.current = solves.length;
        return () => window.clearTimeout(t);
      }
    }
    prevBestSingleRef.current = stats.bestSingleMs;
    prevBestAo5Ref.current = stats.bestAo5Ms;
    prevSolveCountRef.current = solves.length;
  }, [solves.length, soundEnabled, stats.bestAo5Ms, stats.bestSingleMs]);

  const ghostTargetMs =
    ghostMode === 'pb'
      ? stats.bestSingleMs
      : ghostMode === 'ao5'
        ? stats.currentAo5Ms ?? stats.meanMs
        : null;
  const ghostRatio =
    phase === 'RUNNING' && ghostTargetMs && ghostTargetMs > 0
      ? elapsedMs / ghostTargetMs
      : 0;
  const ghostBarColor =
    ghostRatio < 0.85 ? '#10b981' : ghostRatio <= 1 ? '#f59e0b' : '#ef4444';

  const cfopDiagnosis = useMemo(() => {
    if (!lastSplitsMs || lastSplitsMs.length !== 4) return null;
    const total = lastSplitsMs.reduce((a, b) => a + b, 0);
    if (total <= 0) return null;
    const items = CFOP_PHASE_META.map((meta, idx) => {
      const ms = lastSplitsMs[idx];
      const pct = Math.round((ms / total) * 100);
      return { ...meta, ms, pct, excess: pct - meta.targetPct };
    });
    const bottleneck = [...items]
      .filter((x) => x.handbookCat !== null)
      .sort((a, b) => b.excess - a.excess)[0];
    return { items, bottleneck, total };
  }, [lastSplitsMs]);

  function buildSharePayload(): ShareCardPayload | null {
    if (!latestSolve) return null;
    const trendMs = [...solves]
      .reverse()
      .map((s) => s.effectiveMs)
      .filter((x): x is number => x !== null)
      .slice(-15);
    return {
      title: 'WCA 3x3x3 Speedcubing Session',
      badge: pbBanner ? 'NEW PERSONAL BEST' : 'RUBIKTRAINER SOLVE',
      headline: formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty),
      subtitle: pbBanner ?? (stats.currentAo5Ms ? `Current Ao5: ${formatMs(stats.currentAo5Ms)}` : undefined),
      scramble: latestSolve.scramble,
      playerName,
      stats: [
        { label: 'Best Single', value: formatMs(stats.bestSingleMs) },
        { label: 'Current Ao5', value: formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf) },
        { label: 'Best Ao5', value: formatMs(stats.bestAo5Ms) },
        { label: 'Ao12', value: formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf) },
      ],
      trendMs,
    };
  }

  async function handleShare(action: 'download' | 'copy') {
    const payload = buildSharePayload();
    if (!payload) return;
    if (action === 'copy') {
      const ok = await copyShareCardToClipboard(payload);
      if (ok) {
        setShareStatus('copied');
        window.setTimeout(() => setShareStatus('idle'), 2000);
        return;
      }
    }
    await downloadShareCard(payload, `rubiktrainer-${Date.now()}.png`);
    setShareStatus('downloaded');
    window.setTimeout(() => setShareStatus('idle'), 2000);
  }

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

  const mainDisplay = useMemo(() => {
    if (phase === 'INSPECTING') {
      if (inspectionPenalty === 'PLUS2') return '+2';
      return `${Math.max(0, inspectionLeft)}`;
    }
    if (phase === 'RUNNING' || phase === 'HOLDING' || phase === 'READY') {
      return formatMs(phase === 'READY' || phase === 'HOLDING' ? 0 : elapsedMs);
    }
    if (latestSolve) {
      return formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty);
    }
    return '0.00';
  }, [elapsedMs, inspectionLeft, inspectionPenalty, latestSolve, phase]);

  const chartData = useMemo(() => {
    const asc = [...solves].reverse().slice(-30);
    return asc.map((s, idx) => ({
      n: idx + 1,
      single: s.effectiveMs ? +(s.effectiveMs / 1000).toFixed(2) : null,
      ao5: s.ao5Ms ? +(s.ao5Ms / 1000).toFixed(2) : null,
    }));
  }, [solves]);

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newSessionName.trim()) return;
    await onCreateSession(newSessionName.trim());
    setNewSessionName('');
    setAddingSession(false);
  }

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Mobile Compact Top Controls + Scramble (Neo-Brutalist Pocket) */}
      <div
        className={`md:hidden space-y-2 transition-opacity ${
          isFocusHidden ? 'opacity-20 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="px-2 py-1 rounded-lg bg-[#3b82f6] text-white border-2 border-zinc-900 text-[11px] font-black shrink-0">
              3x3x3
            </span>
            <select
              value={activeSessionId}
              onChange={(e) => onSelectSession(e.target.value)}
              className="neo-input text-xs py-1 px-2 min-w-0 flex-1 truncate"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.solveCount})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setInspectionEnabled((v) => !v)}
              className={`neo-btn px-2 py-1 text-[11px] ${
                inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-600'
              }`}
              title="Bật/tắt Inspection 15s"
            >
              15s
            </button>
            <button
              onClick={() => setSoundEnabled((v) => !v)}
              className="neo-btn bg-white p-1.5"
              title="Bật/tắt âm báo"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setShowMobileCube(true)}
              className="neo-btn bg-white px-2 py-1 text-[11px] flex items-center gap-1"
              title="Xem mô phỏng 2D Scramble"
            >
              <Grid2x2 className="w-3.5 h-3.5" /> 2D
            </button>
            <button
              onClick={onNewScramble}
              className="neo-btn bg-[#facc15] text-zinc-900 p-1.5"
              title="Tráo mới"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 shadow-[3px_3px_0_#111827] text-center font-mono text-sm font-extrabold leading-snug tracking-wide text-zinc-900 select-all">
          {scramble}
        </div>
      </div>

      {/* Desktop Top Scramble Bar */}
      <div
        className={`hidden md:flex neo-card p-3.5 flex-wrap items-center justify-between gap-3 transition-opacity ${
          isFocusHidden ? 'opacity-20' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-[#3b82f6] text-white border-2 border-zinc-900 text-xs font-black">
            3x3x3 WCA
          </span>
          <p className="font-mono font-extrabold text-sm md:text-lg tracking-wide text-zinc-900 select-all">
            {scramble}
          </p>
        </div>
        <button
          onClick={onNewScramble}
          className="neo-btn bg-[#facc15] text-zinc-900 px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Tráo mới
        </button>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4">
        {/* Main Timer Card (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 md:gap-4">
          <div
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              handlePressDown();
            }}
            onPointerUp={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              handlePressUp();
            }}
            className={`neo-card p-4 sm:p-6 md:p-10 flex flex-col items-center justify-between min-h-[260px] sm:min-h-[300px] md:min-h-[340px] select-none touch-none cursor-pointer relative overflow-hidden ${
              pbBanner ? 'rt-pb-celebrate ring-2 ring-emerald-400' : ''
            }`}
          >
            {/* Top Controls inside Timer Card (Desktop only; mobile uses compact bar above) */}
            <div
              className={`hidden md:flex w-full flex-wrap items-center justify-between gap-2 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setInspectionEnabled((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-700'
                  }`}
                >
                  <TimerIcon className="w-3.5 h-3.5" />
                  15s: {inspectionEnabled ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  onClick={() => setCfopSplitEnabled((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    cfopSplitEnabled ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-700'
                  }`}
                  title="Tách thời gian 4 pha Cross → F2L → OLL → PLL"
                >
                  <Layers className="w-3.5 h-3.5" />
                  CFOP 4 Pha: {cfopSplitEnabled ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  onClick={() =>
                    setGhostMode((m) => (m === 'ao5' ? 'pb' : m === 'pb' ? 'off' : 'ao5'))
                  }
                  className={`neo-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    ghostMode !== 'off' ? 'bg-sky-500/15 text-sky-700' : 'bg-white text-zinc-600'
                  }`}
                  title="Thanh Ghost đua với Ao5 hoặc PB"
                >
                  <Gauge className="w-3.5 h-3.5" />
                  Ghost: {ghostMode === 'off' ? 'TẮT' : ghostMode.toUpperCase()}
                </button>
                <button
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="neo-btn bg-white px-2.5 py-1 text-xs flex items-center gap-1"
                  title="Bật/tắt âm báo 8s & 12s"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              </div>
              {isGuest && (
                <span className="px-2.5 py-1 rounded-lg bg-[#fef08a] border-2 border-zinc-900 text-xs font-bold">
                  Chế độ Khách
                </span>
              )}
            </div>

            {pbBanner && !isFocusHidden && (
              <div className="mt-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 text-xs font-black flex items-center gap-1.5 animate-bounce">
                <Sparkles className="w-3.5 h-3.5" /> {pbBanner}
              </div>
            )}

            {/* Big Tabular Display */}
            <div className="py-5 md:py-7 text-center flex-1 flex flex-col items-center justify-center w-full">
              {cfopSplitEnabled && phase === 'RUNNING' && (
                <div className="mb-2 flex items-center gap-1.5">
                  {CFOP_PHASE_META.map((p, idx) => {
                    const active = splitMarksMs.length === idx;
                    const done = splitMarksMs.length > idx;
                    return (
                      <span
                        key={p.key}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black transition-all ${
                          active
                            ? 'bg-indigo-600 text-white scale-105'
                            : done
                              ? 'bg-emerald-500/20 text-emerald-700'
                              : 'bg-zinc-200/70 text-zinc-500'
                        }`}
                      >
                        {p.label}
                      </span>
                    );
                  })}
                </div>
              )}

              <div
                className={`app-timer-glow text-7xl sm:text-8xl md:text-9xl font-mono font-black tab-nums leading-none transition-colors ${timerColor}`}
              >
                {mainDisplay}
              </div>

              {/* Ghost Race Bar */}
              {phase === 'RUNNING' && ghostTargetMs && ghostTargetMs > 0 && (
                <div className="w-full max-w-sm mt-4 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-zinc-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-75"
                      style={{
                        width: `${Math.min(100, ghostRatio * 100)}%`,
                        backgroundColor: ghostBarColor,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono font-bold text-zinc-500">
                    <span>Ghost {ghostMode.toUpperCase()}: {formatMs(ghostTargetMs)}</span>
                    <span style={{ color: ghostBarColor }}>
                      {ghostRatio <= 1 ? 'Đang vượt tiến độ' : `+${formatMs(elapsedMs - ghostTargetMs)}`}
                    </span>
                  </div>
                </div>
              )}

              <p className="text-[11px] md:text-sm font-bold text-zinc-600 mt-3 md:mt-4 px-2">
                {phase === 'IDLE' &&
                  (inspectionEnabled
                    ? 'Chạm / Space bắt đầu 15s Inspection • Giữ 0.3s để sẵn sàng'
                    : 'Giữ Chạm / Space 0.3s (Đỏ → Xanh), thả ra để chạy')}
                {phase === 'INSPECTING' && 'Đang quan sát! Giữ 0.3s để bắt đầu giải'}
                {phase === 'HOLDING' && 'Tiếp tục giữ...'}
                {phase === 'READY' && 'SẴN SÀNG! Thả tay để bắt đầu'}
                {phase === 'RUNNING' &&
                  (cfopSplitEnabled && splitMarksMs.length < 3
                    ? `Chạm / Space để chốt pha ${CFOP_PHASE_META[splitMarksMs.length].label} (${splitMarksMs.length + 1}/4)`
                    : 'Đang giải — Chạm bất kỳ để dừng')}
              </p>
            </div>

            {/* Quick Penalty Bar for Latest Solve */}
            <div
              className={`flex flex-wrap items-center justify-center gap-2 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {latestSolve ? (
                <>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'OK')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'OK' ? 'bg-[#22c55e] text-zinc-900' : 'bg-white'
                    }`}
                  >
                    OK
                  </button>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'PLUS2')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'PLUS2' ? 'bg-[#f97316] text-white' : 'bg-white'
                    }`}
                  >
                    +2
                  </button>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'DNF')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'DNF' ? 'bg-[#ef4444] text-white' : 'bg-white'
                    }`}
                  >
                    DNF
                  </button>
                  <button
                    onClick={() => onDeleteSolve(latestSolve.id)}
                    className="neo-btn bg-[#fee2e2] md:bg-white text-[#ef4444] px-3 py-1.5 md:py-1 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                  <button
                    onClick={() => void handleShare('copy')}
                    className="neo-btn bg-white px-3 py-1.5 md:py-1 text-xs flex items-center gap-1"
                    title="Copy ảnh thẻ thành tích (PNG) vào clipboard"
                  >
                    {shareStatus !== 'idle' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        {shareStatus === 'copied' ? 'Đã copy ảnh' : 'Đã tải PNG'}
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 text-indigo-600" /> Share Card
                      </>
                    )}
                  </button>
                  {onTagSolveCombo && (
                    <button
                      onClick={() => setTagModalSolve(latestSolve)}
                      className={`neo-btn px-3 py-1.5 md:py-1 text-xs flex items-center gap-1 ${
                        latestSolve.ollCaseId && latestSolve.pllCaseId
                          ? 'bg-indigo-600 text-white'
                          : stats.meanMs &&
                              latestSolve.effectiveMs &&
                              latestSolve.effectiveMs > stats.meanMs * 1.12
                            ? 'bg-amber-400 text-zinc-900'
                            : 'bg-white'
                      }`}
                      title="Gắn cặp OLL + PLL của lượt này để đưa vào bảng phân tích điểm yếu"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {latestSolve.ollCaseId && latestSolve.pllCaseId
                        ? `${OLL_BY_ID[latestSolve.ollCaseId]?.item.label ?? 'OLL'} + ${PLL_BY_ID[latestSolve.pllCaseId]?.item.label ?? 'PLL'}`
                        : 'Tag OLL/PLL'}
                    </button>
                  )}
                </>
              ) : (
                <span className="text-xs font-bold text-zinc-500">Chưa có lượt giải nào trong session này</span>
              )}
            </div>
          </div>

          {/* CFOP 4-Phase Diagnosis Card */}
          {cfopDiagnosis && !isFocusHidden && (
            <div className="neo-card p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  Phân tích 4 pha CFOP lượt vừa rồi
                </div>
                {cfopDiagnosis.bottleneck && onOpenHandbookCategory && (
                  <button
                    onClick={() => onOpenHandbookCategory(cfopDiagnosis.bottleneck.handbookCat!)}
                    className="neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1"
                    style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                  >
                    Luyện {cfopDiagnosis.bottleneck.label} ngay <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="h-3 w-full rounded-full overflow-hidden flex bg-zinc-200/70">
                {cfopDiagnosis.items.map((item) => (
                  <div
                    key={item.key}
                    style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: item.color }}
                    title={`${item.label}: ${formatMs(item.ms)} (${item.pct}%)`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {cfopDiagnosis.items.map((item) => (
                  <div key={item.key} className="neo-card-sm p-1.5">
                    <div className="text-[10px] font-black" style={{ color: item.color }}>
                      {item.label}
                    </div>
                    <div className="font-mono text-xs font-black tab-nums">{formatMs(item.ms)}</div>
                    <div className="text-[10px] text-zinc-500">
                      {item.pct}% (mục tiêu {item.targetPct}%)
                    </div>
                  </div>
                ))}
              </div>

              {cfopDiagnosis.bottleneck && (
                <p className="text-[11px] font-semibold text-zinc-600">
                  Điểm nghẽn lớn nhất: <span className="font-black">{cfopDiagnosis.bottleneck.label}</span> chiếm{' '}
                  <span className="font-mono font-black">{cfopDiagnosis.bottleneck.pct}%</span> tổng thời gian (mục tiêu ~{cfopDiagnosis.bottleneck.targetPct}%).
                </p>
              )}
            </div>
          )}

          {/* Mobile 3-Pill Stats Strip (Visible immediately below timer without scrolling) */}
          <div
            className={`grid lg:hidden grid-cols-3 gap-2 text-center transition-opacity ${
              isFocusHidden ? 'opacity-20' : 'opacity-100'
            }`}
          >
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Ao5</div>
              <div className="font-mono text-base font-black text-[#ef4444] tab-nums">
                {formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf)}
              </div>
            </div>
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Ao12</div>
              <div className="font-mono text-base font-black text-[#2563eb] tab-nums">
                {formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf)}
              </div>
            </div>
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Best</div>
              <div className="font-mono text-base font-black text-[#16a34a] tab-nums">
                {formatMs(stats.bestSingleMs)}
              </div>
            </div>
          </div>

          {/* Progress Chart Card */}
          <div
            className={`neo-card p-4 transition-opacity ${
              isFocusHidden ? 'opacity-20' : 'opacity-100'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#ef4444]" />
                <h3 className="text-sm font-black">Biểu đồ tiến bộ (30 lượt gần nhất)</h3>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] border border-zinc-900 inline-block" /> Single
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] border border-zinc-900 inline-block" /> Ao5
                </span>
              </div>
            </div>
            {chartData.length >= 2 ? (
              <Suspense
                fallback={
                  <div className="h-44 flex items-center justify-center text-xs font-bold text-zinc-500">
                    Đang tải biểu đồ...
                  </div>
                }
              >
                <SolveTrendChart data={chartData} />
              </Suspense>
            ) : (
              <div className="h-28 flex items-center justify-center text-xs font-bold text-zinc-500 bg-[#fef9c3] rounded-xl border-2 border-dashed border-zinc-900">
                Giải ít nhất 2 lượt để hiển thị biểu đồ tiến bộ
              </div>
            )}
          </div>
        </div>

        {/* Right Bento Column: Stats + 2D Cube + Session & History (4 cols) */}
        <div
          className={`lg:col-span-4 flex flex-col gap-4 transition-opacity ${
            isFocusHidden ? 'opacity-20' : 'opacity-100'
          }`}
        >
          {/* Stats Grid (Desktop right column; mobile already shows 3-pill strip above) */}
          <div className="hidden lg:grid neo-card-yellow p-3.5 grid-cols-2 gap-2.5">
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Ao5 Hiện tại</div>
              <div className="text-xl font-mono font-black text-[#ef4444] tab-nums">
                {formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf)}
              </div>
              <div className="text-[11px] font-bold text-zinc-500">Best: {formatMs(stats.bestAo5Ms)}</div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Ao12 Hiện tại</div>
              <div className="text-xl font-mono font-black text-[#2563eb] tab-nums">
                {formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf)}
              </div>
              <div className="text-[11px] font-bold text-zinc-500">Best: {formatMs(stats.bestAo12Ms)}</div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Best Single</div>
              <div className="text-lg font-mono font-black text-[#16a34a] tab-nums">
                {formatMs(stats.bestSingleMs)}
              </div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Mean ({stats.totalSolves})</div>
              <div className="text-lg font-mono font-black text-zinc-900 tab-nums">
                {formatMs(stats.meanMs)}
              </div>
            </div>
          </div>

          {/* 2D / 3D Step-by-Step Scramble Preview Card */}
          <div className="hidden lg:flex neo-card p-3.5 flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-black uppercase tracking-wide">
                {cubePreviewMode === '2d' ? 'Mô phỏng 2D Scramble' : 'Tua bước 3D Scramble'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCubePreviewMode('2d')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer ${
                    cubePreviewMode === '2d' ? 'bg-indigo-600 text-white' : 'bg-zinc-200/70 text-zinc-600'
                  }`}
                >
                  2D
                </button>
                <button
                  onClick={() => setCubePreviewMode('3d')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-0.5 cursor-pointer ${
                    cubePreviewMode === '3d' ? 'bg-indigo-600 text-white' : 'bg-zinc-200/70 text-zinc-600'
                  }`}
                >
                  <Box className="w-3 h-3" /> 3D
                </button>
              </div>
            </div>
            {cubePreviewMode === '2d' ? (
              <CubeNet2D scramble={scramble} stickerSize={15} />
            ) : (
              <div className="w-full">
                <Suspense
                  fallback={
                    <div className="h-[248px] flex items-center justify-center text-xs font-bold text-zinc-500">
                      Đang tải khối 3D...
                    </div>
                  }
                >
                  <Cube3DPreview algorithm={scramble} category="pll" mode="scramble" />
                </Suspense>
              </div>
            )}
          </div>

          {/* Session Selector & Solve History */}
          <div className="neo-card p-3.5 flex flex-col flex-1 max-h-[340px]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <select
                value={activeSessionId}
                onChange={(e) => onSelectSession(e.target.value)}
                className="neo-input text-xs py-1.5 flex-1"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.solveCount})
                  </option>
                ))}
              </select>
              {!isGuest && (
                <>
                  <button
                    onClick={() => setAddingSession((v) => !v)}
                    className="neo-btn bg-[#22c55e] p-1.5"
                    title="Tạo session mới"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {sessions.length > 1 && !sessions.find((s) => s.id === activeSessionId)?.isDefault && (
                    <button
                      onClick={() => onDeleteSession(activeSessionId)}
                      className="neo-btn bg-white text-[#ef4444] p-1.5"
                      title="Xóa session hiện tại"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>

            {addingSession && (
              <form onSubmit={handleAddSession} className="flex gap-1.5 mb-2.5">
                <input
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  placeholder="Tên session mới..."
                  className="neo-input text-xs py-1 flex-1"
                  autoFocus
                />
                <button type="submit" className="neo-btn bg-[#3b82f6] text-white px-2.5 py-1 text-xs">
                  Lưu
                </button>
              </form>
            )}

            <div className="grid grid-cols-12 text-[11px] font-black text-zinc-500 px-2 pb-1 border-b-2 border-zinc-900">
              <span className="col-span-2">#</span>
              <span className="col-span-4">Time</span>
              <span className="col-span-3">Ao5</span>
              <span className="col-span-3 text-right">Ao12</span>
            </div>

            <div className="overflow-y-auto divide-y divide-zinc-200 flex-1 mt-1">
              {solves.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-zinc-500">
                  Bấm Space để bắt đầu lượt giải đầu tiên!
                </div>
              ) : (
                solves.map((s, i) => {
                  const num = solves.length - i;
                  const isBest = stats.bestSingleMs !== null && s.effectiveMs === stats.bestSingleMs;
                  return (
                    <div
                      key={s.id}
                      className="grid grid-cols-12 items-center px-2 py-1.5 text-xs font-mono hover:bg-[#fef9c3] group"
                    >
                      <span className="col-span-2 font-bold text-zinc-500">#{num}</span>
                      <span
                        className={`col-span-4 font-black tab-nums ${
                          s.penalty === 'DNF'
                            ? 'text-[#ef4444]'
                            : isBest
                              ? 'text-[#16a34a]'
                              : 'text-zinc-900'
                        }`}
                      >
                        {formatSolveDisplay(s.effectiveMs, s.penalty)}
                      </span>
                      <span className="col-span-3 tab-nums text-zinc-700">
                        {formatAverageDisplay(s.ao5Ms, s.ao5Dnf)}
                      </span>
                      <div className="col-span-3 flex items-center justify-end gap-1">
                        <span className="tab-nums text-zinc-500 group-hover:hidden">
                          {formatAverageDisplay(s.ao12Ms, s.ao12Dnf)}
                        </span>
                        <button
                          onClick={() => onDeleteSolve(s.id)}
                          className="hidden group-hover:inline-flex text-[#ef4444] hover:scale-110"
                          title="Xóa lượt này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile 2D Cube Popup */}
      {showMobileCube && (
        <div
          className="fixed inset-0 z-50 md:hidden flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowMobileCube(false)}
        >
          <div
            className="neo-card p-4 w-full max-w-xs space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase">Mô phỏng 2D Scramble</span>
              <button
                onClick={() => setShowMobileCube(false)}
                className="neo-btn bg-white p-1"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 font-mono text-xs font-bold text-center">
              {scramble}
            </div>
            <div className="flex justify-center py-1">
              <CubeNet2D scramble={scramble} stickerSize={16} />
            </div>
            <p className="text-[11px] font-bold text-zinc-500 text-center">
              Trắng trên • Xanh lá trước
            </p>
          </div>
        </div>
      )}
      {tagModalSolve && onTagSolveCombo && (
        <OllPllTagModal
          solve={tagModalSolve}
          onClose={() => setTagModalSolve(null)}
          onSave={async (ollId, pllId) => {
            await onTagSolveCombo(tagModalSolve.id, ollId, pllId);
          }}
        />
      )}
    </div>
  );
}
