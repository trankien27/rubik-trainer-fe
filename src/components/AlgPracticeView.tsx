import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Dumbbell,
  Eye,
  EyeOff,
  HardDrive,
  History,
  Image as ImageIcon,
  Shuffle,
  Timer as TimerIcon,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CfopCase, CfopCategoryMeta } from '../data/cfopHandbook';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { evaluateWcaAo5, formatAo5Value } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import type { AlgPracticeSolveDto, SolvePenalty, UserDto } from '../types/api';
import { Cube3DPreview } from './Cube3DPreview';
import { LastLayerPreview2D } from './LastLayerPreview2D';

export interface PracticeCaseItem {
  item: CfopCase;
  groupTitle: string;
}

export interface PracticeAttempt {
  id: string;
  rawMs: number;
  penalty: SolvePenalty;
  createdAt: string;
}

export type PracticeStore = Record<string, PracticeAttempt[]>;

/**
 * Computes the exact inverse (Setup) algorithm from a solve algorithm:
 * reverses move order and inverts each turn (R <-> R', U2 -> U2).
 */
function invertAlgorithm(raw: string): string {
  const tokens = raw
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const inverted: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i].replace(/^([XYZ])/, (m) => m.toLowerCase());
    const match = token.match(/^([RLUDFBrludfbMESxyz])(2'?|'|2)?$/);
    if (!match) {
      inverted.push(token);
      continue;
    }
    const base = match[1];
    const mod = match[2] ?? '';
    if (mod === '2' || mod === "2'") {
      inverted.push(`${base}2`);
    } else if (mod === "'") {
      inverted.push(base);
    } else {
      inverted.push(`${base}'`);
    }
  }
  return inverted.join(' ');
}

function getEffectiveMs(attempt: PracticeAttempt): number | null {
  if (attempt.penalty === 'DNF') return null;
  return attempt.penalty === 'PLUS2' ? attempt.rawMs + 2000 : attempt.rawMs;
}

interface AlgPracticeViewProps {
  user: UserDto | null;
  categoryMeta: CfopCategoryMeta;
  cases: PracticeCaseItem[];
  initialCaseId?: string | null;
  learnedIds: Set<string>;
  practiceStore: PracticeStore;
  onChangeStore: React.Dispatch<React.SetStateAction<PracticeStore>>;
  onToggleLearned: (caseId: string) => void;
  onBack: () => void;
}

