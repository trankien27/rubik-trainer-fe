// Pure CFOP 4-Phase Split (Cross -> F2L -> OLL -> PLL) Analytics & Bottleneck Diagnosis

export type CfopPhaseKey = 'cross' | 'f2l' | 'oll' | 'pll';

export interface CfopSplitSolve {
  id: string;
  scramble: string;
  crossMs: number;
  f2lMs: number;
  ollMs: number;
  pllMs: number;
  totalMs: number;
  createdAt: string;
}

export interface CfopPhaseMeta {
  key: CfopPhaseKey;
  label: string;
  color: string;
  idealPct: number;
  tip: string;
}

export const CFOP_PHASES: CfopPhaseMeta[] = [
  {
    key: 'cross',
    label: 'Cross',
    color: '#0071e3',
    idealPct: 12,
    tip: 'Tập nhìn trọn 4 cạnh Cross (≤ 8 bước) trong 15s Inspection và giải nhắm mắt.',
  },
  {
    key: 'f2l',
    label: 'F2L',
    color: '#16a34a',
    idealPct: 50,
    tip: 'Giảm nhẹ tốc độ xoay để tập Lookahead — tìm cặp F2L tiếp theo trong lúc đang ghép cặp hiện tại.',
  },
  {
    key: 'oll',
    label: 'OLL',
    color: '#eab308',
    idealPct: 16.5,
    tip: 'Luyện nhận diện OLL 2 mặt và bấm lặp lại các case OLL chậm trong Cẩm nang CFOP.',
  },
  {
    key: 'pll',
    label: 'PLL',
    color: '#ef4444',
    idealPct: 21.5,
    tip: 'Tập nhận diện PLL 2 mặt (2-sided recognition) và tối ưu bước chỉnh tầng U cuối (AUF).',
  },
];

export interface CfopPhaseStat {
  meta: CfopPhaseMeta;
  avgMs: number;
  bestMs: number;
  actualPct: number;
  diffPct: number;
  extraMs: number;
}

export interface CfopSplitSummary {
  count: number;
  avgTotalMs: number;
  bestTotalMs: number;
  potentialPbMs: number;
  phases: CfopPhaseStat[];
  bottleneck: CfopPhaseStat | null;
}

export function analyzeCfopSplits(solves: CfopSplitSolve[]): CfopSplitSummary | null {
  if (solves.length === 0) return null;

  const n = solves.length;
  const avgTotalMs = Math.round(solves.reduce((a, s) => a + s.totalMs, 0) / n);
  const bestTotalMs = Math.min(...solves.map((s) => s.totalMs));

  const getMs = (s: CfopSplitSolve, k: CfopPhaseKey) =>
    k === 'cross' ? s.crossMs : k === 'f2l' ? s.f2lMs : k === 'oll' ? s.ollMs : s.pllMs;

  const phases: CfopPhaseStat[] = CFOP_PHASES.map((meta) => {
    const vals = solves.map((s) => getMs(s, meta.key));
    const avgMs = Math.round(vals.reduce((a, b) => a + b, 0) / n);
    const bestMs = Math.min(...vals);
    const actualPct = avgTotalMs > 0 ? (avgMs / avgTotalMs) * 100 : 0;
    const diffPct = actualPct - meta.idealPct;
    const extraMs = Math.max(0, Math.round(avgMs - (avgTotalMs * meta.idealPct) / 100));
    return { meta, avgMs, bestMs, actualPct, diffPct, extraMs };
  });

  const potentialPbMs = phases.reduce((a, p) => a + p.bestMs, 0);
  const bottleneck = [...phases].sort((a, b) => b.diffPct - a.diffPct)[0] ?? null;

  return {
    count: n,
    avgTotalMs,
    bestTotalMs,
    potentialPbMs,
    phases,
    bottleneck: bottleneck && bottleneck.diffPct > 1.5 ? bottleneck : null,
  };
}
