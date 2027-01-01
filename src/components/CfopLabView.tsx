import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FlaskConical,
  Lightbulb,
  Play,
  RefreshCw,
  RotateCw,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  analyzeScrambleBestPractice,
  analyzeUserReconstruction,
  CFOP_BEST_PRACTICE_LESSONS,
  type BestPracticeLesson,
  type CrossColorKey,
} from '../lib/cfopLabEngine';
import { analyzeCfopSplits, type CfopSplitSolve } from '../lib/cfopSplitUtils';
import { formatMs, generateScramble3x3 } from '../lib/cubeEngine';
import type { SolveDto } from '../types/api';
import { Cube3DPreview } from './Cube3DPreview';

interface CfopLabViewProps {
  recentSolves: SolveDto[];
  onNavigate?: (path: string) => void;
}

type LabTab = 'analyzer' | 'recon' | 'lessons';

const CFOP_SPLITS_STORAGE_KEY = 'rubik_trainer_cfop_splits_v1';

function readStoredSplits(): CfopSplitSolve[] {
  try {
    const raw = localStorage.getItem(CFOP_SPLITS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CfopSplitSolve[]) : [];
  } catch {
    return [];
  }
}

const STAGE_BADGE_COLORS: Record<string, string> = {
  cross: 'bg-[#dbeafe] text-[#1d4ed8]',
  f2l1: 'bg-[#dcfce7] text-[#15803d]',
  f2l2: 'bg-[#dcfce7] text-[#15803d]',
  f2l3: 'bg-[#dcfce7] text-[#15803d]',
  f2l4: 'bg-[#dcfce7] text-[#15803d]',
  oll: 'bg-[#fef9c3] text-[#a16207]',
  pll: 'bg-[#fee2e2] text-[#b91c1c]',
  unclassified: 'bg-zinc-200 text-zinc-700',
};

const GRADE_STYLES: Record<'S' | 'A' | 'B' | 'C', string> = {
  S: 'bg-[#facc15] text-zinc-900',
  A: 'bg-[#22c55e] text-zinc-900',
  B: 'bg-[#3b82f6] text-white',
  C: 'bg-[#f97316] text-white',
};

