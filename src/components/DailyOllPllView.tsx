import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CfopCategoryKey } from '../data/cfopHandbook';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { formatMs } from '../lib/cubeEngine';
import {
  generateDailyOllPll,
  getVietnamDateKey,
  loadDailyOllPllState,
  reconcileDailyOllPll,
  saveDailyOllPllState,
  type DailyOllPllState,
} from '../lib/dailyOllPll';
import { ALL_OLL_CASES, ALL_PLL_CASES, OLL_BY_ID, PLL_BY_ID } from '../lib/llComboUtils';
import type { UserDto } from '../types/api';

const LEARNED_STORAGE_KEY = 'rubik_trainer_cfop_learned_v1';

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
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleReroll = () => {
    timer.cancelAll();
    const next = generateDailyOllPll(todayKey, learnedIds, {
      ollCaseId: dailyState.ollCaseId,
      pllCaseId: dailyState.pllCaseId,
    });
    setDailyState(next);
    saveDailyOllPllState(next);
    setNotice(
      next.ollReviewMode && next.pllReviewMode
        ? 'Đã random cặp kiểm tra mới'
        : 'Đã đổi sang cặp OLL + PLL chưa thuộc mới'
    );
  };

  const handleCopySetup = async () => {
    try {
      await navigator.clipboard.writeText(dailyState.setupScramble);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const ollEntry = OLL_BY_ID[dailyState.ollCaseId];
  const pllEntry = PLL_BY_ID[dailyState.pllCaseId];
  const isFullReviewMode = dailyState.ollReviewMode && dailyState.pllReviewMode;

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
              : 'Cặp OLL + PLL chưa thuộc hôm nay'}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Còn chưa thuộc:{' '}
            <strong className="text-zinc-800">{unlearnedOllCount}/57 OLL</strong> ·{' '}
            <strong className="text-zinc-800">{unlearnedPllCount}/21 PLL</strong>. Đánh dấu đã
            thuộc sẽ loại vĩnh viễn khỏi random và tự đổi sang case khác.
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
            onClick={handleReroll}
            className="neo-btn bg-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isFullReviewMode ? 'Random kiểm tra mới' : 'Đổi cặp khác'}
          </button>
        </div>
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

      {/* OLL + PLL Side-by-Side Cards */}
      {ollEntry && pllEntry && (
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
      )}

      {/* Setup Scramble Bar */}
      <div className="neo-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
            Setup Scramble (quay từ cube đã giải)
          </span>
          <div className="flex items-center gap-2">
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
              onClick={handleCopySetup}
              className="neo-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Đã chép' : 'Chép'}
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
  );
}
