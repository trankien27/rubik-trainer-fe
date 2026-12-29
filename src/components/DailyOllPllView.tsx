import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Shuffle,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CfopCategoryKey } from '../data/cfopHandbook';
import {
  formatTimestamp,
  getCfopCaseReference,
  getYouTubeEmbedUrl,
  getYouTubeWatchUrl,
} from '../data/cfopReferences';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { formatMs } from '../lib/cubeEngine';
import {
  buildSingleCaseSetupScramble,
  generateDailyOllPll,
  getVietnamDateKey,
  loadDailyOllPllState,
  reconcileDailyOllPll,
  rerollSingleDailyCase,
  saveDailyOllPllState,
  type DailyOllPllState,
  type DailyOllPllStep,
} from '../lib/dailyOllPll';
import { ALL_OLL_CASES, ALL_PLL_CASES, OLL_BY_ID, PLL_BY_ID } from '../lib/llComboUtils';
import type { UserDto } from '../types/api';

const LEARNED_STORAGE_KEY = 'rubik_trainer_cfop_learned_v1';
const TARGET_LEARN_REPS = 5;

function loadLocalLearnedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveLocalLearnedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

interface DailyOllPllViewProps {
  user: UserDto | null;
}

const STEPS: { id: DailyOllPllStep; num: string; label: string; desc: string }[] = [
  { id: 'setup', num: '1', label: 'Setup', desc: 'Chốt cặp bài học' },
  { id: 'learn', num: '2', label: 'Học', desc: 'Xem CT & quay từng case' },
  { id: 'practice', num: '3', label: 'Luyện tập', desc: 'Ẩn CT & bấm giờ combo' },
];

