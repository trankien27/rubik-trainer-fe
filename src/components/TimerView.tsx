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
  SlidersHorizontal,
  History,
  Calendar,
  EyeOff,
  Trophy,
} from 'lucide-react';
import { api } from '../lib/api';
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
import type {
  GlobalLeaderboardEntryDto,
  SessionDto,
  SessionStatsDto,
  SolveDto,
  SolvePenalty,
} from '../types/api';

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
  onOpenDaily?: () => void;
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
  onOpenDaily,
  onOpenHandbookCategory,
}: TimerViewProps) {
  const [inspectionEnabled, setInspectionEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('rubik_trainer_inspection');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('rubik_trainer_sound');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('rubik_trainer_inspection', inspectionEnabled ? '1' : '0');
    } catch {}
  }, [inspectionEnabled]);
  useEffect(() => {
    try {
      localStorage.setItem('rubik_trainer_sound', soundEnabled ? '1' : '0');
    } catch {}
  }, [soundEnabled]);
  const [cfopSplitEnabled, setCfopSplitEnabled] = useState(false);
  const [hideTimeWhileSolving, setHideTimeWhileSolving] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rubik_trainer_hide_time') === '1';
    } catch {
      return false;
    }
  });
  const [ghostMode, setGhostMode] = useState<'off' | 'ao5' | 'pb'>('ao5');

  function toggleHideTime() {
    setHideTimeWhileSolving((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rubik_trainer_hide_time', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cubePreviewMode, setCubePreviewMode] = useState<'2d' | '3d'>('2d');
  const [newSessionName, setNewSessionName] = useState('');
  const [addingSession, setAddingSession] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<'ranking' | 'history'>('ranking');
  const [rankMetric, setRankMetric] = useState<'solves' | 'ao5' | 'ao12' | 'single'>('solves');
  const [rankEntries, setRankEntries] = useState<GlobalLeaderboardEntryDto[]>([]);
  const [rankLoading, setRankLoading] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);
  const [rankReloadKey, setRankReloadKey] = useState(0);

  useEffect(() => {
    if (rightPanelTab !== 'ranking') return;
    let cancelled = false;
    setRankLoading(true);
    setRankError(null);
    api
      .getGlobalLeaderboard(rankMetric, '333', 20)
      .then((rows) => {
        if (!cancelled) setRankEntries(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setRankEntries([]);
          setRankError('Không thể tải bảng xếp hạng lúc này.');
        }
      })
      .finally(() => {
        if (!cancelled) setRankLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rightPanelTab, rankMetric, solves.length, rankReloadKey]);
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
    disabled: Boolean(tagModalSolve) || settingsOpen,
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
    if (phase === 'RUNNING' && hideTimeWhileSolving) {
      return 'Đang giải';
    }
    if (phase === 'RUNNING' || phase === 'HOLDING' || phase === 'READY') {
      return formatMs(phase === 'READY' || phase === 'HOLDING' ? 0 : elapsedMs);
    }
    if (latestSolve) {
      return formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty);
    }
    return '0.00';
  }, [elapsedMs, hideTimeWhileSolving, inspectionLeft, inspectionPenalty, latestSolve, phase]);

  const chartData = useMemo(() => {
    const asc = [...solves].reverse().slice(-30);
    return asc.map((s, idx) => ({
      n: idx + 1,
      single: s.effectiveMs ? +(s.effectiveMs / 1000).toFixed(2) : null,
      ao5: s.ao5Ms ? +(s.ao5Ms / 1000).toFixed(2) : null,
    }));
  }, [solves]);

  // Adaptive Sub-X Time Distribution buckets (auto-scales for fast vs beginner cubers)
  const timeDistribution = useMemo(() => {
    const valid = solves
      .map((s) => s.effectiveMs)
      .filter((x): x is number => x !== null);
    const total = valid.length;
    const meanSec = stats.meanMs ? stats.meanMs / 1000 : 12;

    const thresholds =
      meanSec < 14
        ? [10000, 12000, 15000]
        : meanSec < 22
          ? [15000, 20000, 25000]
          : [20000, 30000, 45000];

    const buckets = [
      { label: `Sub-${thresholds[0] / 1000}`, color: '#10b981', count: 0 },
      { label: `${thresholds[0] / 1000}–${thresholds[1] / 1000}s`, color: '#0071e3', count: 0 },
      { label: `${thresholds[1] / 1000}–${thresholds[2] / 1000}s`, color: '#f59e0b', count: 0 },
      { label: `>${thresholds[2] / 1000}s`, color: '#ef4444', count: 0 },
    ];

    for (const ms of valid) {
      if (ms < thresholds[0]) buckets[0].count++;
      else if (ms < thresholds[1]) buckets[1].count++;
      else if (ms < thresholds[2]) buckets[2].count++;
      else buckets[3].count++;
    }

    return {
      total,
      buckets: buckets.map((b) => ({
        ...b,
        pct: total > 0 ? Math.round((b.count / total) * 100) : 0,
      })),
    };
  }, [solves, stats.meanMs]);

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newSessionName.trim()) return;
    await onCreateSession(newSessionName.trim());
    setNewSessionName('');
    setAddingSession(false);
  }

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
      subtitle:
        pbBanner ?? (stats.currentAo5Ms ? `Current Ao5: ${formatMs(stats.currentAo5Ms)}` : undefined),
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

  const isLatestSlow =
    Boolean(
      stats.meanMs &&
        latestSolve?.effectiveMs &&
        latestSolve.effectiveMs > stats.meanMs * 1.12 &&
        (!latestSolve.ollCaseId || !latestSolve.pllCaseId)
    );

  return (
    <div className="space-y-3.5">
      {/* Unified Single-Surface Workspace separated by pure whitespace */}
      <div className="neo-card overflow-hidden">
        {/* Row 1: Large Centered Scramble Bar */}
        <div
          className={`px-4 sm:px-6 pt-4 pb-2 grid grid-cols-[auto_1fr_auto] items-center gap-3 transition-opacity duration-200 ${
            isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <span
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0"
            style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
          >
            3x3x3
          </span>

          <p
            key={scramble}
            className="rt-scramble-enter font-mono font-semibold text-base sm:text-xl md:text-2xl tracking-wide text-zinc-900 select-all leading-relaxed text-center px-2"
          >
            {scramble}
          </p>

          <div className="flex items-center gap-1.5 shrink-0 justify-self-end">
            <button
              type="button"
              onClick={() => setShowMobileCube(true)}
              className="lg:hidden neo-btn bg-white min-h-[38px] min-w-[38px] px-2.5 py-2 text-xs flex items-center justify-center gap-1"
              title="Xem mô phỏng Scramble"
              aria-label="Xem mô phỏng Scramble"
            >
              <Grid2x2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNewScramble}
              className="neo-btn bg-white min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 px-2.5 py-2 sm:py-1.5 text-xs flex items-center justify-center gap-1.5"
              title="Tráo mới"
              aria-label="Tráo mới"
            >
              <span key={scramble} className="rt-spin-once inline-flex">
                <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </span>
              <span className="hidden sm:inline">Tráo mới</span>
            </button>
          </div>
        </div>

        {/* Row 2: Main 2-Column Split (8 cols Timer + Stats | 4 cols BXH / Phiên) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* LEFT (8 cols): Timer Stage + Seamless Hairline 4-Stat Strip */}
          <div className="lg:col-span-8 flex flex-col justify-between min-w-0">
            <div
              className={`p-5 sm:p-7 md:p-9 flex flex-col items-center justify-between flex-1 min-h-[300px] md:min-h-[360px] select-none relative ${
                pbBanner ? 'rt-pb-celebrate' : ''
              }`}
            >
            {/* Minimal Top Row: Subtle active-mode summary + 1 Settings button */}
            <div
              className={`w-full flex items-center justify-between gap-2 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                <span className="px-2 py-0.5 rounded-full bg-zinc-500/10">
                  15s: {inspectionEnabled ? 'Bật' : 'Tắt'}
                </span>
                {cfopSplitEnabled && (
                  <span
                    className="px-2 py-0.5 rounded-full font-bold"
                    style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                  >
                    CFOP 4 Pha
                  </span>
                )}
                {ghostMode !== 'off' && (
                  <span className="px-2 py-0.5 rounded-full bg-zinc-500/10">
                    Đua mốc: {ghostMode.toUpperCase()}
                  </span>
                )}
                {hideTimeWhileSolving && (
                  <span className="px-2 py-0.5 rounded-full bg-zinc-500/10 flex items-center gap-1">
                    <EyeOff className="w-3 h-3" /> Ẩn giờ
                  </span>
                )}
                {isGuest && (
                  <span className="px-2 py-0.5 rounded-full bg-zinc-500/10">Chế độ Khách</span>
                )}
              </div>

              <div className="relative" data-settings-popover>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((v) => !v)}
                  className={`neo-btn min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 py-1.5 text-xs flex items-center justify-center gap-1.5 ${
                    settingsOpen ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-700'
                  }`}
                  title="Cài đặt đồng hồ"
                  aria-label="Cài đặt đồng hồ"
                  aria-expanded={settingsOpen}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cài đặt</span>
                </button>

                {settingsOpen && (
                  <div
                    className="rt-modal-enter origin-top-right neo-card absolute right-0 top-10 z-30 w-72 p-4 space-y-3 text-left cursor-default shadow-xl"
                    style={{ backgroundColor: 'var(--rt-surface-strong)' }}
                  >
                    <div className="flex items-center justify-between pb-1 border-b border-zinc-200/70">
                      <span className="text-xs font-black">Cài đặt Timer</span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        aria-label="Đóng cài đặt"
                        className="p-1.5 rounded-lg hover:bg-zinc-200/60 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Switch: Inspection 15s */}
                    <div className="flex items-center justify-between gap-3 py-0.5">
                      <span className="flex items-center gap-2 text-xs font-bold">
                        <TimerIcon className="w-3.5 h-3.5 text-zinc-500" /> Inspection 15s
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Bật tắt Inspection 15 giây"
                        aria-checked={inspectionEnabled}
                        onClick={() => setInspectionEnabled((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          inspectionEnabled ? 'bg-indigo-600' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            inspectionEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Switch: CFOP 4 Pha */}
                    <div className="flex items-center justify-between gap-3 py-0.5">
                      <span className="flex items-center gap-2 text-xs font-bold">
                        <Layers className="w-3.5 h-3.5 text-zinc-500" /> Tách CFOP 4 Pha
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Bật tắt Tách CFOP 4 Pha"
                        aria-checked={cfopSplitEnabled}
                        onClick={() => setCfopSplitEnabled((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          cfopSplitEnabled ? 'bg-indigo-600' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            cfopSplitEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Switch: Hide time while solving */}
                    <div className="flex items-center justify-between gap-3 py-0.5">
                      <span className="flex items-center gap-2 text-xs font-bold">
                        <EyeOff className="w-3.5 h-3.5 text-zinc-500" /> Ẩn giờ khi giải
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Bật tắt Ẩn giờ khi giải"
                        aria-checked={hideTimeWhileSolving}
                        onClick={toggleHideTime}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          hideTimeWhileSolving ? 'bg-indigo-600' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            hideTimeWhileSolving ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Switch: Sound */}
                    <div className="flex items-center justify-between gap-3 py-0.5">
                      <span className="flex items-center gap-2 text-xs font-bold">
                        {soundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5 text-zinc-500" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                        )}
                        Âm báo (8s / 12s / PB)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Bật tắt Âm báo"
                        aria-checked={soundEnabled}
                        onClick={() => setSoundEnabled((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          soundEnabled ? 'bg-indigo-600' : 'bg-zinc-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            soundEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Segmented Pill: Pace / Target Bar */}
                    <div className="pt-1.5 border-t border-zinc-200/70 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-xs font-bold">
                          <Gauge className="w-3.5 h-3.5 text-zinc-500" /> Đua mốc (Pace)
                        </span>
                        <div className="inline-flex p-0.5 rounded-lg bg-zinc-500/10 gap-0.5">
                          {(
                            [
                              { id: 'off', label: 'Tắt' },
                              { id: 'ao5', label: 'Ao5' },
                              { id: 'pb', label: 'PB' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGhostMode(opt.id)}
                              className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                ghostMode === opt.id
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'text-zinc-600 hover:bg-white/60'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[10px] text-zinc-500 leading-snug">
                        Thanh tiến độ chạy theo mốc Ao5 hoặc PB Single để biết lượt này đang sub hay quá mốc.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {pbBanner && !isFocusHidden && (
              <div className="rt-micro-pop mt-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 text-xs font-black flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> {pbBanner}
              </div>
            )}

            {/* Big Centered Readout */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Khu vực bấm đồng hồ Rubik"
              onPointerDown={() => handlePressDown()}
              onPointerUp={() => handlePressUp()}
              className="py-6 md:py-10 text-center flex-1 flex flex-col items-center justify-center w-full touch-none cursor-pointer focus:outline-none"
            >
              {cfopSplitEnabled && phase === 'RUNNING' && (
                <div className="mb-3 flex items-center gap-1.5">
                  {CFOP_PHASE_META.map((p, idx) => {
                    const active = splitMarksMs.length === idx;
                    const done = splitMarksMs.length > idx;
                    return (
                      <span
                        key={p.key}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-all ${
                          active
                            ? 'bg-indigo-600 text-white scale-105'
                            : done
                              ? 'bg-emerald-500/20 text-emerald-700'
                              : 'bg-zinc-500/10 text-zinc-500'
                        }`}
                      >
                        {p.label}
                      </span>
                    );
                  })}
                </div>
              )}

              <div
                className={`app-timer-glow font-black leading-none transition-[color,transform] duration-150 ${timerColor} ${
                  phase === 'HOLDING'
                    ? 'scale-[0.975]'
                    : phase === 'READY'
                      ? 'rt-ready-pop'
                      : ''
                } ${
                  phase === 'RUNNING' && hideTimeWhileSolving
                    ? 'text-4xl sm:text-5xl md:text-6xl tracking-tight text-zinc-400 animate-pulse'
                    : 'text-7xl sm:text-8xl md:text-9xl font-mono tab-nums'
                }`}
              >
                {mainDisplay}
              </div>

              {phase === 'RUNNING' && !hideTimeWhileSolving && ghostTargetMs && ghostTargetMs > 0 && (
                <div className="w-full max-w-sm mt-5 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-zinc-500/15 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-75"
                      style={{
                        width: `${Math.min(100, ghostRatio * 100)}%`,
                        backgroundColor: ghostBarColor,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono font-bold text-zinc-500">
                    <span>Mốc {ghostMode.toUpperCase()}: {formatMs(ghostTargetMs)}</span>
                    <span style={{ color: ghostBarColor }}>
                      {ghostRatio <= 1 ? `Đang sub-${ghostMode.toUpperCase()}` : `+${formatMs(elapsedMs - ghostTargetMs)}`}
                    </span>
                  </div>
                </div>
              )}

              <p className="text-xs font-semibold text-zinc-500 mt-4">
                {phase === 'IDLE' &&
                  (inspectionEnabled
                    ? 'Chạm / Space bắt đầu 15s Inspection • Giữ 0.3s để sẵn sàng'
                    : 'Giữ Space / Chạm 0.3s (Đỏ → Xanh), thả ra để chạy')}
                {phase === 'INSPECTING' && 'Đang quan sát! Giữ 0.3s để bắt đầu giải'}
                {phase === 'HOLDING' && 'Tiếp tục giữ...'}
                {phase === 'READY' && 'SẴN SÀNG! Thả tay để bắt đầu'}
                {phase === 'RUNNING' &&
                  (cfopSplitEnabled && splitMarksMs.length < 3
                    ? `Chạm / Space chốt pha ${CFOP_PHASE_META[splitMarksMs.length].label} (${splitMarksMs.length + 1}/4)`
                    : 'Đang giải — Chạm bất kỳ để dừng')}
              </p>
            </div>

            {/* Clean Unified Bottom Action Strip */}
            <div
              key={latestSolve?.id ?? 'empty'}
              className={`rt-slide-up flex flex-wrap items-center justify-center gap-1.5 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {latestSolve ? (
                <>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-500/8">
                    {(['OK', 'PLUS2', 'DNF'] as SolvePenalty[]).map((p) => {
                      const active = latestSolve.penalty === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onUpdatePenalty(latestSolve.id, p)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            active ? 'shadow-xs' : 'text-zinc-600 hover:bg-white/70'
                          }`}
                          style={
                            active
                              ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                              : undefined
                          }
                        >
                          {p === 'PLUS2' ? '+2' : p}
                        </button>
                      );
                    })}
                  </div>

                  {onTagSolveCombo && (
                    <button
                      type="button"
                      onClick={() => setTagModalSolve(latestSolve)}
                      className={`neo-btn px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                        latestSolve.ollCaseId && latestSolve.pllCaseId
                          ? 'bg-indigo-600 text-white'
                          : isLatestSlow
                            ? 'bg-amber-400/90 text-zinc-900'
                            : 'bg-white text-zinc-700'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {latestSolve.ollCaseId && latestSolve.pllCaseId
                        ? `${OLL_BY_ID[latestSolve.ollCaseId]?.item.label ?? 'OLL'} + ${PLL_BY_ID[latestSolve.pllCaseId]?.item.label ?? 'PLL'}`
                        : isLatestSlow
                          ? 'Gắn OLL/PLL (chậm)'
                          : 'OLL/PLL'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleShare('copy')}
                    className="neo-btn bg-white text-zinc-700 px-2.5 py-1.5 text-xs flex items-center gap-1"
                    title="Xuất thẻ thành tích PNG"
                  >
                    {shareStatus !== 'idle' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        {shareStatus === 'copied' ? 'Đã copy' : 'Đã tải'}
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" /> Share
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSolve(latestSolve.id)}
                    className="neo-btn bg-white text-red-600 p-1.5"
                    title="Xóa lượt vừa giải"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <span className="text-xs font-semibold text-zinc-500">
                  Chạm hoặc bấm Space để bắt đầu lượt giải đầu tiên
                </span>
              )}
            </div>
          </div>

          {/* Clean 4-Stat Strip (borderless) */}
          <div
            className={`grid grid-cols-4 transition-opacity duration-200 ${
              isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <div className="py-3 px-2 text-center">
              <div className="text-[11px] font-medium text-zinc-500">Ao5</div>
              <div className="font-mono text-lg sm:text-xl font-bold tab-nums mt-0.5">
                {formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf)}
              </div>
              <div className="text-[10px] text-zinc-400 hidden sm:block">
                Best {formatMs(stats.bestAo5Ms)}
              </div>
            </div>
            <div className="py-3 px-2 text-center">
              <div className="text-[11px] font-medium text-zinc-500">Ao12</div>
              <div className="font-mono text-lg sm:text-xl font-bold tab-nums mt-0.5">
                {formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf)}
              </div>
              <div className="text-[10px] text-zinc-400 hidden sm:block">
                Best {formatMs(stats.bestAo12Ms)}
              </div>
            </div>
            <div className="py-3 px-2 text-center">
              <div className="text-[11px] font-medium text-zinc-500">Best</div>
              <div className="font-mono text-lg sm:text-xl font-bold text-emerald-600 tab-nums mt-0.5">
                {formatMs(stats.bestSingleMs)}
              </div>
              <div className="text-[10px] text-zinc-400 hidden sm:block">PB Single</div>
            </div>
            <div className="py-3 px-2 text-center">
              <div className="text-[11px] font-medium text-zinc-500">Mean</div>
              <div className="font-mono text-lg sm:text-xl font-bold tab-nums mt-0.5">
                {formatMs(stats.meanMs)}
              </div>
              <div className="text-[10px] text-zinc-400 hidden sm:block">
                {stats.totalSolves} lượt
              </div>
            </div>
          </div>

          {/* CFOP 4-Phase Diagnosis (Only shown when CFOP split mode recorded a solve) */}
          {cfopDiagnosis && !isFocusHidden && (
            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Layers className="w-4 h-4 text-zinc-500" />
                  Phân tích 4 pha CFOP lượt vừa rồi
                </div>
                {cfopDiagnosis.bottleneck && onOpenHandbookCategory && (
                  <button
                    type="button"
                    onClick={() => onOpenHandbookCategory(cfopDiagnosis.bottleneck.handbookCat!)}
                    className="neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1"
                    style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                  >
                    Luyện {cfopDiagnosis.bottleneck.label} ngay <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-zinc-500/15">
                {cfopDiagnosis.items.map((item) => (
                  <div
                    key={item.key}
                    style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: item.color }}
                    title={`${item.label}: ${formatMs(item.ms)} (${item.pct}%)`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-4 text-center">
                {cfopDiagnosis.items.map((item) => (
                  <div key={item.key} className="py-1 px-1.5">
                    <div className="text-[10px] font-semibold" style={{ color: item.color }}>
                      {item.label}
                    </div>
                    <div className="font-mono text-xs font-bold tab-nums">{formatMs(item.ms)}</div>
                    <div className="text-[10px] text-zinc-500">
                      {item.pct}% / {item.targetPct}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT (4 cols): Compact Global Ranking (with toggle to Session History) */}
        <div
          className={`lg:col-span-4 p-4 lg:border-l border-zinc-200/80 flex flex-col min-h-[420px] lg:max-h-[490px] transition-opacity duration-200 ${
            isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-black flex items-center gap-1.5">
              {rightPanelTab === 'ranking' ? (
                <>
                  <Trophy className="w-3.5 h-3.5 text-amber-500" /> Bảng xếp hạng
                </>
              ) : (
                <>
                  <History className="w-3.5 h-3.5 text-zinc-500" /> Lịch sử phiên
                </>
              )}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRightPanelTab('ranking')}
                className={`px-2.5 py-1.5 sm:py-1 rounded-md text-xs sm:text-[11px] font-bold transition-colors cursor-pointer ${
                  rightPanelTab === 'ranking'
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-500 hover:bg-zinc-500/10'
                }`}
              >
                BXH
              </button>
              <button
                type="button"
                onClick={() => setRightPanelTab('history')}
                className={`px-2.5 py-1.5 sm:py-1 rounded-md text-xs sm:text-[11px] font-bold transition-colors cursor-pointer ${
                  rightPanelTab === 'history'
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-500 hover:bg-zinc-500/10'
                }`}
              >
                Phiên ({solves.length})
              </button>
            </div>
          </div>

          {rightPanelTab === 'ranking' ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-500/8 mb-2.5">
                {(
                  [
                    { id: 'solves', label: 'Lượt' },
                    { id: 'ao5', label: 'Ao5' },
                    { id: 'ao12', label: 'Ao12' },
                    { id: 'single', label: 'Single' },
                  ] as const
                ).map((tab) => {
                  const active = rankMetric === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRankMetric(tab.id)}
                      className={`py-2 sm:py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-500 hover:text-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-12 text-[10.5px] font-bold text-zinc-500 px-2 pb-1.5 border-b border-zinc-200">
                <span className="col-span-2">#</span>
                <span className="col-span-6">Cuber</span>
                <span className="col-span-4 text-right">
                  {rankMetric === 'solves'
                    ? 'Số lượt'
                    : rankMetric === 'ao5'
                      ? 'Best Ao5'
                      : rankMetric === 'ao12'
                        ? 'Best Ao12'
                        : 'Single'}
                </span>
              </div>

              <div className="overflow-y-auto divide-y divide-zinc-200/60 flex-1 mt-1">
                {rankLoading && rankEntries.length === 0 ? (
                  <div className="py-14 text-center text-xs font-semibold text-zinc-400">
                    Đang tải bảng xếp hạng...
                  </div>
                ) : rankError ? (
                  <div className="py-12 px-3 text-center space-y-2.5">
                    <p className="text-xs font-semibold text-zinc-500">{rankError}</p>
                    <button
                      type="button"
                      onClick={() => setRankReloadKey((k) => k + 1)}
                      className="neo-btn bg-white px-3 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Thử lại
                    </button>
                  </div>
                ) : rankEntries.length === 0 ? (
                  <div className="py-14 text-center text-xs font-semibold text-zinc-500">
                    Chưa có dữ liệu xếp hạng.
                  </div>
                ) : (
                  rankEntries.map((entry) => {
                    const isTop1 = entry.rank === 1;
                    const isTop2 = entry.rank === 2;
                    const isTop3 = entry.rank === 3;
                    const isMe =
                      !isGuest &&
                      playerName &&
                      entry.displayName.toLowerCase() === playerName.toLowerCase();
                    return (
                      <div
                        key={entry.userId}
                        className={`grid grid-cols-12 items-center px-2 py-1.5 text-xs rounded-lg ${
                          isMe ? 'bg-amber-500/12 font-bold' : 'hover:bg-zinc-500/8'
                        }`}
                      >
                        <span
                          className={`col-span-2 font-mono font-black ${
                            isTop1
                              ? 'text-amber-500'
                              : isTop2
                                ? 'text-slate-400'
                                : isTop3
                                  ? 'text-amber-700'
                                  : 'text-zinc-500'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <div className="col-span-6 min-w-0 pr-1">
                          <div className="truncate font-bold text-zinc-900">
                            {entry.displayName}
                          </div>
                          {rankMetric !== 'solves' && (
                            <div className="text-[10px] text-zinc-400 font-mono truncate">
                              {entry.totalSolves.toLocaleString()} lượt
                            </div>
                          )}
                        </div>
                        <span className="col-span-4 text-right font-mono font-extrabold tab-nums text-zinc-900">
                          {rankMetric === 'solves'
                            ? `${entry.totalSolves.toLocaleString()}`
                            : `${formatMs(entry.timeMs)}s`}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between gap-1.5 mb-2.5">
              <select
                value={activeSessionId}
                onChange={(e) => onSelectSession(e.target.value)}
                className="neo-input text-xs py-1.5 flex-1 min-w-0"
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
                    type="button"
                    onClick={() => setAddingSession((v) => !v)}
                    className="neo-btn bg-white p-1.5"
                    title="Tạo session mới"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {sessions.length > 1 &&
                    !sessions.find((s) => s.id === activeSessionId)?.isDefault && (
                      <button
                        type="button"
                        onClick={() => onDeleteSession(activeSessionId)}
                        className="neo-btn bg-white text-red-600 p-1.5"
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
                <button
                  type="submit"
                  className="neo-btn px-2.5 py-1 text-xs"
                  style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                >
                  Lưu
                </button>
              </form>
            )}

            <div className="grid grid-cols-12 text-[11px] font-bold text-zinc-500 px-2 pb-1.5 border-b border-zinc-200">
              <span className="col-span-2">#</span>
              <span className="col-span-4">Time</span>
              <span className="col-span-3">Ao5</span>
              <span className="col-span-3 text-right">Ao12</span>
            </div>

            <div className="overflow-y-auto divide-y divide-zinc-200/60 flex-1 mt-1">
              {solves.length === 0 ? (
                <div className="py-14 text-center text-xs font-semibold text-zinc-500">
                  Chưa có lượt giải nào.
                </div>
              ) : (
                solves.map((s, i) => {
                  const num = solves.length - i;
                  const isBest = stats.bestSingleMs !== null && s.effectiveMs === stats.bestSingleMs;
                  return (
                    <div
                      key={s.id}
                      className="grid grid-cols-12 items-center px-2 py-1.5 text-xs font-mono hover:bg-zinc-500/8 rounded-lg group"
                    >
                      <span className="col-span-2 text-zinc-500">#{num}</span>
                      <span
                        className={`col-span-4 font-bold tab-nums ${
                          s.penalty === 'DNF'
                            ? 'text-red-500'
                            : isBest
                              ? 'text-emerald-600'
                              : 'text-zinc-900'
                        }`}
                      >
                        {formatSolveDisplay(s.effectiveMs, s.penalty)}
                      </span>
                      <span className="col-span-3 tab-nums text-zinc-600">
                        {formatAverageDisplay(s.ao5Ms, s.ao5Dnf)}
                      </span>
                      <div className="col-span-3 flex items-center justify-end gap-1">
                        <span className="tab-nums text-zinc-500 group-hover:hidden">
                          {formatAverageDisplay(s.ao12Ms, s.ao12Dnf)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSolve(s.id)}
                          className="hidden group-hover:inline-flex text-red-500 cursor-pointer"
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
          )}
        </div>
      </div>

      {/* Row 3: BOTTOM ROW (single top hairline separator) */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 border-t border-zinc-200/80 items-stretch transition-opacity duration-200 ${
          isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* 1. Progress Trend Chart (5 cols) */}
        <div className="lg:col-span-5 p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-zinc-500" />
              Biểu đồ tiến bộ (30 lượt gần nhất)
            </span>
            <div className="flex items-center gap-2.5 text-[11px] font-medium text-zinc-500">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#3b82f6] inline-block" /> Single
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#ef4444] inline-block" /> Ao5
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center">
            {chartData.length >= 2 ? (
              <Suspense
                fallback={
                  <div className="h-44 flex items-center justify-center text-xs font-medium text-zinc-500">
                    Đang tải biểu đồ...
                  </div>
                }
              >
                <SolveTrendChart data={chartData} />
              </Suspense>
            ) : (
              <div className="py-12 text-center text-xs font-medium text-zinc-400">
                Giải ít nhất 2 lượt để hiển thị biểu đồ tiến bộ
              </div>
            )}
          </div>
        </div>

        {/* 2. Sub-X Time Distribution + Daily Ao5 Quick Bar (4 cols) */}
        <div className="lg:col-span-4 p-4 flex flex-col justify-between gap-3.5 min-w-0">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Phân bố ngưỡng thời gian</span>
              <span className="text-[11px] font-medium text-zinc-500">
                {timeDistribution.total} lượt hợp lệ
              </span>
            </div>

            <div className="space-y-2">
              {timeDistribution.buckets.map((b) => (
                <div key={b.label} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-3 font-mono text-[11px] font-medium text-zinc-600">
                    {b.label}
                  </span>
                  <div className="col-span-7 h-1.5 rounded-full bg-zinc-500/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${b.pct}%`, backgroundColor: b.color }}
                    />
                  </div>
                  <span className="col-span-2 font-mono text-[11px] font-medium text-zinc-500 text-right tab-nums">
                    {b.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
                Daily Ao5 hôm nay
              </div>
              <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                5 scramble chung toàn server · Đua BXH Ngày
              </p>
            </div>
            {onOpenDaily && (
              <button
                type="button"
                onClick={onOpenDaily}
                className="neo-btn px-3 py-1.5 text-xs shrink-0 flex items-center gap-1"
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                Giải ngay <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* 3. Always-Visible 2D / 3D Scramble Preview (3 cols) */}
        <div className="hidden lg:flex lg:col-span-3 p-4 flex-col justify-between gap-2 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5 text-zinc-500" />
              Mô phỏng Scramble
            </span>
            <div className="inline-flex gap-0.5 p-0.5 rounded-lg bg-zinc-500/10">
              <button
                type="button"
                onClick={() => setCubePreviewMode('2d')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  cubePreviewMode === '2d' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
                }`}
              >
                2D
              </button>
              <button
                type="button"
                onClick={() => setCubePreviewMode('3d')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  cubePreviewMode === '3d' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
                }`}
              >
                3D
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center">
            {cubePreviewMode === '2d' ? (
              <CubeNet2D scramble={scramble} stickerSize={15} />
            ) : (
              <div className="w-full">
                <Suspense
                  fallback={
                    <div className="h-[220px] flex items-center justify-center text-xs font-medium text-zinc-500">
                      Đang tải khối 3D...
                    </div>
                  }
                >
                  <Cube3DPreview algorithm={scramble} category="pll" mode="scramble" />
                </Suspense>
              </div>
            )}
          </div>

          <div className="text-center text-[10.5px] font-medium text-zinc-500">
            {cubePreviewMode === '2d' ? 'Trắng trên · Xanh lá trước' : 'Tua từng bước Scramble'}
          </div>
        </div>
      </div>
      </div>

      {/* Mobile Cube Popup */}
      {showMobileCube && (
        <div
          className="rt-backdrop-enter fixed inset-0 z-50 lg:hidden flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setShowMobileCube(false)}
        >
          <div
            className="rt-modal-enter neo-card p-4 w-full max-w-xs space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase">Mô phỏng Scramble</span>
              <button
                type="button"
                onClick={() => setShowMobileCube(false)}
                aria-label="Đóng"
                className="neo-btn bg-white p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 rounded-lg bg-zinc-500/8 font-mono text-xs font-bold text-center">
              {scramble}
            </div>
            <div className="flex justify-center py-1">
              <CubeNet2D scramble={scramble} stickerSize={16} />
            </div>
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
