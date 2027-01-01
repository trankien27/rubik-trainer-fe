import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  EyeOff,
  RotateCw,
  Search,
  Sparkles,
  Tag,
  Timer as TimerIcon,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CFOP_HANDBOOK, type CfopCase } from '../data/cfopHandbook';
import { useWcaTimer } from '../hooks/useWcaTimer';
import {
  analyzeCfopSplits,
  CFOP_PHASES,
  type CfopSplitSolve,
} from '../lib/cfopSplitUtils';
import { formatMs, generateScramble3x3 } from '../lib/cubeEngine';
import { CubeNet2D } from './CubeNet2D';

const STORAGE_KEY = 'rubik_trainer_cfop_splits_v1';

function flattenCases(cat: 'oll' | 'pll'): CfopCase[] {
  const out: CfopCase[] = [];
  for (const g of CFOP_HANDBOOK[cat] || []) {
    for (const c of g.cases) out.push(c);
  }
  return out;
}

const ALL_OLL_CASES = flattenCases('oll');
const ALL_PLL_CASES = flattenCases('pll');
const CASE_IMG_BY_CODE: Record<string, string> = {};
for (const c of [...ALL_OLL_CASES, ...ALL_PLL_CASES]) {
  CASE_IMG_BY_CODE[c.code] = c.image;
}