export function CfopLabView({ recentSolves, onNavigate }: CfopLabViewProps) {
  const [activeTab, setActiveTab] = useState<LabTab>('analyzer');
  const [scrambleInput, setScrambleInput] = useState<string>(() => generateScramble3x3());
  const [crossColor, setCrossColor] = useState<CrossColorKey>('white');
  const [selectedCrossIdx, setSelectedCrossIdx] = useState<number>(0);

  // 3D playback sync for Analyzer
  const [analyzerStep, setAnalyzerStep] = useState<number>(0);
  const [analyzerJump, setAnalyzerJump] = useState<{ step: number; nonce: number } | null>(null);
  const [copiedSolution, setCopiedSolution] = useState(false);

  // Phase 2: Reconstruction state
  const [userReconInput, setUserReconInput] = useState<string>('');
  const [recon3DSource, setRecon3DSource] = useState<'user' | 'best'>('user');
  const [reconJump, setReconJump] = useState<{ step: number; nonce: number } | null>(null);

  // Phase 2: Lessons & Bottleneck state
  const storedSplits = useMemo(() => readStoredSplits(), []);
  const splitSummary = useMemo(() => analyzeCfopSplits(storedSplits), [storedSplits]);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(() => {
    const bottleneckPhase = splitSummary?.bottleneck?.meta.key;
    const match = CFOP_BEST_PRACTICE_LESSONS.find((l) => l.phase === bottleneckPhase);
    return match?.id ?? CFOP_BEST_PRACTICE_LESSONS[0].id;
  });
  const [lessonVariant, setLessonVariant] = useState<'good' | 'bad'>('good');

  // Run Phase 1 Best-Practice Analyzer
  const analysis = useMemo(
    () => analyzeScrambleBestPractice(scrambleInput, crossColor, selectedCrossIdx),
    [scrambleInput, crossColor, selectedCrossIdx]
  );

  // Run Phase 2 User Reconstruction Analyzer (only when input is non-empty)
  const reconAnalysis = useMemo(() => {
    if (!userReconInput.trim()) return null;
    return analyzeUserReconstruction(scrambleInput, userReconInput, crossColor);
  }, [scrambleInput, userReconInput, crossColor]);

  // Combine history scrambles from main timer + CFOP splits
  const historyScrambleOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ label: string; scramble: string }> = [];
    for (const s of recentSolves.slice(0, 15)) {
      if (!s.scramble || seen.has(s.scramble)) continue;
      seen.add(s.scramble);
      const t = s.effectiveMs ? formatMs(s.effectiveMs) : 'DNF';
      list.push({ label: `Timer (${t}) — ${s.scramble.slice(0, 32)}...`, scramble: s.scramble });
    }
    for (const sp of storedSplits.slice(0, 10)) {
      if (!sp.scramble || seen.has(sp.scramble)) continue;
      seen.add(sp.scramble);
      list.push({
        label: `Split (${formatMs(sp.totalMs)}) — ${sp.scramble.slice(0, 32)}...`,
        scramble: sp.scramble,
      });
    }
    return list;
  }, [recentSolves, storedSplits]);

  const bestCnColor = useMemo(() => {
    return [...analysis.colorNeutralScan].sort(
      (a, b) => a.moveCount - b.moveCount || b.ergoScore - a.ergoScore
    )[0];
  }, [analysis.colorNeutralScan]);

  const activeStageByStep = useMemo(() => {
    for (const st of analysis.stages) {
      if (analyzerStep >= st.startStepIdx && analyzerStep <= st.endStepIdx && st.endStepIdx > st.startStepIdx) {
        return st;
      }
    }
    return analysis.stages[0] ?? null;
  }, [analysis.stages, analyzerStep]);

  const activeLesson: BestPracticeLesson =
    CFOP_BEST_PRACTICE_LESSONS.find((l) => l.id === selectedLessonId) ?? CFOP_BEST_PRACTICE_LESSONS[0];

  function handleNewScramble() {
    setScrambleInput(generateScramble3x3());
    setSelectedCrossIdx(0);
    setAnalyzerStep(0);
    setUserReconInput('');
  }

  function handleCopySolution() {
    const lines = [
      `// Scramble: ${analysis.scramble}`,
      `// Cross color: ${analysis.crossColor.label} (${analysis.totalHtm} HTM, ${analysis.totalRotations} rotations)`,
      ...analysis.stages.map((st) => `${st.moves || '(skip)'} // ${st.label}`),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedSolution(true);
    setTimeout(() => setCopiedSolution(false), 1800);
  }

  function handleLoadDemoReconWithMistakes() {
    // Take the valid best-practice solution and inject realistic beginner/intermediate habits:
    // extra U U pause before F2L #2 and y2 + y2 rotation before OLL so the cube still solves!
    const lines = analysis.stages.map((st) => {
      if (st.stage === 'f2l2') {
        return `U U' ${st.moves} // ${st.label} (có pause U U')`;
      }
      if (st.stage === 'oll') {
        return `y y' ${st.moves} // ${st.label} (xoay dư y y')`;
      }
      return `${st.moves} // ${st.label}`;
    });
    setUserReconInput(lines.join('\n'));
    setRecon3DSource('user');
  }

  function handleLoadBestPracticeIntoRecon() {
    const lines = analysis.stages.map((st) => `${st.moves} // ${st.label}`);
    setUserReconInput(lines.join('\n'));
    setRecon3DSource('user');
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="neo-card p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg border-2 border-zinc-900 bg-[#facc15] text-zinc-900">
                <FlaskConical className="w-4 h-4" />
              </span>
              <h1 className="text-lg md:text-xl font-black tracking-tight text-zinc-900">
                CFOP Research Lab
              </h1>
              <span className="px-2 py-0.5 rounded-md border-2 border-zinc-900 bg-[#dcfce7] text-[10px] font-black uppercase text-zinc-900">
                Mới
              </span>
            </div>
            <p className="text-xs md:text-sm font-bold text-zinc-600">
              Nghiên cứu lời giải tối ưu theo chuẩn Best Practice (Cross ≤ 8 bước, ưu tiên Back-Slot F2L, ít xoay cube), chấm điểm bài giải của chính bạn và xem mô phỏng 3D trực tiếp.
            </p>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('analyzer')}
              className={`neo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                activeTab === 'analyzer' ? 'bg-[#facc15] text-zinc-900' : 'bg-white text-zinc-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Phân tích Best Practice
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recon')}
              className={`neo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                activeTab === 'recon' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Chấm điểm bài giải
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lessons')}
              className={`neo-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                activeTab === 'lessons' ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-800'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              Chẩn đoán & Bài học 3D
            </button>
          </div>
        </div>

        {/* Shared Scramble Control Bar (for Analyzer & Recon) */}
        {activeTab !== 'lessons' && (
          <div className="pt-3 border-t-2 border-zinc-200 flex flex-col lg:flex-row gap-2.5">
            <div className="flex-1 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={scrambleInput}
                onChange={(e) => {
                  setScrambleInput(e.target.value);
                  setSelectedCrossIdx(0);
                }}
                placeholder="Nhập WCA scramble (vd: R U2 F' D L2 B' U R2 ...)"
                className="flex-1 px-3 py-2 rounded-lg border-2 border-zinc-900 bg-white font-mono text-xs md:text-sm font-bold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]"
              />
              <button
                type="button"
                onClick={handleNewScramble}
                className="neo-btn bg-white px-3 py-2 text-xs flex items-center justify-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Scramble mới
              </button>
            </div>

            {historyScrambleOptions.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    setScrambleInput(e.target.value);
                    setSelectedCrossIdx(0);
                  }
                }}
                className="px-3 py-2 rounded-lg border-2 border-zinc-900 bg-zinc-50 text-xs font-bold text-zinc-800 max-w-full lg:max-w-[280px] cursor-pointer"
                aria-label="Chọn scramble từ lịch sử solve"
              >
                <option value="">Lấy từ lịch sử Solve ({historyScrambleOptions.length})...</option>
                {historyScrambleOptions.map((opt, idx) => (
                  <option key={idx} value={opt.scramble}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: PHASE 1 — SCRAMBLE BEST-PRACTICE ANALYZER                      */}
      {/* ===================================================================== */}
      {activeTab === 'analyzer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: 3D Cube + KPIs */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
            <div className="neo-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                    Mô phỏng 3D Best Practice
                  </div>
                  <div className="text-sm font-black text-zinc-900">
                    {activeStageByStep ? activeStageByStep.label : 'Sẵn sàng'}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md border-2 border-zinc-900 bg-[#dcfce7] text-[10px] font-black text-zinc-900 tab-nums">
                  {analysis.solved ? 'Giải 100%' : 'Đang tính'} • {analysis.computeMs}ms
                </span>
              </div>

              <Cube3DPreview
                algorithm={analysis.fullSolution}
                setupMoves={analysis.setupMoves}
                category="pll"
                jumpToStepSignal={analyzerJump}
                onStepChange={(step) => setAnalyzerStep(step)}
              />

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-lg border-2 border-zinc-900 bg-zinc-50 p-2 text-center">
                  <div className="text-[10px] font-black uppercase text-zinc-500">Tổng HTM</div>
                  <div className="text-lg font-black text-zinc-900 tab-nums">{analysis.totalHtm}</div>
                </div>
                <div className="rounded-lg border-2 border-zinc-900 bg-zinc-50 p-2 text-center">
                  <div className="text-[10px] font-black uppercase text-zinc-500">Xoay cube</div>
                  <div className="text-lg font-black text-zinc-900 tab-nums">
                    {analysis.totalRotations}
                  </div>
                </div>
                <div className="rounded-lg border-2 border-zinc-900 bg-zinc-50 p-2 text-center">
                  <div className="text-[10px] font-black uppercase text-zinc-500">Back-slot</div>
                  <div className="text-sm font-black text-[#15803d] mt-0.5">
                    {analysis.backSlotsFirst ? 'Ưu tiên ✓' : 'Linh hoạt'}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopySolution}
                  className="neo-btn flex-1 bg-white py-2 px-3 text-xs flex items-center justify-center gap-1.5"
                >
                  {copiedSolution ? (
                    <>
                      <ClipboardCheck className="w-3.5 h-3.5 text-[#16a34a]" /> Đã copy Recon
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy toàn bộ lời giải
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('recon')}
                  className="neo-btn flex-1 bg-[#3b82f6] text-white py-2 px-3 text-xs flex items-center justify-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5" /> Tự giải & Chấm điểm
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Color Neutral + Cross Candidates + Full CFOP Breakdown */}
          <div className="lg:col-span-7 space-y-4">
            {/* Color Neutral Scanner */}
            <div className="neo-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-zinc-900 flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-[#0071e3]" />
                    Chọn màu Cross (Quét Color Neutral 6 mặt)
                  </h2>
                  <p className="text-[11px] font-bold text-zinc-500">
                    Màu tối ưu nhất scramble này:{' '}
                    <span className="text-zinc-900 font-black">
                      {bestCnColor?.color.label} ({bestCnColor?.moveCount} bước)
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {analysis.colorNeutralScan.map((item) => {
                  const isSelected = item.color.key === crossColor;
                  const isBest = item.color.key === bestCnColor?.color.key;
                  return (
                    <button
                      key={item.color.key}
                      type="button"
                      onClick={() => {
                        setCrossColor(item.color.key);
                        setSelectedCrossIdx(0);
                      }}
                      className={`p-2 rounded-lg border-2 border-zinc-900 text-left transition-transform cursor-pointer ${
                        isSelected
                          ? 'bg-[#fef9c3] shadow-[2px_2px_0_#18181b] -translate-y-0.5'
                          : 'bg-white hover:bg-zinc-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-zinc-400 shadow-2xs shrink-0"
                          style={{ backgroundColor: item.color.hex }}
                        />
                        {isBest && (
                          <span className="text-[9px] font-black px-1 rounded bg-[#22c55e] text-zinc-900">
                            BEST
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-black text-zinc-900 mt-1 truncate">
                        {item.color.label.replace(' (Chuẩn)', '')}
                      </div>
                      <div className="text-[11px] font-bold text-zinc-600 tab-nums">
                        {item.moveCount} bước
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Top 3 Cross Candidates */}
            {analysis.crossCandidates.length > 0 && (
              <div className="neo-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-zinc-900 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#eab308]" />
                    Top phương án Cross (Xếp hạng theo độ thuận tay)
                  </h2>
                  <span className="text-[11px] font-bold text-zinc-500">
                    Bấm để đổi phương án Cross
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {analysis.crossCandidates.map((cand, idx) => {
                    const active = idx === analysis.selectedCrossIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedCrossIdx(idx)}
                        className={`p-3 rounded-xl border-2 border-zinc-900 text-left space-y-1.5 cursor-pointer transition-all ${
                          active
                            ? 'bg-[#dbeafe] shadow-[3px_3px_0_#18181b]'
                            : 'bg-white hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-zinc-600">
                            Phương án #{idx + 1}
                          </span>
                          <span className="px-1.5 py-0.5 rounded border border-zinc-900 bg-white text-[10px] font-black tab-nums">
                            {cand.ergoScore}/100
                          </span>
                        </div>
                        <div className="font-mono text-sm font-black text-zinc-900">
                          {cand.moves || '(Cross Skip!)'}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {cand.tags.slice(0, 2).map((tag, ti) => (
                            <span
                              key={ti}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-300 text-zinc-700"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Full CFOP Stage-by-Stage Breakdown */}
            <div className="neo-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-zinc-900">
                  Lộ trình CFOP chi tiết (Bấm từng pha để nhảy 3D)
                </h2>
                <span className="text-[11px] font-bold text-zinc-500 tab-nums">
                  {analysis.stages.length} giai đoạn
                </span>
              </div>

              <div className="space-y-2">
                {analysis.stages.map((st, idx) => {
                  const isPlayingHere =
                    analyzerStep >= st.startStepIdx &&
                    analyzerStep <= st.endStepIdx &&
                    st.endStepIdx > st.startStepIdx;
                  const badgeCls = STAGE_BADGE_COLORS[st.stage] ?? 'bg-zinc-100 text-zinc-800';
                  return (
                    <div
                      key={`${st.stage}-${idx}`}
                      className={`p-3 rounded-xl border-2 transition-colors ${
                        isPlayingHere
                          ? 'border-[#3b82f6] bg-[#eff6ff]'
                          : 'border-zinc-900 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md border border-zinc-900 text-[11px] font-black ${badgeCls}`}
                          >
                            {st.label}
                          </span>
                          <span className="text-[11px] font-bold text-zinc-600 tab-nums">
                            {st.moveCount} HTM
                            {st.rotations > 0 ? ` • ${st.rotations} xoay cube` : ' • 0 xoay'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setAnalyzerJump({ step: st.startStepIdx, nonce: Date.now() })
                          }
                          className="px-2 py-1 rounded-md border-2 border-zinc-900 bg-white hover:bg-[#facc15] text-[11px] font-black flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> Xem từ bước {st.startStepIdx}
                        </button>
                      </div>

                      <div className="mt-2 font-mono text-sm font-black text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 break-words">
                        {st.moves || '(Skip — 0 bước)'}
                      </div>

                      {st.reasons.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {st.reasons.map((r, ri) => (
                            <span
                              key={ri}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded-md"
                            >
                              <CheckCircle2 className="w-3 h-3 text-[#16a34a] shrink-0" />
                              {r}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: PHASE 2 — USER SOLVE RECONSTRUCTION & BEST-PRACTICE CRITIQUE   */}
      {/* ===================================================================== */}
      {activeTab === 'recon' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Recon Input + 3D Side-by-side Player */}
          <div className="lg:col-span-5 space-y-4">
            <div className="neo-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-zinc-900">
                  Nhập lời giải của bạn (Recon)
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleLoadDemoReconWithMistakes}
                    className="px-2 py-1 rounded-md border-2 border-zinc-900 bg-[#fef9c3] text-[11px] font-black cursor-pointer hover:bg-[#fde047]"
                  >
                    Thử mẫu có lỗi
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadBestPracticeIntoRecon}
                    className="px-2 py-1 rounded-md border-2 border-zinc-900 bg-white text-[11px] font-black cursor-pointer hover:bg-zinc-100"
                  >
                    Nạp Best Practice
                  </button>
                </div>
              </div>

              <textarea
                rows={7}
                value={userReconInput}
                onChange={(e) => setUserReconInput(e.target.value)}
                placeholder={`Gõ từng bước giải của bạn (hỗ trợ cả // ghi chú, x y z, r l u d f b, M E S)...\nVí dụ:\nR' F D2 L // Cross\nU R U' R' // F2L 1\n...`}
                className="w-full p-3 rounded-xl border-2 border-zinc-900 bg-zinc-50 font-mono text-xs md:text-sm font-bold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]"
              />

              <p className="text-[11px] font-bold text-zinc-500">
                Hệ thống tự nhận biết mốc hoàn thành Cross → F2L 1..4 → OLL → PLL (không cần bạn ghi chú thủ công), tính điểm và đối chiếu với chuẩn Best Practice cho cùng scramble.
              </p>
            </div>

            {/* 3D Comparison Player */}
            <div className="neo-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase text-zinc-600">
                  Xem 3D đối chiếu
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRecon3DSource('user')}
                    className={`px-2.5 py-1 rounded-md border-2 border-zinc-900 text-[11px] font-black cursor-pointer ${
                      recon3DSource === 'user'
                        ? 'bg-[#3b82f6] text-white'
                        : 'bg-white text-zinc-800'
                    }`}
                  >
                    Bài của bạn
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecon3DSource('best')}
                    className={`px-2.5 py-1 rounded-md border-2 border-zinc-900 text-[11px] font-black cursor-pointer ${
                      recon3DSource === 'best'
                        ? 'bg-[#22c55e] text-zinc-900'
                        : 'bg-white text-zinc-800'
                    }`}
                  >
                    Bản Best Practice
                  </button>
                </div>
              </div>

              <Cube3DPreview
                algorithm={
                  recon3DSource === 'user' && reconAnalysis
                    ? reconAnalysis.cleanedMoves
                    : analysis.fullSolution
                }
                setupMoves={analysis.setupMoves}
                category="pll"
                jumpToStepSignal={reconJump}
              />
            </div>
          </div>

          {/* Right: Critique Report & Comparison */}
          <div className="lg:col-span-7 space-y-4">
            {!reconAnalysis ? (
              <div className="neo-card p-8 text-center space-y-3">
                <Award className="w-10 h-10 mx-auto text-zinc-400" />
                <div className="text-base font-black text-zinc-900">
                  Chưa có bài giải để chấm điểm
                </div>
                <p className="text-xs font-bold text-zinc-500 max-w-md mx-auto">
                  Nhập các bước giải của bạn vào ô bên trái, hoặc bấm{' '}
                  <span className="text-zinc-900 font-black">"Thử mẫu có lỗi"</span> để xem hệ thống bắt lỗi pause, xoay thừa và chấm điểm như thế nào.
                </p>
              </div>
            ) : (
              <>
                {/* Score & Comparison Card */}
                <div className="neo-card p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-14 h-14 rounded-xl border-2 border-zinc-900 flex items-center justify-center text-2xl font-black shadow-[3px_3px_0_#18181b] ${GRADE_STYLES[reconAnalysis.grade]}`}
                      >
                        {reconAnalysis.grade}
                      </div>
                      <div>
                        <div className="text-xs font-black uppercase text-zinc-500">
                          Điểm Best Practice CFOP
                        </div>
                        <div className="text-2xl font-black text-zinc-900 tab-nums">
                          {reconAnalysis.score}
                          <span className="text-sm font-bold text-zinc-500">/100</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-lg border-2 border-zinc-900 text-xs font-black ${
                        reconAnalysis.solved
                          ? 'bg-[#dcfce7] text-[#15803d]'
                          : 'bg-[#fee2e2] text-[#b91c1c]'
                      }`}
                    >
                      {reconAnalysis.solved
                        ? 'Đã giải hoàn chỉnh ✓'
                        : `Chưa xong (F2L ${reconAnalysis.f2lSolvedCount}/4)`}
                    </span>
                  </div>

                  {/* Side-by-side Metrics Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b-2 border-zinc-900 text-left text-[11px] uppercase text-zinc-500">
                          <th className="py-1.5 pr-2">Chỉ số</th>
                          <th className="py-1.5 px-2">Bài của bạn</th>
                          <th className="py-1.5 px-2">Best Practice</th>
                          <th className="py-1.5 pl-2">Chênh lệch</th>
                        </tr>
                      </thead>
                      <tbody className="font-bold text-zinc-800 divide-y divide-zinc-200 tab-nums">
                        <tr>
                          <td className="py-2 pr-2">Tổng số bước (HTM)</td>
                          <td className="py-2 px-2 font-black">{reconAnalysis.totalHtm}</td>
                          <td className="py-2 px-2 text-[#15803d] font-black">
                            {reconAnalysis.bestPracticeRef.totalHtm}
                          </td>
                          <td className="py-2 pl-2">
                            {reconAnalysis.totalHtm - reconAnalysis.bestPracticeRef.totalHtm > 0
                              ? `+${reconAnalysis.totalHtm - reconAnalysis.bestPracticeRef.totalHtm} bước`
                              : `${reconAnalysis.totalHtm - reconAnalysis.bestPracticeRef.totalHtm} bước`}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-2">Xoay cube (x/y/z)</td>
                          <td className="py-2 px-2 font-black">{reconAnalysis.totalRotations}</td>
                          <td className="py-2 px-2 text-[#15803d] font-black">
                            {reconAnalysis.bestPracticeRef.totalRotations}
                          </td>
                          <td className="py-2 pl-2">
                            {reconAnalysis.totalRotations <= 3 ? 'Đạt chuẩn' : 'Hơi nhiều'}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-2">Bước mặt B / Cụm bước dư</td>
                          <td className="py-2 px-2 font-black">
                            {reconAnalysis.bMoveCount} B • {reconAnalysis.redundantPairs.length} dư
                          </td>
                          <td className="py-2 px-2 text-[#15803d] font-black">0 dư</td>
                          <td className="py-2 pl-2">
                            {reconAnalysis.redundantPairs.length === 0 ? 'Sạch ✓' : 'Cần rút gọn'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Critiques */}
                <div className="neo-card p-4 space-y-2.5">
                  <h3 className="text-sm font-black text-zinc-900">
                    Nhận xét & Đề xuất cải thiện
                  </h3>
                  <div className="space-y-2">
                    {reconAnalysis.critiques.map((item, idx) => {
                      const cls =
                        item.severity === 'good'
                          ? 'bg-[#dcfce7]/70 border-[#16a34a]'
                          : item.severity === 'warn'
                            ? 'bg-[#fef2f2] border-[#dc2626]'
                            : 'bg-[#eff6ff] border-[#2563eb]';
                      return (
                        <div key={idx} className={`p-3 rounded-xl border-2 ${cls} space-y-0.5`}>
                          <div className="flex items-center gap-1.5 text-xs font-black text-zinc-900">
                            {item.severity === 'good' ? (
                              <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                            ) : item.severity === 'warn' ? (
                              <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0" />
                            ) : (
                              <Lightbulb className="w-4 h-4 text-[#2563eb] shrink-0" />
                            )}
                            <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-white border border-zinc-900">
                              {item.phase}
                            </span>
                            <span>{item.title}</span>
                          </div>
                          <p className="text-xs font-bold text-zinc-700 pl-5">{item.detail}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Auto-segmented User Phases */}
                <div className="neo-card p-4 space-y-2.5">
                  <h3 className="text-sm font-black text-zinc-900">
                    Tự động phân tách giai đoạn bài giải của bạn
                  </h3>
                  <div className="space-y-2">
                    {reconAnalysis.segments.map((seg, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl border-2 border-zinc-900 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded border border-zinc-900 text-[10px] font-black ${
                                STAGE_BADGE_COLORS[seg.stage] ?? 'bg-zinc-100'
                              }`}
                            >
                              {seg.label}
                            </span>
                            <span className="text-[11px] font-bold text-zinc-600 tab-nums">
                              {seg.htm} HTM
                              {seg.benchmarkMaxHtm ? ` (chuẩn ≤ ${seg.benchmarkMaxHtm})` : ''}
                              {seg.rotations > 0 ? ` • ${seg.rotations} xoay` : ''}
                            </span>
                          </div>
                          <div className="font-mono text-xs font-black text-zinc-900 break-words">
                            {seg.moves || '(0 bước)'}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setRecon3DSource('user');
                            setReconJump({ step: seg.startStepIdx, nonce: Date.now() });
                          }}
                          className="px-2 py-1 rounded-md border-2 border-zinc-900 bg-zinc-50 hover:bg-[#facc15] text-[11px] font-black shrink-0 flex items-center gap-1 cursor-pointer self-start sm:self-center"
                        >
                          <Play className="w-3 h-3" /> Xem 3D
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: PHASE 2 — PERSONAL BOTTLENECK ADVISOR & 3D LESSONS             */}
      {/* ===================================================================== */}
      {activeTab === 'lessons' && (
        <div className="space-y-4">
          {/* Personal Bottleneck Card from CfopSplitTimerView */}
          <div className="neo-card p-4 md:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm md:text-base font-black text-zinc-900 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-[#ef4444]" />
                  Chẩn đoán điểm nghẽn CFOP cá nhân (Từ dữ liệu Đo 4 pha)
                </h2>
                <p className="text-xs font-bold text-zinc-500">
                  So sánh tỷ lệ thực tế của bạn với tỷ lệ vàng CFOP: Cross 12% • F2L 50% • OLL 16.5% • PLL 21.5%.
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('/cfop/splits')}
                  className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Mở Đo 4 pha CFOP
                </button>
              )}
            </div>

            {splitSummary ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                {splitSummary.phases.map((p) => {
                  const isWeakest = splitSummary.bottleneck?.meta.key === p.meta.key;
                  return (
                    <div
                      key={p.meta.key}
                      className={`p-3 rounded-xl border-2 border-zinc-900 ${
                        isWeakest ? 'bg-[#fef2f2]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-zinc-900">{p.meta.label}</span>
                        {isWeakest && (
                          <span className="px-1.5 py-0.5 rounded bg-[#ef4444] text-white text-[9px] font-black uppercase">
                            Ưu tiên cải thiện
                          </span>
                        )}
                      </div>
                      <div className="text-lg font-black text-zinc-900 mt-1 tab-nums">
                        {formatMs(p.avgMs)}{' '}
                        <span className="text-xs font-bold text-zinc-500">
                          ({p.actualPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-zinc-600 tab-nums">
                        Chuẩn: {p.meta.idealPct}% ({p.diffPct >= 0 ? '+' : ''}
                        {p.diffPct.toFixed(1)}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl border-2 border-dashed border-zinc-400 bg-zinc-50 text-xs font-bold text-zinc-600">
                Chưa có lượt đo nào ở màn <strong>Đo 4 pha CFOP</strong>. Bạn vẫn có thể học và chạy thử toàn bộ 5 bài nghiên cứu Best Practice 3D ngay bên dưới.
              </div>
            )}
          </div>

          {/* Interactive 3D Best-Practice Case Studies */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Lesson Picker List */}
            <div className="lg:col-span-5 space-y-2">
              {CFOP_BEST_PRACTICE_LESSONS.map((lesson) => {
                const isSelected = lesson.id === activeLesson.id;
                const isRecommended = splitSummary?.bottleneck?.meta.key === lesson.phase;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setSelectedLessonId(lesson.id);
                      setLessonVariant('good');
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border-2 border-zinc-900 transition-all cursor-pointer space-y-1 ${
                      isSelected
                        ? 'bg-[#fef9c3] shadow-[3px_3px_0_#18181b]'
                        : 'bg-white hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border border-zinc-900 text-[10px] font-black uppercase ${
                          STAGE_BADGE_COLORS[lesson.phase === 'f2l' ? 'f2l1' : lesson.phase] ??
                          'bg-zinc-100'
                        }`}
                      >
                        {lesson.phase.toUpperCase()}
                      </span>
                      {isRecommended && (
                        <span className="text-[10px] font-black text-[#dc2626]">
                          ★ Khớp điểm nghẽn của bạn
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-black text-zinc-900">{lesson.title}</div>
                    <div className="text-xs font-bold text-zinc-600">{lesson.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Lesson 3D Interactive Demo */}
            <div className="lg:col-span-7 neo-card p-4 md:p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-base font-black text-zinc-900">{activeLesson.title}</div>
                <p className="text-xs md:text-sm font-bold text-zinc-700 bg-zinc-50 border-2 border-zinc-200 rounded-xl p-3">
                  <strong className="text-zinc-900">Nguyên lý cốt lõi:</strong>{' '}
                  {activeLesson.principle}
                </p>
              </div>

              {/* Toggle Bad vs Good */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setLessonVariant('bad')}
                  className={`p-3 rounded-xl border-2 border-zinc-900 text-left space-y-1 cursor-pointer ${
                    lessonVariant === 'bad'
                      ? 'bg-[#fee2e2] shadow-[3px_3px_0_#18181b]'
                      : 'bg-white hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-[10px] font-black uppercase text-[#b91c1c]">
                    Cách thường (Nên tránh)
                  </div>
                  <div className="text-xs font-black text-zinc-900">{activeLesson.badLabel}</div>
                  <div className="font-mono text-xs font-black text-zinc-800 bg-white/80 rounded px-2 py-1">
                    {activeLesson.badMoves}
                  </div>
                  <div className="text-[11px] font-bold text-zinc-600">{activeLesson.badNote}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setLessonVariant('good')}
                  className={`p-3 rounded-xl border-2 border-zinc-900 text-left space-y-1 cursor-pointer ${
                    lessonVariant === 'good'
                      ? 'bg-[#dcfce7] shadow-[3px_3px_0_#18181b]'
                      : 'bg-white hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-[10px] font-black uppercase text-[#15803d]">
                    Best Practice (Khuyên dùng)
                  </div>
                  <div className="text-xs font-black text-zinc-900">{activeLesson.goodLabel}</div>
                  <div className="font-mono text-xs font-black text-zinc-900 bg-white/80 rounded px-2 py-1">
                    {activeLesson.goodMoves}
                  </div>
                  <div className="text-[11px] font-bold text-zinc-700">
                    {activeLesson.goodNote}
                  </div>
                </button>
              </div>

              {/* 3D Demo */}
              <Cube3DPreview
                algorithm={lessonVariant === 'good' ? activeLesson.goodMoves : activeLesson.badMoves}
                setupMoves={activeLesson.setupMoves}
                category="pll"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