export function DailyOllPllView({ user }: DailyOllPllViewProps) {
  const todayKey = getVietnamDateKey();
  const [learnedIds, setLearnedIds] = useState<Set<string>>(() => loadLocalLearnedIds());
  const [dailyState, setDailyState] = useState<DailyOllPllState>(() => {
    const stored = loadDailyOllPllState();
    const res = reconcileDailyOllPll(stored, todayKey, loadLocalLearnedIds());
    saveDailyOllPllState(res.state);
    return res.state;
  });
  const [showAlg, setShowAlg] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openVideoTarget, setOpenVideoTarget] = useState<'oll' | 'pll' | null>(null);
  const [useAltVideoChannel, setUseAltVideoChannel] = useState(false);

  // Sync learnedIds from backend when logged in
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api
      .getAlgPracticeState()
      .then((res) => {
        if (!alive) return;
        const serverSet = new Set(res.learnedCaseIds);
        setLearnedIds(serverSet);
        saveLocalLearnedIds(serverSet);
      })
      .catch(() => {
        // fallback to localStorage
      });
    return () => {
      alive = false;
    };
  }, [user]);

  // Reconcile immediately whenever learnedIds or todayKey changes
  useEffect(() => {
    setDailyState((prev) => {
      const res = reconcileDailyOllPll(prev, todayKey, learnedIds);
      if (res.changed) {
        saveDailyOllPllState(res.state);
        if (res.ollSwapped || res.pllSwapped) {
          const parts: string[] = [];
          if (res.ollSwapped) {
            const code = OLL_BY_ID[res.state.ollCaseId]?.item.code ?? '';
            parts.push(
              res.state.ollReviewMode
                ? `đã thuộc hết 57 OLL → chuyển kiểm tra OLL ${code}`
                : `đổi sang OLL ${code}`
            );
          }
          if (res.pllSwapped) {
            const code = PLL_BY_ID[res.state.pllCaseId]?.item.code ?? '';
            parts.push(
              res.state.pllReviewMode
                ? `đã thuộc hết 21 PLL → chuyển kiểm tra PLL ${code}`
                : `đổi sang PLL ${code}`
            );
          }
          setNotice(`Đã cập nhật cặp hôm nay: ${parts.join(' · ')}`);
        }
        return res.state;
      }
      return prev;
    });
  }, [learnedIds, todayKey]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const markLearned = useCallback(
    (caseId: string, category: CfopCategoryKey) => {
      setLearnedIds((prev) => {
        if (prev.has(caseId)) return prev;
        const next = new Set(prev);
        next.add(caseId);
        saveLocalLearnedIds(next);
        if (user) {
          api.setAlgLearned(caseId, { category, learned: true }).catch(() => {});
        }
        return next;
      });
    },
    [user]
  );

  const timer = useWcaTimer({
    inspectionEnabled: false,
    soundEnabled,
    disabled: dailyState.step !== 'practice',
    onFinish: (rawMs) => {
      setDailyState((prev) => {
        const next: DailyOllPllState = {
          ...prev,
          timesMs: [rawMs, ...prev.timesMs].slice(0, 30),
        };
        saveDailyOllPllState(next);
        return next;
      });
    },
  });

  const setStep = (step: DailyOllPllStep) => {
    timer.cancelAll();
    if (step === 'practice') {
      setShowAlg(false);
    }
    setDailyState((prev) => {
      if (prev.step === step) return prev;
      const next: DailyOllPllState = { ...prev, step };
      saveDailyOllPllState(next);
      return next;
    });
  };

  const handleRerollPair = () => {
    timer.cancelAll();
    const keepStep: DailyOllPllStep =
      dailyState.ollReviewMode && dailyState.pllReviewMode ? 'practice' : dailyState.step;
    const next = generateDailyOllPll(
      todayKey,
      learnedIds,
      {
        ollCaseId: dailyState.ollCaseId,
        pllCaseId: dailyState.pllCaseId,
      },
      keepStep
    );
    setDailyState(next);
    saveDailyOllPllState(next);
    setNotice(
      next.ollReviewMode && next.pllReviewMode
        ? 'Đã random cặp kiểm tra mới'
        : 'Đã đổi sang cặp OLL + PLL chưa thuộc mới'
    );
  };

  const handleRerollSingle = (target: 'oll' | 'pll') => {
    timer.cancelAll();
    const next = rerollSingleDailyCase(dailyState, target, learnedIds);
    setDailyState(next);
    saveDailyOllPllState(next);
    const code =
      target === 'oll'
        ? OLL_BY_ID[next.ollCaseId]?.item.code ?? ''
        : PLL_BY_ID[next.pllCaseId]?.item.code ?? '';
    setNotice(`Đã đổi sang ${target.toUpperCase()} ${code}`);
  };

  const bumpLearnRep = (target: 'oll' | 'pll', delta: number | 'reset') => {
    setDailyState((prev) => {
      const next: DailyOllPllState = {
        ...prev,
        ollLearnReps:
          target === 'oll'
            ? delta === 'reset'
              ? 0
              : Math.max(0, prev.ollLearnReps + delta)
            : prev.ollLearnReps,
        pllLearnReps:
          target === 'pll'
            ? delta === 'reset'
              ? 0
              : Math.max(0, prev.pllLearnReps + delta)
            : prev.pllLearnReps,
      };
      saveDailyOllPllState(next);
      return next;
    });
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const ollEntry = OLL_BY_ID[dailyState.ollCaseId];
  const pllEntry = PLL_BY_ID[dailyState.pllCaseId];
  const ollRef = useMemo(() => getCfopCaseReference(dailyState.ollCaseId), [dailyState.ollCaseId]);
  const pllRef = useMemo(() => getCfopCaseReference(dailyState.pllCaseId), [dailyState.pllCaseId]);
  const isFullReviewMode = dailyState.ollReviewMode && dailyState.pllReviewMode;

  const ollSingleSetup = useMemo(
    () => (ollEntry ? buildSingleCaseSetupScramble(ollEntry.item.algorithm) : ''),
    [ollEntry]
  );
  const pllSingleSetup = useMemo(
    () => (pllEntry ? buildSingleCaseSetupScramble(pllEntry.item.algorithm) : ''),
    [pllEntry]
  );

  const unlearnedOllCount = useMemo(
    () => ALL_OLL_CASES.filter((c) => !learnedIds.has(c.item.id)).length,
    [learnedIds]
  );
  const unlearnedPllCount = useMemo(
    () => ALL_PLL_CASES.filter((c) => !learnedIds.has(c.item.id)).length,
    [learnedIds]
  );

  const times = dailyState.timesMs;
  const bestMs = times.length > 0 ? Math.min(...times) : null;
  const meanMs =
    times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;

  const timerColor =
    timer.phase === 'HOLDING'
      ? 'text-red-500'
      : timer.phase === 'READY'
        ? 'text-emerald-500'
        : 'text-zinc-900';

  const currentStep = dailyState.step;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Header */}
      <div className="neo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black ${
                isFullReviewMode
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-orange-100 text-orange-700'
              }`}
            >
              {isFullReviewMode ? (
                <Shuffle className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isFullReviewMode ? 'CHẾ ĐỘ RANDOM KIỂM TRA' : 'OLL + PLL DAILY'}
            </span>
            <span className="text-xs font-bold text-zinc-500 font-mono">{todayKey}</span>
          </div>
          <h2 className="text-xl font-black tracking-tight mt-1.5">
            {isFullReviewMode
              ? 'Ôn tập phản xạ ngẫu nhiên OLL + PLL'
              : 'Lộ trình hôm nay: Setup → Học → Luyện tập'}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Còn chưa thuộc:{' '}
            <strong className="text-zinc-800">{unlearnedOllCount}/57 OLL</strong> ·{' '}
            <strong className="text-zinc-800">{unlearnedPllCount}/21 PLL</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="neo-btn bg-white px-3 py-2 text-xs flex items-center gap-1.5"
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleRerollPair}
            className="neo-btn bg-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isFullReviewMode ? 'Random kiểm tra mới' : 'Đổi cặp khác'}
          </button>
        </div>
      </div>

      {/* 3-Step Workflow Stepper */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {STEPS.map((s) => {
          const active = currentStep === s.id;
          const stepIndex = STEPS.findIndex((x) => x.id === s.id);
          const currentIndex = STEPS.findIndex((x) => x.id === currentStep);
          const passed = stepIndex < currentIndex;
          const Icon =
            s.id === 'setup' ? Settings2 : s.id === 'learn' ? BookOpen : Timer;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`neo-card p-3 sm:p-3.5 text-left transition-all flex items-center gap-2.5 ${
                active
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : passed
                    ? 'bg-emerald-50/70 border-emerald-300 text-zinc-900 hover:bg-emerald-50'
                    : 'bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-xs font-black ${
                  active
                    ? 'bg-orange-500 text-white'
                    : passed
                      ? 'bg-emerald-500 text-white'
                      : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                {passed ? <Check className="w-4 h-4" /> : s.num}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black truncate">
                  <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                  <span>{s.label}</span>
                </div>
                <div
                  className={`text-[10px] sm:text-[11px] truncate ${
                    active ? 'text-zinc-300' : 'text-zinc-500'
                  }`}
                >
                  {s.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {isFullReviewMode && (
        <div className="neo-card p-3.5 bg-emerald-50/80 border-emerald-300 flex items-center gap-2.5 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>
            Chúc mừng! Bạn đã thuộc 100% 57 OLL &amp; 21 PLL — Daily tự động chuyển sang chế độ random kiểm tra ngẫu nhiên.
          </span>
        </div>
      )}

      {notice && (
        <div className="neo-card p-3 bg-blue-50/90 border-blue-300 text-blue-700 text-xs font-bold text-center">
          {notice}
        </div>
      )}

      {/* ==================== STEP 1: SETUP ==================== */}
      {currentStep === 'setup' && ollEntry && pllEntry && (
        <div className="space-y-4">
          <div className="neo-card p-4 bg-amber-50/60 border-amber-200 text-xs text-amber-900 font-semibold">
            <strong>Bước 1 — Setup:</strong> Chốt cặp 1 OLL + 1 PLL hôm nay. Nếu case nào bạn chưa muốn học ngay, có thể đổi riêng từng case hoặc đổi cả cặp trước khi vào bước Học.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* OLL Setup Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800">
                  OLL {ollEntry.item.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleRerollSingle('oll')}
                  className="neo-btn bg-white px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Đổi OLL
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-2">
                  <img
                    src={ollEntry.item.image}
                    alt={`OLL ${ollEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-black text-zinc-900">OLL {ollEntry.item.code}</div>
                  <div className="text-xs font-semibold text-zinc-500">{ollEntry.groupTitle}</div>
                  <div className="text-[11px] text-zinc-500">
                    {dailyState.ollReviewMode
                      ? 'Trạng thái: Ôn phản xạ (57/57 đã thuộc)'
                      : 'Trạng thái: Chưa thuộc'}
                  </div>
                </div>
              </div>
            </div>

            {/* PLL Setup Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                  PLL {pllEntry.item.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleRerollSingle('pll')}
                  className="neo-btn bg-white px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Đổi PLL
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-2">
                  <img
                    src={pllEntry.item.image}
                    alt={`PLL ${pllEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-black text-zinc-900">PLL {pllEntry.item.code}</div>
                  <div className="text-xs font-semibold text-zinc-500">{pllEntry.groupTitle}</div>
                  <div className="text-[11px] text-zinc-500">
                    {dailyState.pllReviewMode
                      ? 'Trạng thái: Ôn phản xạ (21/21 đã thuộc)'
                      : 'Trạng thái: Chưa thuộc'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleRerollPair}
              className="neo-btn bg-white px-4 py-2.5 text-xs font-black flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Đổi cả cặp
            </button>
            <button
              type="button"
              onClick={() => setStep('learn')}
              className="neo-btn bg-orange-500 text-white px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2"
            >
              Bắt đầu học công thức
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ==================== STEP 2: LEARN ==================== */}
      {currentStep === 'learn' && ollEntry && pllEntry && (
        <div className="space-y-4">
          <div className="neo-card p-4 bg-blue-50/60 border-blue-200 text-xs text-blue-900 font-semibold">
            <strong>Bước 2 — Học:</strong> Công thức được hiển thị sẵn cùng <strong>Setup riêng từng case</strong>. Hãy quay setup từ cube đã giải rồi nhìn công thức tập chậm khoảng {TARGET_LEARN_REPS} lượt cho quen tay trước khi sang bước Luyện tập bấm giờ.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* OLL Learn Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800">
                  OLL {ollEntry.item.code}
                </span>
                {dailyState.ollLearnReps >= TARGET_LEARN_REPS ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700">
                    <Check className="w-3 h-3" /> Đã quen tay
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-zinc-500">
                    {dailyState.ollLearnReps}/{TARGET_LEARN_REPS} lượt
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-20 h-20 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-1.5">
                  <img
                    src={ollEntry.item.image}
                    alt={`OLL ${ollEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-zinc-500 mb-1">
                    {ollEntry.groupTitle}
                  </div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 mb-0.5">
                    Công thức giải
                  </div>
                  <div className="font-mono text-sm font-black text-zinc-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 break-words">
                    {ollEntry.item.algorithm}
                  </div>
                </div>
              </div>

              {/* Single-case Setup */}
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    Setup riêng OLL {ollEntry.item.code} (từ cube đã giải)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('oll-setup', ollSingleSetup)}
                    className="text-[11px] font-bold text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'oll-setup' ? 'Đã chép' : 'Chép'}
                  </button>
                </div>
                <div className="font-mono text-xs font-bold text-zinc-800 break-words">
                  {ollSingleSetup}
                </div>
              </div>

              {/* Alt Fingertrick Algorithms (OLL) */}
              {ollRef && ollRef.altAlgorithms.length > 0 && (
                <div className="rounded-xl bg-amber-50/50 border border-amber-200 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    Công thức mở rộng (Fingertrick)
                  </div>
                  {ollRef.altAlgorithms.map((alt, i) => (
                    <div key={`oll-alt-${i}`} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold text-amber-700 mr-1.5">
                          [{alt.label}]
                        </span>
                        <span className="font-mono text-xs font-black text-zinc-900 break-words">
                          {alt.algorithm}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(`oll-alt-${i}`, alt.algorithm)}
                        className="shrink-0 text-zinc-500 hover:text-zinc-900"
                        title="Chép công thức"
                      >
                        {copiedKey === `oll-alt-${i}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Embedded YouTube Fingertrick (OLL) */}
              {ollRef?.video && (() => {
                const activeVid =
                  openVideoTarget === 'oll' && useAltVideoChannel && ollRef.secondaryVideo
                    ? ollRef.secondaryVideo
                    : ollRef.video;
                return (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUseAltVideoChannel(false);
                        setOpenVideoTarget((prev) => (prev === 'oll' ? null : 'oll'));
                      }}
                      className="w-full py-1.5 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      {openVideoTarget === 'oll'
                        ? 'Ẩn video Fingertrick'
                        : `Xem Video Fingertrick (${ollRef.video.channel}${ollRef.video.startSec > 0 ? ` · ${formatTimestamp(ollRef.video.startSec)}` : ' · Clip riêng'})`}
                    </button>
                    {openVideoTarget === 'oll' && (
                      <div className="space-y-1.5">
                        <div className="w-full aspect-video rounded-xl overflow-hidden border border-zinc-300 bg-black">
                          <iframe
                            key={`${activeVid.videoId}-${activeVid.startSec}`}
                            src={getYouTubeEmbedUrl(activeVid)}
                            title={activeVid.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-zinc-600">
                            {activeVid.channel} · {formatTimestamp(activeVid.startSec)}
                          </span>
                          <div className="flex items-center gap-2">
                            {ollRef.secondaryVideo && (
                              <button
                                type="button"
                                onClick={() => setUseAltVideoChannel((v) => !v)}
                                className="font-bold text-zinc-700 underline"
                              >
                                Đổi sang {useAltVideoChannel ? ollRef.video.channel : ollRef.secondaryVideo.channel}
                              </button>
                            )}
                            <a
                              href={getYouTubeWatchUrl(activeVid)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-red-600 hover:underline"
                            >
                              YouTube <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Study Rep Counter */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => bumpLearnRep('oll', 1)}
                  className="neo-btn flex-1 py-2 text-xs font-black bg-zinc-900 text-white flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  +1 lượt quay ({dailyState.ollLearnReps}/{TARGET_LEARN_REPS})
                </button>
                {dailyState.ollLearnReps > 0 && (
                  <button
                    type="button"
                    onClick={() => bumpLearnRep('oll', 'reset')}
                    className="neo-btn bg-white px-2.5 py-2 text-xs text-zinc-600"
                    title="Đặt lại lượt"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* PLL Learn Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                  PLL {pllEntry.item.code}
                </span>
                {dailyState.pllLearnReps >= TARGET_LEARN_REPS ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700">
                    <Check className="w-3 h-3" /> Đã quen tay
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-zinc-500">
                    {dailyState.pllLearnReps}/{TARGET_LEARN_REPS} lượt
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-20 h-20 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-1.5">
                  <img
                    src={pllEntry.item.image}
                    alt={`PLL ${pllEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-zinc-500 mb-1">
                    {pllEntry.groupTitle}
                  </div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 mb-0.5">
                    Công thức giải
                  </div>
                  <div className="font-mono text-sm font-black text-zinc-900 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 break-words">
                    {pllEntry.item.algorithm}
                  </div>
                </div>
              </div>

              {/* Single-case Setup */}
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    Setup riêng PLL {pllEntry.item.code} (từ cube đã giải)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('pll-setup', pllSingleSetup)}
                    className="text-[11px] font-bold text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'pll-setup' ? 'Đã chép' : 'Chép'}
                  </button>
                </div>
                <div className="font-mono text-xs font-bold text-zinc-800 break-words">
                  {pllSingleSetup}
                </div>
              </div>

              {/* Alt Fingertrick Algorithms (PLL) */}
              {pllRef && pllRef.altAlgorithms.length > 0 && (
                <div className="rounded-xl bg-blue-50/50 border border-blue-200 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                    Công thức mở rộng (Fingertrick)
                  </div>
                  {pllRef.altAlgorithms.map((alt, i) => (
                    <div key={`pll-alt-${i}`} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold text-blue-700 mr-1.5">
                          [{alt.label}]
                        </span>
                        <span className="font-mono text-xs font-black text-zinc-900 break-words">
                          {alt.algorithm}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(`pll-alt-${i}`, alt.algorithm)}
                        className="shrink-0 text-zinc-500 hover:text-zinc-900"
                        title="Chép công thức"
                      >
                        {copiedKey === `pll-alt-${i}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Embedded YouTube Fingertrick (PLL) */}
              {pllRef?.video && (() => {
                const activeVid =
                  openVideoTarget === 'pll' && useAltVideoChannel && pllRef.secondaryVideo
                    ? pllRef.secondaryVideo
                    : pllRef.video;
                return (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUseAltVideoChannel(false);
                        setOpenVideoTarget((prev) => (prev === 'pll' ? null : 'pll'));
                      }}
                      className="w-full py-1.5 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      {openVideoTarget === 'pll'
                        ? 'Ẩn video Fingertrick'
                        : `Xem Video Fingertrick (${pllRef.video.channel}${pllRef.video.startSec > 0 ? ` · ${formatTimestamp(pllRef.video.startSec)}` : ' · Clip riêng'})`}
                    </button>
                    {openVideoTarget === 'pll' && (
                      <div className="space-y-1.5">
                        <div className="w-full aspect-video rounded-xl overflow-hidden border border-zinc-300 bg-black">
                          <iframe
                            key={`${activeVid.videoId}-${activeVid.startSec}`}
                            src={getYouTubeEmbedUrl(activeVid)}
                            title={activeVid.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-zinc-600">
                            {activeVid.channel} · {formatTimestamp(activeVid.startSec)}
                          </span>
                          <div className="flex items-center gap-2">
                            {pllRef.secondaryVideo && (
                              <button
                                type="button"
                                onClick={() => setUseAltVideoChannel((v) => !v)}
                                className="font-bold text-zinc-700 underline"
                              >
                                Đổi sang {useAltVideoChannel ? pllRef.video.channel : pllRef.secondaryVideo.channel}
                              </button>
                            )}
                            <a
                              href={getYouTubeWatchUrl(activeVid)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-red-600 hover:underline"
                            >
                              YouTube <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Study Rep Counter */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => bumpLearnRep('pll', 1)}
                  className="neo-btn flex-1 py-2 text-xs font-black bg-zinc-900 text-white flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  +1 lượt quay ({dailyState.pllLearnReps}/{TARGET_LEARN_REPS})
                </button>
                {dailyState.pllLearnReps > 0 && (
                  <button
                    type="button"
                    onClick={() => bumpLearnRep('pll', 'reset')}
                    className="neo-btn bg-white px-2.5 py-2 text-xs text-zinc-600"
                    title="Đặt lại lượt"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep('setup')}
              className="neo-btn bg-white px-4 py-2.5 text-xs font-black flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại Setup
            </button>
            <button
              type="button"
              onClick={() => setStep('practice')}
              className="neo-btn bg-emerald-500 text-white px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2"
            >
              Đã nắm công thức → Vào luyện tập
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ==================== STEP 3: PRACTICE ==================== */}
      {currentStep === 'practice' && ollEntry && pllEntry && (
        <div className="space-y-4">
          {/* OLL + PLL Side-by-Side Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* OLL Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800">
                  OLL {ollEntry.item.code}
                </span>
                {dailyState.ollReviewMode && (
                  <span className="text-[11px] font-extrabold text-emerald-600">
                    Random kiểm tra (57/57)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-2">
                  <img
                    src={ollEntry.item.image}
                    alt={`OLL ${ollEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-bold text-zinc-500">{ollEntry.groupTitle}</div>
                  {showAlg ? (
                    <div className="font-mono text-sm font-black text-zinc-900 bg-zinc-100 rounded-xl px-3 py-2 break-words">
                      {ollEntry.item.algorithm}
                    </div>
                  ) : (
                    <div className="text-xs italic text-zinc-400">
                      Công thức đang ẩn để bạn tự nhớ lại
                    </div>
                  )}
                </div>
              </div>

              {!dailyState.ollReviewMode ? (
                <button
                  type="button"
                  onClick={() => {
                    timer.cancelAll();
                    markLearned(ollEntry.item.id, 'oll');
                  }}
                  className="neo-btn w-full py-2.5 text-xs font-black bg-emerald-500 text-white flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Đã thuộc OLL {ollEntry.item.code} (đổi OLL khác)
                </button>
              ) : (
                <div className="w-full py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5" /> Đã thuộc toàn bộ 57 OLL
                </div>
              )}
            </div>

            {/* PLL Card */}
            <div className="neo-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                  PLL {pllEntry.item.code}
                </span>
                {dailyState.pllReviewMode && (
                  <span className="text-[11px] font-extrabold text-emerald-600">
                    Random kiểm tra (21/21)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-2xl bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 p-2">
                  <img
                    src={pllEntry.item.image}
                    alt={`PLL ${pllEntry.item.code}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-bold text-zinc-500">{pllEntry.groupTitle}</div>
                  {showAlg ? (
                    <div className="font-mono text-sm font-black text-zinc-900 bg-zinc-100 rounded-xl px-3 py-2 break-words">
                      {pllEntry.item.algorithm}
                    </div>
                  ) : (
                    <div className="text-xs italic text-zinc-400">
                      Công thức đang ẩn để bạn tự nhớ lại
                    </div>
                  )}
                </div>
              </div>

              {!dailyState.pllReviewMode ? (
                <button
                  type="button"
                  onClick={() => {
                    timer.cancelAll();
                    markLearned(pllEntry.item.id, 'pll');
                  }}
                  className="neo-btn w-full py-2.5 text-xs font-black bg-emerald-500 text-white flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Đã thuộc PLL {pllEntry.item.code} (đổi PLL khác)
                </button>
              ) : (
                <div className="w-full py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5" /> Đã thuộc toàn bộ 21 PLL
                </div>
              )}
            </div>
          </div>

          {/* Setup Scramble Bar */}
          <div className="neo-card p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                Setup Scramble Combo OLL + PLL (quay từ cube đã giải)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('learn')}
                  className="neo-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Ôn lại bước Học
                </button>
                <button
                  type="button"
                  onClick={() => setShowAlg((v) => !v)}
                  className="neo-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                >
                  {showAlg ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showAlg ? 'Ẩn công thức' : 'Xem công thức'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText('combo-setup', dailyState.setupScramble)}
                  className="neo-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedKey === 'combo-setup' ? 'Đã chép' : 'Chép'}
                </button>
              </div>
            </div>
            <div className="font-mono text-base sm:text-lg font-black text-center bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 tracking-wide">
              {dailyState.setupScramble}
            </div>
          </div>

          {/* Practice Timer */}
          <div
            className="neo-card p-6 sm:p-8 flex flex-col items-center justify-center select-none cursor-pointer"
            onMouseDown={timer.handlePressDown}
            onMouseUp={timer.handlePressUp}
            onTouchStart={(e) => {
              e.preventDefault();
              timer.handlePressDown();
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              timer.handlePressUp();
            }}
          >
            <div className={`font-mono text-5xl sm:text-6xl font-black tracking-tight ${timerColor}`}>
              {timer.phase === 'RUNNING'
                ? formatMs(timer.elapsedMs)
                : timer.phase === 'READY' || timer.phase === 'HOLDING'
                  ? '0.00'
                  : times[0]
                    ? formatMs(times[0])
                    : '0.00'}
            </div>
            <p className="text-xs font-semibold text-zinc-500 mt-2 text-center">
              Giữ <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-300 font-mono text-[11px]">Space</kbd> hoặc chạm giữ 0.3s → thả để bấm giờ cặp OLL + PLL hôm nay
            </p>

            <div className="grid grid-cols-3 gap-3 w-full max-w-md mt-5">
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 py-2.5 text-center">
                <div className="text-[10px] font-black text-zinc-500 uppercase">Best</div>
                <div className="font-mono text-sm font-black text-emerald-600 mt-0.5">
                  {formatMs(bestMs)}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 py-2.5 text-center">
                <div className="text-[10px] font-black text-zinc-500 uppercase">Trung bình</div>
                <div className="font-mono text-sm font-black text-zinc-900 mt-0.5">
                  {formatMs(meanMs)}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 py-2.5 text-center">
                <div className="text-[10px] font-black text-zinc-500 uppercase">Lượt hôm nay</div>
                <div className="font-mono text-sm font-black text-zinc-900 mt-0.5">
                  {times.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