function readBoolSetting(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export function CfopSplitTimerView() {
  const [scramble, setScramble] = useState(() => generateScramble3x3());
  const [solves, setSolves] = useState<CfopSplitSolve[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CfopSplitSolve[]) : [];
    } catch {
      return [];
    }
  });

  // Inherit & sync settings with main WCA Timer screen
  const [inspectionEnabled, setInspectionEnabled] = useState(() =>
    readBoolSetting('rubik_trainer_inspection', true)
  );
  const [soundEnabled, setSoundEnabled] = useState(() =>
    readBoolSetting('rubik_trainer_sound', true)
  );
  const [hideTimeWhileSolving, setHideTimeWhileSolving] = useState(() =>
    readBoolSetting('rubik_trainer_hide_time', false)
  );

  const [pickerTarget, setPickerTarget] = useState<{
    solveId: string;
    kind: 'oll' | 'pll';
  } | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  const scrambleRef = useRef(scramble);
  scrambleRef.current = scramble;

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

  useEffect(() => {
    try {
      localStorage.setItem('rubik_trainer_hide_time', hideTimeWhileSolving ? '1' : '0');
    } catch {}
  }, [hideTimeWhileSolving]);

  const persist = useCallback((next: CfopSplitSolve[]) => {
    setSolves(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const tagSolveCase = useCallback(
    (solveId: string, kind: 'oll' | 'pll', code: string | null) => {
      const next = solves.map((s) => {
        if (s.id !== solveId) return s;
        return kind === 'oll' ? { ...s, ollCaseCode: code } : { ...s, pllCaseCode: code };
      });
      persist(next);
      setPickerTarget(null);
      setPickerQuery('');
    },
    [persist, solves]
  );

  // Use the exact same WCA Timer hook (15s inspection, 8s/12s beeps, Spacebar non-scroll, Esc cancel, 4-phase splits)
  const {
    phase,
    elapsedMs,
    inspectionLeft,
    inspectionPenalty,
    splitMarksMs,
    handlePressDown,
    handlePressUp,
    cancelAll,
  } = useWcaTimer({
    inspectionEnabled,
    soundEnabled,
    disabled: Boolean(pickerTarget),
    phaseCount: 4,
    onFinish: (rawMs, _penalty, marks) => {
      let crossMs = rawMs;
      let f2lMs = 0;
      let ollMs = 0;
      let pllMs = 0;
      if (marks && marks.length === 4) {
        crossMs = Math.max(10, marks[0]);
        f2lMs = Math.max(10, marks[1] - marks[0]);
        ollMs = Math.max(10, marks[2] - marks[1]);
        pllMs = Math.max(10, marks[3] - marks[2]);
      }
      const totalMs = crossMs + f2lMs + ollMs + pllMs;
      const entry: CfopSplitSolve = {
        id: `split-${Date.now()}`,
        scramble: scrambleRef.current,
        crossMs,
        f2lMs,
        ollMs,
        pllMs,
        totalMs,
        ollCaseCode: null,
        pllCaseCode: null,
        createdAt: new Date().toISOString(),
      };
      setSolves((prev) => {
        const next = [entry, ...prev].slice(0, 100);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      setScramble(generateScramble3x3());
    },
  });

  // Extra safeguard: always block Spacebar page scroll & button re-click on this view
  useEffect(() => {
    const preventSpaceScroll = (e: KeyboardEvent) => {
      if (pickerTarget) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (tag === 'BUTTON') {
          (e.target as HTMLElement).blur();
        }
      }
    };
    window.addEventListener('keydown', preventSpaceScroll, { capture: true });
    return () => window.removeEventListener('keydown', preventSpaceScroll, { capture: true });
  }, [pickerTarget]);

  const summary = useMemo(() => analyzeCfopSplits(solves), [solves]);
  const latest = solves[0] ?? null;
  const isRunning = phase === 'RUNNING';
  const phaseIdx = Math.min(splitMarksMs.length, 3);
  const activePhase = CFOP_PHASES[phaseIdx] ?? CFOP_PHASES[0];

  // Convert cumulative splitMarksMs into individual phase durations during running
  const runningPhaseDurations = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < splitMarksMs.length; i++) {
      const prev = i === 0 ? 0 : splitMarksMs[i - 1];
      out.push(Math.max(10, splitMarksMs[i] - prev));
    }
    return out;
  }, [splitMarksMs]);

  const currentPhaseLiveMs = useMemo(() => {
    if (!isRunning) return 0;
    const prevMark = splitMarksMs.length > 0 ? splitMarksMs[splitMarksMs.length - 1] : 0;
    return Math.max(0, elapsedMs - prevMark);
  }, [elapsedMs, isRunning, splitMarksMs]);

  const displayedSplits = isRunning
    ? runningPhaseDurations
    : latest
      ? [latest.crossMs, latest.f2lMs, latest.ollMs, latest.pllMs]
      : [];

  const pickerCases = useMemo(() => {
    if (!pickerTarget) return [];
    const base = pickerTarget.kind === 'oll' ? ALL_OLL_CASES : ALL_PLL_CASES;
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) => c.code.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
    );
  }, [pickerQuery, pickerTarget]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Header + Synced WCA Settings */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-black tracking-tight">Đo &amp; Phân tích 4 pha CFOP</h2>
          <p className="text-xs text-zinc-500 font-semibold">
            Chế độ luyện tập riêng (Cross → F2L → OLL → PLL) · Dùng chung cài đặt WCA Timer · Không tính BXH.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInspectionEnabled((v) => !v)}
            className={`neo-btn px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              inspectionEnabled ? 'bg-amber-50 border-amber-400 text-amber-900' : 'bg-white text-zinc-500'
            }`}
            title="Bật/tắt 15s xem đề chuẩn WCA"
          >
            <TimerIcon className="w-3.5 h-3.5" /> 15s: {inspectionEnabled ? 'Bật' : 'Tắt'}
          </button>
          <button
            type="button"
            onClick={() => setHideTimeWhileSolving((v) => !v)}
            className={`neo-btn px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              hideTimeWhileSolving ? 'bg-indigo-50 border-indigo-400 text-indigo-900' : 'bg-white text-zinc-500'
            }`}
            title="Ẩn số thời gian khi đang giải"
          >
            <EyeOff className="w-3.5 h-3.5" /> Ẩn giờ: {hideTimeWhileSolving ? 'Bật' : 'Tắt'}
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1"
            title="Bật/tắt âm thanh mốc 8s/12s"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5 text-zinc-400" />}
          </button>
          <button
            type="button"
            onClick={() => setScramble(generateScramble3x3())}
            disabled={isRunning}
            className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" /> Tráo mới
          </button>
        </div>
      </div>

      {/* Scramble + 2D Net */}
      <div className="neo-card p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-center sm:text-left">
          <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
            Scramble 3×3 (Luyện tập Split)
          </div>
          <div className="font-mono text-base sm:text-lg font-extrabold mt-1 select-all">
            {scramble}
          </div>
        </div>
        <CubeNet2D scramble={scramble} stickerSize={9} />
      </div>

      {/* 4 Phase Live Indicators */}
      <div className="grid grid-cols-4 gap-2.5">
        {CFOP_PHASES.map((p, idx) => {
          const isCur = isRunning && phaseIdx === idx;
          const val = displayedSplits[idx];
          return (
            <div
              key={p.key}
              className="neo-card-sm p-3 text-center transition-all"
              style={{
                borderColor: isCur ? p.color : undefined,
                borderWidth: isCur ? 2 : undefined,
              }}
            >
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                <span>{p.label}</span>
              </div>
              <div className="font-mono text-lg sm:text-xl font-black mt-1 tab-nums">
                {isCur
                  ? hideTimeWhileSolving
                    ? '•••'
                    : formatMs(currentPhaseLiveMs)
                  : val != null
                    ? formatMs(val)
                    : '—'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick OLL / PLL Case Tag Bar for Latest Solve */}
      {latest && !isRunning && phase !== 'INSPECTING' && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setPickerQuery('');
              setPickerTarget({ solveId: latest.id, kind: 'oll' });
            }}
            className={`neo-card-sm px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer transition-colors ${
              latest.ollCaseCode ? 'bg-amber-50 border-amber-400 text-amber-900' : 'bg-white'
            }`}
          >
            <Tag className="w-3.5 h-3.5 text-amber-600" />
            <span>
              Gắn OLL lượt vừa xong:{' '}
              <strong className="font-mono">{latest.ollCaseCode || 'Chọn case ▾'}</strong>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPickerQuery('');
              setPickerTarget({ solveId: latest.id, kind: 'pll' });
            }}
            className={`neo-card-sm px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer transition-colors ${
              latest.pllCaseCode ? 'bg-red-50 border-red-400 text-red-900' : 'bg-white'
            }`}
          >
            <Tag className="w-3.5 h-3.5 text-red-600" />
            <span>
              Gắn PLL lượt vừa xong:{' '}
              <strong className="font-mono">{latest.pllCaseCode || 'Chọn case ▾'}</strong>
            </span>
          </button>
        </div>
      )}

      {/* Interactive Split Timer Pad */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Khu vực bấm đồng hồ đo 4 pha CFOP"
        onPointerDown={handlePressDown}
        onPointerUp={handlePressUp}
        className="neo-card p-8 text-center select-none touch-none cursor-pointer relative focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        {isRunning && (
          <div
            className="inline-block px-3 py-1 rounded-full text-[11px] font-black text-white uppercase tracking-wider mb-3"
            style={{ backgroundColor: activePhase.color }}
          >
            Đang đo: {activePhase.label} ({phaseIdx + 1}/4)
          </div>
        )}
        <div
          className="font-mono text-6xl sm:text-7xl font-black tab-nums"
          style={{
            color:
              phase === 'HOLDING'
                ? '#dc2626'
                : phase === 'READY'
                  ? '#16a34a'
                  : phase === 'INSPECTING'
                    ? inspectionLeft <= 3
                      ? '#dc2626'
                      : '#ea580c'
                    : isRunning
                      ? activePhase.color
                      : undefined,
          }}
        >
          {phase === 'INSPECTING'
            ? inspectionPenalty === 'DNF'
              ? 'DNF'
              : inspectionPenalty === 'PLUS2'
                ? '+2'
                : Math.max(0, inspectionLeft)
            : isRunning
              ? hideTimeWhileSolving
                ? 'Đang giải...'
                : formatMs(elapsedMs)
              : phase === 'HOLDING' || phase === 'READY'
                ? '0.00'
                : latest
                  ? formatMs(latest.totalMs)
                  : '0.00'}
        </div>
        <p className="text-xs font-bold text-zinc-500 mt-3">
          {phase === 'INSPECTING'
            ? 'Đang quan sát 15s WCA · Giữ Space (0.3s) để sẵn sàng, bấm Esc để hủy'
            : isRunning
              ? phaseIdx < 3
                ? `Xong ${activePhase.label} → bấm Space hoặc chạm khung để sang ${CFOP_PHASES[phaseIdx + 1].label} (Esc để hủy)`
                : 'Xong PLL → bấm Space hoặc chạm khung để DỪNG & LƯU'
              : inspectionEnabled
                ? 'Bấm Space (hoặc chạm) để xem đề 15s · Giữ 0.3s để chạy · Khi đang giải bấm Space hoặc chạm khung sau mỗi pha Cross → F2L → OLL → PLL'
                : 'Giữ Space (hoặc chạm giữ 0.3s) → thả để đo Cross → bấm Space hoặc chạm từng pha F2L · OLL · PLL'}
        </p>

        {(isRunning || phase === 'INSPECTING') && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              cancelAll();
            }}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
          >
            <X className="w-3.5 h-3.5" /> {phase === 'INSPECTING' ? 'Hủy xem đề (Esc)' : 'Hủy lượt đo (Esc)'}
          </button>
        )}
      </div>

      {/* Analytics + Slowest OLL / PLL Ranking Panel */}
      {summary && (
        <div className="neo-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-black text-sm">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Phân tích chuyên sâu ({summary.count} lượt)
            </div>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span>
                TB tổng: <strong className="font-mono">{formatMs(summary.avgTotalMs)}s</strong>
              </span>
              <span>
                Best tổng: <strong className="font-mono text-blue-600">{formatMs(summary.bestTotalMs)}s</strong>
              </span>
              <span>
                PB tiềm năng:{' '}
                <strong className="font-mono text-emerald-600">{formatMs(summary.potentialPbMs)}s</strong>
              </span>
            </div>
          </div>

          <div className="h-3.5 rounded-full overflow-hidden flex gap-0.5 bg-zinc-100">
            {summary.phases.map((p) => (
              <div
                key={p.meta.key}
                style={{ width: `${p.actualPct}%`, backgroundColor: p.meta.color }}
                title={`${p.meta.label}: ${p.actualPct.toFixed(1)}%`}
              />
            ))}
          </div>

          {summary.bottleneck ? (
            <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-black text-orange-700">
                <Sparkles className="w-4 h-4" />
                Điểm nghẽn lớn nhất: {summary.bottleneck.meta.label} chiếm{' '}
                {summary.bottleneck.actualPct.toFixed(1)}% (chuẩn {summary.bottleneck.meta.idealPct}%,
                mất thừa ~{formatMs(summary.bottleneck.extraMs)}s)
              </div>
              <p className="text-zinc-700 font-medium">{summary.bottleneck.meta.tip}</p>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
              ✓ Tỷ lệ 4 pha CFOP của bạn đang cân bằng rất tốt so với chuẩn!
            </div>
          )}

          {/* Slowest OLL & Slowest PLL Rankings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2">
              <div className="text-[11px] font-black uppercase text-amber-700">
                Ranking OLL chậm nhất ({summary.slowestOll.length} case)
              </div>
              {summary.slowestOll.length > 0 ? (
                <div className="space-y-1.5">
                  {summary.slowestOll.slice(0, 8).map((r, i) => (
                    <div
                      key={`oll-${r.code}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-amber-200/70 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-black w-5 ${i === 0 ? 'text-red-600' : 'text-zinc-400'}`}>
                          #{i + 1}
                        </span>
                        {CASE_IMG_BY_CODE[r.code] && (
                          <img src={CASE_IMG_BY_CODE[r.code]} alt={r.code} className="w-7 h-7 object-contain" />
                        )}
                        <div>
                          <div className="font-mono font-extrabold">OLL {r.code}</div>
                          <div className="text-[10px] text-zinc-500">
                            {r.count} lượt · Best {formatMs(r.bestMs)}s
                          </div>
                        </div>
                      </div>
                      <strong className="font-mono text-sm text-amber-700">{formatMs(r.avgMs)}s</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  Bấm <strong>Gắn OLL</strong> sau mỗi lượt để hệ thống xếp hạng các case OLL chậm nhất.
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/40 space-y-2">
              <div className="text-[11px] font-black uppercase text-red-700">
                Ranking PLL chậm nhất ({summary.slowestPll.length} case)
              </div>
              {summary.slowestPll.length > 0 ? (
                <div className="space-y-1.5">
                  {summary.slowestPll.slice(0, 8).map((r, i) => (
                    <div
                      key={`pll-${r.code}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-red-200/70 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-black w-5 ${i === 0 ? 'text-red-600' : 'text-zinc-400'}`}>
                          #{i + 1}
                        </span>
                        {CASE_IMG_BY_CODE[r.code] && (
                          <img src={CASE_IMG_BY_CODE[r.code]} alt={r.code} className="w-7 h-7 object-contain" />
                        )}
                        <div>
                          <div className="font-mono font-extrabold">PLL {r.code}</div>
                          <div className="text-[10px] text-zinc-500">
                            {r.count} lượt · Best {formatMs(r.bestMs)}s
                          </div>
                        </div>
                      </div>
                      <strong className="font-mono text-sm text-red-600">{formatMs(r.avgMs)}s</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  Bấm <strong>Gắn PLL</strong> sau mỗi lượt để hệ thống xếp hạng các case PLL chậm nhất.
                </p>
              )}
            </div>
          </div>

          {/* Phase Comparison Table */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {summary.phases.map((p) => (
              <div key={p.meta.key} className="p-3 rounded-xl border border-zinc-200 bg-white/80">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.meta.color }} />
                  {p.meta.label}
                </div>
                <div className="font-mono text-base font-black mt-1">TB {formatMs(p.avgMs)}s</div>
                <div className="font-mono text-xs text-emerald-600 font-bold">
                  Best {formatMs(p.bestMs)}s
                </div>
                <div className="text-[11px] text-zinc-500 mt-1 font-semibold">
                  {p.actualPct.toFixed(1)}% (chuẩn {p.meta.idealPct}%)
                </div>
              </div>
            ))}
          </div>

          {/* History List */}
          <div className="space-y-1.5 pt-2 border-t border-zinc-200">
            <div className="text-[11px] font-black uppercase text-zinc-400">
              Lịch sử đo gần nhất ({solves.length})
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {solves.slice(0, 25).map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 border border-zinc-200 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2.5 font-mono">
                    <span className="text-zinc-400 font-bold">#{solves.length - idx}</span>
                    <strong className="text-sm">{formatMs(item.totalMs)}s</strong>
                    <span className="text-zinc-600">
                      C:{formatMs(item.crossMs)} · F:{formatMs(item.f2lMs)} · O:{formatMs(item.ollMs)} · P:
                      {formatMs(item.pllMs)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPickerQuery('');
                        setPickerTarget({ solveId: item.id, kind: 'oll' });
                      }}
                      className="px-2 py-0.5 rounded bg-white border border-zinc-300 text-[11px] font-bold hover:border-amber-400"
                    >
                      OLL: {item.ollCaseCode || '+ Gắn'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPickerQuery('');
                        setPickerTarget({ solveId: item.id, kind: 'pll' });
                      }}
                      className="px-2 py-0.5 rounded bg-white border border-zinc-300 text-[11px] font-bold hover:border-red-400"
                    >
                      PLL: {item.pllCaseCode || '+ Gắn'}
                    </button>
                    <button
                      type="button"
                      onClick={() => persist(solves.filter((s) => s.id !== item.id))}
                      className="p-1.5 rounded-md text-red-500 hover:bg-red-50"
                      title="Xóa lượt đo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Visual OLL / PLL Case Picker Modal */}
      {pickerTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setPickerTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-zinc-200 shadow-2xl max-w-2xl w-full max-h-[82vh] flex flex-col p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-black text-sm">
                Chọn công thức {pickerTarget.kind.toUpperCase()} cho lượt này
              </h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => tagSolveCase(pickerTarget.solveId, pickerTarget.kind, null)}
                  className="text-xs font-bold text-red-600 hover:underline"
                >
                  Bỏ gắn
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget(null)}
                  className="p-1 rounded-lg hover:bg-zinc-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative mb-3">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={`Tìm nhanh mã ${pickerTarget.kind.toUpperCase()} (VD: T, U1, CR1, FSH1...)`}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-zinc-300 focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 overflow-y-auto pr-1">
              {pickerCases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => tagSolveCase(pickerTarget.solveId, pickerTarget.kind, c.code)}
                  className="p-2 rounded-xl border border-zinc-200 hover:border-blue-500 hover:bg-blue-50/50 flex flex-col items-center gap-1 cursor-pointer transition-colors"
                >
                  <img src={c.image} alt={c.code} className="w-12 h-12 object-contain" />
                  <span className="font-mono text-[11px] font-extrabold">{c.code}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
