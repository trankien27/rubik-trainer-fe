import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Medal,
  RotateCcw,
  Share2,
  Send,
  Timer as TimerIcon,
  Trophy,
} from 'lucide-react';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { evaluateWcaAo5, formatAo5Value } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import { copyShareCardToClipboard, downloadShareCard } from '../lib/shareCard';
import { CubeNet2D } from './CubeNet2D';
import type {
  DailyChallengeStateDto,
  DailySolveItemDto,
  SolvePenalty,
  UserDto,
} from '../types/api';

interface DailyChallengeViewProps {
  user: UserDto | null;
  onRequireLogin: () => void;
}

const DAILY_PROGRESS_STORAGE_KEY = 'rubik_trainer_daily_progress_v1';

function readStoredDailyProgress(dateKey: string): DailySolveItemDto[] | null {
  try {
    const raw = localStorage.getItem(DAILY_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { dateKey?: string; solves?: DailySolveItemDto[] };
    if (parsed.dateKey === dateKey && Array.isArray(parsed.solves)) {
      return parsed.solves.slice(0, 5);
    }
    // Stale progress from a previous day -> clear it
    if (parsed.dateKey && parsed.dateKey !== dateKey) {
      localStorage.removeItem(DAILY_PROGRESS_STORAGE_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredDailyProgress(dateKey: string | undefined, solves: DailySolveItemDto[]) {
  if (!dateKey) return;
  try {
    if (solves.length === 0) {
      localStorage.removeItem(DAILY_PROGRESS_STORAGE_KEY);
    } else {
      localStorage.setItem(
        DAILY_PROGRESS_STORAGE_KEY,
        JSON.stringify({ dateKey, solves: solves.slice(0, 5) })
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function DailyChallengeView({ user, onRequireLogin }: DailyChallengeViewProps) {
  const [state, setState] = useState<DailyChallengeStateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [solves, setSolves] = useState<DailySolveItemDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [inspectionEnabled, setInspectionEnabled] = useState(true);
  const [shareDone, setShareDone] = useState(false);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDailyChallenge();
      setState(res);
      if (res.mySolves && res.mySolves.length === 5) {
        setSolves(res.mySolves);
        writeStoredDailyProgress(res.dateKey, res.mySolves);
      } else {
        const saved = readStoredDailyProgress(res.dateKey);
        if (saved && saved.length > 0) {
          setSolves(saved);
        }
      }
    } catch {
      setError('Không thể kết nối đến máy chủ để tải thử thách Daily Ao5. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDaily();
  }, [loadDaily]);

  const currentIdx = solves.length;
  const isCompletedLocal = currentIdx >= 5;
  const activeScramble = state?.scrambles[Math.min(currentIdx, 4)] ?? '';

  const { phase, elapsedMs, inspectionLeft, inspectionPenalty, handlePressDown, handlePressUp } =
    useWcaTimer({
      inspectionEnabled,
      soundEnabled: true,
      disabled: isCompletedLocal || !state,
      onFinish: (rawMs, penalty) => {
        const eff = penalty === 'DNF' ? null : penalty === 'PLUS2' ? rawMs + 2000 : rawMs;
        setSolves((prev) => {
          if (prev.length >= 5) return prev;
          const next = [...prev, { rawMs, penalty, effectiveMs: eff }];
          writeStoredDailyProgress(state?.dateKey, next);
          return next;
        });
      },
    });

  const computedAo5 = useMemo(() => {
    if (solves.length !== 5) return null;
    return evaluateWcaAo5(solves.map((s) => s.effectiveMs));
  }, [solves]);

  function updateSolvePenalty(idx: number, penalty: SolvePenalty) {
    setSolves((prev) => {
      const next = prev.map((s, i) => {
        if (i !== idx) return s;
        const eff = penalty === 'DNF' ? null : penalty === 'PLUS2' ? s.rawMs + 2000 : s.rawMs;
        return { ...s, penalty, effectiveMs: eff };
      });
      writeStoredDailyProgress(state?.dateKey, next);
      return next;
    });
  }

  async function handleSubmit() {
    if (!user) {
      onRequireLogin();
      return;
    }
    if (solves.length !== 5) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.submitDailyChallenge(solves);
      setState(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi kết quả Daily Ao5.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleShareDaily() {
    if (!state || !computedAo5) return;
    const valid = solves.map((s) => s.effectiveMs).filter((x): x is number => x !== null);
    const best = valid.length ? Math.min(...valid) : null;
    const payload = {
      title: `Daily Ao5 Challenge • ${state.dateKey}`,
      badge: state.myEntry?.rank ? `TOP #${state.myEntry.rank} HÔM NAY` : 'DAILY Ao5',
      headline: formatAo5Value(computedAo5.ao5Ms, computedAo5.isDnf),
      subtitle: best ? `Best Single: ${formatMs(best)}` : undefined,
      playerName: user?.displayName ?? 'Cuber',
      stats: solves.map((s, idx) => ({
        label: `Lượt #${idx + 1}`,
        value: formatSolveDisplay(s.effectiveMs, s.penalty),
      })),
      trendMs: valid,
    };
    const copied = await copyShareCardToClipboard(payload);
    if (!copied) {
      await downloadShareCard(payload, `daily-ao5-${state.dateKey}.png`);
    }
    setShareDone(true);
    window.setTimeout(() => setShareDone(false), 2000);
  }

  const timerColor =
    phase === 'HOLDING'
      ? 'text-[#ef4444]'
      : phase === 'READY'
        ? 'text-[#16a34a]'
        : phase === 'INSPECTING'
          ? 'text-[#f97316]'
          : 'text-zinc-900';

  if (loading && !state) {
    return (
      <div className="neo-card p-8 text-center text-xs font-bold text-zinc-500">
        Đang tải 5 scramble chung của ngày hôm nay...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!state && error && (
        <div className="neo-card p-6 sm:p-8 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-red-100 text-red-600 mx-auto">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-black text-zinc-900">Thử thách Daily Ao5 tạm gián đoạn</h2>
            <p className="text-xs font-semibold text-zinc-500 max-w-md mx-auto">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadDaily()}
            className="neo-btn bg-zinc-900 text-white px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Thử lại
          </button>
        </div>
      )}

      {state && error && (
        <div className="neo-card p-3 bg-[#fee2e2] text-xs font-bold text-[#991b1b] flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDaily()}
            className="neo-btn bg-white text-zinc-900 px-3 py-1 text-[11px] shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {state && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Daily 5-Solve Runner (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            <div className="neo-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span className="text-sm font-black">Daily Ao5 — {state.dateKey}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setInspectionEnabled((v) => !v)}
                    className={`neo-btn px-2.5 py-1 text-[11px] flex items-center gap-1 ${
                      inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-600'
                    }`}
                  >
                    <TimerIcon className="w-3 h-3" /> 15s: {inspectionEnabled ? 'BẬT' : 'TẮT'}
                  </button>
                  {solves.length > 0 && !state.myEntry && (
                    <button
                      onClick={() => setSolves([])}
                      className="neo-btn bg-white px-2.5 py-1 text-[11px] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Làm lại
                    </button>
                  )}
                </div>
              </div>

              {/* 5 Round Progress Pills */}
              <div className="grid grid-cols-5 gap-1.5">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const s = solves[idx];
                  const active = idx === currentIdx;
                  return (
                    <div
                      key={idx}
                      className={`neo-card-sm p-2 text-center ${
                        active ? 'ring-2 ring-indigo-500' : ''
                      }`}
                    >
                      <div className="text-[10px] font-bold text-zinc-500">Lượt {idx + 1}</div>
                      <div className="font-mono text-xs font-black tab-nums mt-0.5">
                        {s ? formatSolveDisplay(s.effectiveMs, s.penalty) : active ? 'Đang chờ' : '—'}
                      </div>
                      {s && !state.myEntry && (
                        <div className="flex justify-center gap-1 mt-1">
                          {(['OK', 'PLUS2', 'DNF'] as SolvePenalty[]).map((p) => (
                            <button
                              key={p}
                              onClick={() => updateSolvePenalty(idx, p)}
                              className={`text-[9px] font-black px-1 rounded cursor-pointer ${
                                s.penalty === p ? 'bg-indigo-600 text-white' : 'bg-zinc-200/80 text-zinc-600'
                              }`}
                            >
                              {p === 'PLUS2' ? '+2' : p}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!isCompletedLocal ? (
                <>
                  <div className="p-3 rounded-xl bg-white/70 border border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-center sm:text-left">
                      <div className="text-[10px] font-black uppercase text-indigo-600">
                        Scramble #{currentIdx + 1} / 5 (Chung toàn server)
                      </div>
                      <div className="font-mono text-sm font-extrabold mt-0.5 select-all">
                        {activeScramble}
                      </div>
                    </div>
                    <CubeNet2D scramble={activeScramble} stickerSize={10} />
                  </div>

                  <div
                    onPointerDown={handlePressDown}
                    onPointerUp={handlePressUp}
                    className="neo-card-sm p-6 text-center select-none touch-none cursor-pointer"
                  >
                    <div className={`app-timer-glow text-6xl md:text-7xl font-mono font-black tab-nums ${timerColor}`}>
                      {phase === 'INSPECTING'
                        ? inspectionPenalty === 'PLUS2'
                          ? '+2'
                          : Math.max(0, inspectionLeft)
                        : formatMs(phase === 'HOLDING' || phase === 'READY' ? 0 : elapsedMs)}
                    </div>
                    <p className="text-xs font-bold text-zinc-500 mt-2">
                      Giữ Space hoặc chạm vào khung này để giải lượt {currentIdx + 1}/5
                    </p>
                  </div>
                </>
              ) : (
                <div className="neo-card-yellow p-5 text-center space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-700">
                    Hoàn thành 5/5 lượt Daily Ao5!
                  </div>
                  <div className="text-5xl font-mono font-black tab-nums">
                    {computedAo5 ? formatAo5Value(computedAo5.ao5Ms, computedAo5.isDnf) : '—'}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      onClick={() => void handleSubmit()}
                      disabled={submitting}
                      className="neo-btn px-4 py-2 text-xs flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submitting
                        ? 'Đang gửi...'
                        : state.myEntry
                          ? 'Cập nhật BXH hôm nay'
                          : user
                            ? 'Gửi lên BXH hôm nay'
                            : 'Đăng nhập để lên BXH'}
                    </button>
                    <button
                      onClick={() => void handleShareDaily()}
                      className="neo-btn bg-white px-4 py-2 text-xs flex items-center gap-1.5"
                    >
                      {shareDone ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> Đã copy/tải ảnh!
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5 text-indigo-600" /> Share Card Daily
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Today's Leaderboard (5 cols) */}
          <div className="lg:col-span-5 neo-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-black">BXH Daily ({state.dateKey})</h3>
              </div>
              <span className="text-[11px] font-bold text-zinc-500">
                {state.leaderboard.length} cubers
              </span>
            </div>

            {state.leaderboard.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-zinc-500">
                Chưa có ai hoàn thành Daily Ao5 hôm nay. Hãy là người đầu tiên!
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
                {state.leaderboard.map((row) => {
                  const isMe = user && row.userId === user.id;
                  return (
                    <div
                      key={row.userId}
                      className={`neo-card-sm px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                        isMe ? 'ring-2 ring-indigo-500' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 font-mono font-black text-center">
                          {row.rank <= 3 ? (
                            <Medal
                              className={`w-4 h-4 inline ${
                                row.rank === 1
                                  ? 'text-amber-500'
                                  : row.rank === 2
                                    ? 'text-zinc-400'
                                    : 'text-orange-600'
                              }`}
                            />
                          ) : (
                            `#${row.rank}`
                          )}
                        </span>
                        <div className="truncate">
                          <div className="font-black truncate">{row.displayName}</div>
                          <div className="text-[10px] text-zinc-500">
                            Best: {formatMs(row.bestSingleMs)}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono font-black text-sm tab-nums">
                        {row.ao5Dnf ? 'DNF' : formatMs(row.ao5Ms)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