export function AlgPracticeView({
  user,
  categoryMeta,
  cases,
  initialCaseId,
  learnedIds,
  practiceStore: store,
  onChangeStore: setStore,
  onToggleLearned,
  onBack,
}: AlgPracticeViewProps) {
  const [currentCaseId, setCurrentCaseId] = useState<string>(
    () => initialCaseId ?? cases[0]?.item.id ?? ''
  );
  const [practiceMode, setPracticeMode] = useState<'single' | 'random'>('single');
  const [hideSolveAlg, setHideSolveAlg] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const [inspectionEnabled, setInspectionEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedField, setCopiedField] = useState<'setup' | 'solve' | null>(null);

  const pendingCreatesRef = useRef<Map<string, Promise<AlgPracticeSolveDto | null>>>(new Map());
  const deletedTempIdsRef = useRef<Set<string>>(new Set());

  const activeEntry = useMemo(
    () => cases.find((c) => c.item.id === currentCaseId) ?? cases[0] ?? null,
    [cases, currentCaseId]
  );

  const activeIndex = useMemo(() => {
    if (!activeEntry) return -1;
    return cases.findIndex((c) => c.item.id === activeEntry.item.id);
  }, [cases, activeEntry]);

  const setupAlg = useMemo(
    () => (activeEntry ? invertAlgorithm(activeEntry.item.algorithm) : ''),
    [activeEntry]
  );

  const attempts = useMemo(
    () => (activeEntry ? store[activeEntry.item.id] ?? [] : []),
    [store, activeEntry]
  );

  const stats = useMemo(() => {
    const effList = attempts.map(getEffectiveMs);
    const valid = effList.filter((v): v is number => v !== null);
    const bestMs = valid.length > 0 ? Math.min(...valid) : null;
    const meanMs =
      valid.length > 0 ? Math.round(valid.reduce((sum, v) => sum + v, 0) / valid.length) : null;
    const latest5 = effList.slice(0, 5);
    const ao5 = latest5.length === 5 ? evaluateWcaAo5(latest5) : null;
    return { total: attempts.length, bestMs, meanMs, ao5 };
  }, [attempts]);

  const pickRandomCase = useCallback(
    (excludeId?: string) => {
      if (cases.length === 0) return;
      if (cases.length === 1) {
        setCurrentCaseId(cases[0].item.id);
        return;
      }
      const pool = excludeId ? cases.filter((c) => c.item.id !== excludeId) : cases;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (chosen) {
        setCurrentCaseId(chosen.item.id);
        setShow3D(false);
      }
    },
    [cases]
  );

  const handleFinishSolve = useCallback(
    (rawMs: number, penalty: SolvePenalty) => {
      if (!activeEntry) return;
      const caseId = activeEntry.item.id;
      const tempId = user ? `temp-${crypto.randomUUID()}` : crypto.randomUUID();
      const nextAttempt: PracticeAttempt = {
        id: tempId,
        rawMs,
        penalty,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({
        ...prev,
        [caseId]: [nextAttempt, ...(prev[caseId] ?? [])].slice(0, 100),
      }));

      if (user) {
        const createPromise = api
          .createAlgPracticeSolve({
            caseId,
            category: categoryMeta.key,
            rawMs,
            penalty,
          })
          .catch(() => null);

        pendingCreatesRef.current.set(tempId, createPromise);
        void createPromise.then((saved) => {
          pendingCreatesRef.current.delete(tempId);
          if (deletedTempIdsRef.current.has(tempId) || !saved) return;
          setStore((prev) => ({
            ...prev,
            [caseId]: (prev[caseId] ?? []).map((a) =>
              a.id === tempId ? { ...a, id: saved.id, createdAt: saved.createdAt } : a
            ),
          }));
        });
      }

      if (practiceMode === 'random' && cases.length > 1) {
        pickRandomCase(caseId);
      }
    },
    [activeEntry, cases.length, categoryMeta.key, pickRandomCase, practiceMode, setStore, user]
  );

  const {
    phase,
    elapsedMs,
    inspectionLeft,
    inspectionPenalty,
    handlePressDown,
    handlePressUp,
    cancelAll,
    setElapsedMs,
  } = useWcaTimer({
    inspectionEnabled,
    soundEnabled,
    disabled: !activeEntry,
    onFinish: handleFinishSolve,
  });

  function handleStepCase(delta: -1 | 1) {
    if (cases.length <= 1 || activeIndex < 0) return;
    cancelAll();
    setElapsedMs(0);
    setShow3D(false);
    const nextIdx = (activeIndex + delta + cases.length) % cases.length;
    setCurrentCaseId(cases[nextIdx].item.id);
  }

  async function handleUpdatePenalty(attemptId: string, penalty: SolvePenalty) {
    if (!activeEntry) return;
    const caseId = activeEntry.item.id;
    setStore((prev) => ({
      ...prev,
      [caseId]: (prev[caseId] ?? []).map((a) => (a.id === attemptId ? { ...a, penalty } : a)),
    }));

    if (!user) return;
    let targetId = attemptId;
    if (attemptId.startsWith('temp-')) {
      const pending = pendingCreatesRef.current.get(attemptId);
      if (!pending) return;
      const created = await pending;
      if (!created || deletedTempIdsRef.current.has(attemptId)) return;
      targetId = created.id;
    }
    await api.updateAlgPracticeSolve(targetId, { penalty }).catch(() => {});
  }

  async function handleDeleteAttempt(attemptId: string) {
    if (!activeEntry) return;
    const caseId = activeEntry.item.id;
    setStore((prev) => ({
      ...prev,
      [caseId]: (prev[caseId] ?? []).filter((a) => a.id !== attemptId),
    }));

    if (!user) return;
    if (attemptId.startsWith('temp-')) {
      deletedTempIdsRef.current.add(attemptId);
      const pending = pendingCreatesRef.current.get(attemptId);
      if (pending) {
        const created = await pending;
        if (created) {
          await api.deleteAlgPracticeSolve(created.id).catch(() => {});
        }
      }
      deletedTempIdsRef.current.delete(attemptId);
      return;
    }
    await api.deleteAlgPracticeSolve(attemptId).catch(() => {});
  }

  function handleClearCaseHistory() {
    if (!activeEntry) return;
    const caseId = activeEntry.item.id;
    setStore((prev) => {
      const next = { ...prev };
      delete next[caseId];
      return next;
    });
    if (user) {
      void api.clearAlgPracticeCaseSolves(caseId).catch(() => {});
    }
  }

  async function handleCopyText(field: 'setup' | 'solve', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 1400);
    } catch {
      // ignore clipboard errors
    }
  }

  if (!activeEntry) {
    return (
      <div className="neo-card p-8 text-center space-y-3">
        <p className="text-sm font-black">Chưa có công thức nào để luyện tập.</p>
        <button type="button" onClick={onBack} className="neo-btn bg-[#facc15] px-4 py-2 text-xs">
          Quay lại Cẩm nang
        </button>
      </div>
    );
  }

  const isLearned = learnedIds.has(activeEntry.item.id);
  const timerColor =
    phase === 'HOLDING'
      ? 'text-[#ef4444]'
      : phase === 'READY'
        ? 'text-[#16a34a]'
        : phase === 'INSPECTING'
          ? 'text-[#f97316]'
          : 'text-zinc-900';

  const latestAttempt = attempts[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Top Practice Bar */}
      <div className="neo-card p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              cancelAll();
              onBack();
            }}
            className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1.5 text-zinc-900"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại Cẩm nang
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1 ${categoryMeta.accentBg} ${categoryMeta.accentText}`}
            >
              <Dumbbell className="w-3.5 h-3.5" /> Luyện {categoryMeta.shortLabel}
            </span>
            <span className="px-2.5 py-1 rounded-lg border-2 border-zinc-900 bg-[#fef08a] text-xs font-black">
              {activeEntry.item.label}
            </span>
            <span className="hidden sm:inline text-xs font-bold text-zinc-600">
              {activeEntry.groupTitle}
            </span>
          </div>
        </div>

        {/* Mode & Case Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-lg border-2 border-zinc-900 overflow-hidden text-[11px] font-black">
            <button
              type="button"
              onClick={() => setPracticeMode('single')}
              className={`px-2.5 py-1 cursor-pointer ${
                practiceMode === 'single' ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-800'
              }`}
              title="Lặp lại 1 công thức đang chọn"
            >
              Lặp 1 mẫu
            </button>
            <button
              type="button"
              onClick={() => setPracticeMode('random')}
              className={`px-2.5 py-1 border-l-2 border-zinc-900 cursor-pointer ${
                practiceMode === 'random' ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-800'
              }`}
              title="Tự động đổi ngẫu nhiên sau mỗi lần bấm giờ"
            >
              Ngẫu nhiên
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleStepCase(-1)}
            disabled={cases.length <= 1}
            aria-label="Công thức trước"
            className="neo-btn bg-white p-1.5 text-zinc-900"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-black text-zinc-600 tab-nums px-1">
            {activeIndex + 1}/{cases.length}
          </span>
          <button
            type="button"
            onClick={() => handleStepCase(1)}
            disabled={cases.length <= 1}
            aria-label="Công thức tiếp theo"
            className="neo-btn bg-white p-1.5 text-zinc-900"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              cancelAll();
              setElapsedMs(0);
              pickRandomCase(activeEntry.item.id);
            }}
            disabled={cases.length <= 1}
            className="neo-btn bg-[#fef08a] px-2.5 py-1.5 text-xs flex items-center gap-1 text-zinc-900"
            title="Chọn ngẫu nhiên 1 công thức khác"
          >
            <Shuffle className="w-3.5 h-3.5" /> Đổi mẫu
          </button>
        </div>
      </div>

      {/* Main 2-Column Practice Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column (7/12): Setup + Solve + Timer */}
        <div className="lg:col-span-7 space-y-4">
          {/* Setup & Solve Formulas Card */}
          <div className="neo-card p-4 space-y-3">
            {/* Setup Formula */}
            <div className="rounded-xl bg-[#dbeafe] border-2 border-zinc-900 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-800">
                  1. Công thức Setup (từ Rubik đã giải → ra thế {activeEntry.item.label})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText('setup', setupAlg)}
                  className="px-2 py-0.5 rounded-md border border-zinc-900 bg-white text-[11px] font-black flex items-center gap-1 cursor-pointer hover:bg-zinc-50"
                >
                  {copiedField === 'setup' ? (
                    <>
                      <Check className="w-3 h-3 text-[#16a34a]" /> Đã copy
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <div className="font-mono text-sm md:text-base font-black text-zinc-900 break-words">
                {setupAlg}
              </div>
            </div>

            {/* Solve Formula */}
            <div className="rounded-xl bg-[#fef9c3] border-2 border-zinc-900 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-800">
                  2. Công thức giải ({categoryMeta.shortLabel} • {activeEntry.item.label})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHideSolveAlg((v) => !v)}
                    className="px-2 py-0.5 rounded-md border border-zinc-900 bg-white text-[11px] font-black flex items-center gap-1 cursor-pointer hover:bg-zinc-50"
                  >
                    {hideSolveAlg ? (
                      <>
                        <Eye className="w-3 h-3" /> Hiện
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Ẩn để nhớ
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyText('solve', activeEntry.item.algorithm)}
                    className="px-2 py-0.5 rounded-md border border-zinc-900 bg-white text-[11px] font-black flex items-center gap-1 cursor-pointer hover:bg-zinc-50"
                  >
                    {copiedField === 'solve' ? (
                      <>
                        <Check className="w-3 h-3 text-[#16a34a]" /> Đã copy
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
              {hideSolveAlg ? (
                <button
                  type="button"
                  onClick={() => setHideSolveAlg(false)}
                  className="w-full py-2 rounded-lg border-2 border-dashed border-zinc-900 bg-white/70 text-xs font-black text-zinc-600 cursor-pointer hover:bg-white"
                >
                  Đang ẩn công thức — Bấm vào đây để xem đáp án
                </button>
              ) : (
                <div className="font-mono text-base md:text-lg font-black text-zinc-900 break-words">
                  {activeEntry.item.algorithm}
                </div>
              )}
            </div>
          </div>

          {/* Interactive WCA Timer Surface */}
          <div className="neo-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-zinc-700">
                <TimerIcon className="w-4 h-4" />
                <span>Bấm giờ luyện tập</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    cancelAll();
                    setInspectionEnabled((v) => !v);
                  }}
                  className={`neo-btn px-2.5 py-1 text-[11px] ${
                    inspectionEnabled ? 'bg-[#facc15] text-zinc-900' : 'bg-white text-zinc-700'
                  }`}
                >
                  Inspection 15s: {inspectionEnabled ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="neo-btn bg-white p-1.5 text-zinc-800"
                  title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLearned(activeEntry.item.id)}
                  aria-pressed={isLearned}
                  className={`neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1 ${
                    isLearned ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-800'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isLearned ? 'Đã thuộc' : 'Đánh dấu thuộc'}
                </button>
              </div>
            </div>

            <div
              onPointerDown={handlePressDown}
              onPointerUp={handlePressUp}
              className="rounded-xl bg-[#fffdf5] border-2 border-zinc-900 py-10 md:py-14 px-4 text-center select-none touch-none cursor-pointer transition-colors hover:bg-[#fef9c3]/40"
            >
              <div className={`text-6xl md:text-7xl font-mono font-black tab-nums leading-none ${timerColor}`}>
                {phase === 'INSPECTING'
                  ? inspectionPenalty === 'PLUS2'
                    ? '+2'
                    : `${Math.max(0, inspectionLeft)}`
                  : formatMs(phase === 'HOLDING' || phase === 'READY' ? 0 : elapsedMs)}
              </div>
              <p className="text-xs font-bold text-zinc-600 mt-3">
                {phase === 'RUNNING'
                  ? 'Nhấn phím bất kỳ hoặc chạm để dừng giờ'
                  : phase === 'READY'
                    ? 'Thả tay để bắt đầu chạy!'
                    : phase === 'HOLDING'
                      ? 'Giữ nguyên đến khi số chuyển xanh...'
                      : phase === 'INSPECTING'
                        ? 'Đang quan sát — giữ Space / chạm để sẵn sàng'
                        : inspectionEnabled
                          ? 'Nhấn Space / Chạm để bắt đầu Inspection 15s'
                          : 'Giữ phím Space (hoặc chạm giữ khung này) 0.3s rồi thả để bấm giờ'}
              </p>
            </div>

            {/* Quick penalty buttons for the most recent attempt */}
            {latestAttempt && phase === 'IDLE' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-zinc-50 border-2 border-zinc-900 text-xs">
                <span className="font-bold text-zinc-700">
                  Lần gần nhất:{' '}
                  <strong className="font-mono text-zinc-900">
                    {formatSolveDisplay(getEffectiveMs(latestAttempt), latestAttempt.penalty)}
                  </strong>
                </span>
                <div className="flex items-center gap-1">
                  {(['OK', 'PLUS2', 'DNF'] as const).map((pen) => (
                    <button
                      key={pen}
                      type="button"
                      onClick={() => handleUpdatePenalty(latestAttempt.id, pen)}
                      className={`px-2 py-0.5 rounded-md border border-zinc-900 text-[11px] font-black cursor-pointer ${
                        latestAttempt.penalty === pen
                          ? pen === 'OK'
                            ? 'bg-[#22c55e] text-zinc-900'
                            : pen === 'PLUS2'
                              ? 'bg-[#f97316] text-white'
                              : 'bg-[#ef4444] text-white'
                          : 'bg-white text-zinc-800'
                      }`}
                    >
                      {pen === 'PLUS2' ? '+2' : pen}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (5/12): Visual Preview (2D / 3D) + Recorded Time Log */}
        <div className="lg:col-span-5 space-y-4">
          {/* Preview Card (2D default, 1-click to 3D) */}
          <div className="neo-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-zinc-800">
                Minh họa {categoryMeta.shortLabel} • {activeEntry.item.label}
              </span>
              <div className="inline-flex rounded-lg border-2 border-zinc-900 overflow-hidden text-[11px] font-black">
                <button
                  type="button"
                  onClick={() => setShow3D(false)}
                  className={`px-2 py-0.5 flex items-center gap-1 cursor-pointer ${
                    !show3D ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                  }`}
                >
                  <ImageIcon className="w-3 h-3" /> 2D
                </button>
                <button
                  type="button"
                  onClick={() => setShow3D(true)}
                  className={`px-2 py-0.5 flex items-center gap-1 border-l-2 border-zinc-900 cursor-pointer ${
                    show3D ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                  }`}
                >
                  <Box className="w-3 h-3" /> 3D
                </button>
              </div>
            </div>

            {show3D ? (
              <Cube3DPreview algorithm={activeEntry.item.algorithm} category={categoryMeta.key} />
            ) : (
              <button
                type="button"
                onClick={() => setShow3D(true)}
                className="w-full rounded-xl bg-[#fffdf5] border-2 border-zinc-900 py-4 flex flex-col items-center justify-center gap-2 hover:bg-[#fef9c3]/50 transition-colors cursor-pointer"
                title="Bấm để xem mô hình 3D"
              >
                {activeEntry.item.image ? (
                  <img
                    src={activeEntry.item.image}
                    alt={`${categoryMeta.shortLabel} ${activeEntry.item.label}`}
                    className="w-28 h-28 object-contain select-none"
                  />
                ) : (
                  <LastLayerPreview2D algorithm={activeEntry.item.algorithm} size={112} />
                )}
                <span className="text-[11px] font-black text-[#2563eb]">
                  Bấm để xem mô hình 3D ↗
                </span>
              </button>
            )}
          </div>

          {/* Stats & Recorded Times for Current Case */}
          <div className="neo-card p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-black uppercase flex items-center gap-1.5 text-zinc-900">
                <History className="w-4 h-4" /> Lịch sử giờ ({activeEntry.item.label})
              </h3>
              <div className="flex items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-md border border-zinc-900 text-[10px] font-black flex items-center gap-1 ${
                    user ? 'bg-[#dcfce7] text-zinc-900' : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  {user ? (
                    <>
                      <Cloud className="w-3 h-3" /> Đã đồng bộ
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-3 h-3" /> Cục bộ
                    </>
                  )}
                </span>
                {attempts.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCaseHistory}
                    className="neo-btn bg-white text-[#ef4444] px-2 py-0.5 text-[11px] flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Xóa hết
                  </button>
                )}
              </div>
            </div>

            {/* Mini stats grid */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg border-2 border-zinc-900 bg-zinc-50 p-1.5">
                <div className="text-[10px] font-black text-zinc-500">SỐ LẦN</div>
                <div className="font-mono text-sm font-black tab-nums">{stats.total}</div>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-[#dcfce7] p-1.5">
                <div className="text-[10px] font-black text-zinc-600">BEST</div>
                <div className="font-mono text-sm font-black tab-nums">
                  {stats.bestMs !== null ? `${formatMs(stats.bestMs)}s` : '--'}
                </div>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-[#fef9c3] p-1.5">
                <div className="text-[10px] font-black text-zinc-600">MEAN</div>
                <div className="font-mono text-sm font-black tab-nums">
                  {stats.meanMs !== null ? `${formatMs(stats.meanMs)}s` : '--'}
                </div>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-[#dbeafe] p-1.5">
                <div className="text-[10px] font-black text-zinc-600">AO5</div>
                <div className="font-mono text-sm font-black tab-nums">
                  {stats.ao5 ? formatAo5Value(stats.ao5.ao5Ms, stats.ao5.isDnf) : '--'}
                </div>
              </div>
            </div>

            {/* Attempts list */}
            {attempts.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-zinc-300 py-6 text-center text-xs font-bold text-zinc-500">
                Chưa có lượt bấm giờ nào cho {activeEntry.item.label}. Hãy Setup rồi bấm Space để tập!
              </div>
            ) : (
              <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                {attempts.map((a, idx) => {
                  const eff = getEffectiveMs(a);
                  const attemptNum = attempts.length - idx;
                  const isBest = eff !== null && stats.bestMs !== null && eff === stats.bestMs;
                  return (
                    <div
                      key={a.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border-2 border-zinc-900 text-xs ${
                        isBest ? 'bg-[#dcfce7]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-zinc-500 w-6">
                          #{attemptNum}
                        </span>
                        <span className="font-mono font-black text-sm tab-nums">
                          {formatSolveDisplay(eff, a.penalty)}
                        </span>
                        {isBest && (
                          <span className="px-1.5 py-0.2 rounded bg-[#22c55e] border border-zinc-900 text-[9px] font-black">
                            PB
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdatePenalty(a.id, a.penalty === 'PLUS2' ? 'OK' : 'PLUS2')
                          }
                          className={`px-1.5 py-0.5 rounded border border-zinc-900 text-[10px] font-black cursor-pointer ${
                            a.penalty === 'PLUS2' ? 'bg-[#f97316] text-white' : 'bg-zinc-50 text-zinc-700'
                          }`}
                        >
                          +2
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdatePenalty(a.id, a.penalty === 'DNF' ? 'OK' : 'DNF')
                          }
                          className={`px-1.5 py-0.5 rounded border border-zinc-900 text-[10px] font-black cursor-pointer ${
                            a.penalty === 'DNF' ? 'bg-[#ef4444] text-white' : 'bg-zinc-50 text-zinc-700'
                          }`}
                        >
                          DNF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttempt(a.id)}
                          aria-label="Xóa lượt này"
                          className="p-1 rounded border border-zinc-900 bg-white text-zinc-500 hover:text-[#ef4444] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
