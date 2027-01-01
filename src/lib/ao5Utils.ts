import { formatMs } from './cubeEngine';

export interface WcaAo5Summary {
  count: number;
  ao5Ms: number | null;
  isDnf: boolean;
  bestIndex: number | null;
  worstIndex: number | null;
  bestSingleMs: number | null;
  /** Best Possible Ao5 (after 4 solves, assuming 5th solve is fastest) */
  bpaMs: number | null;
  bpaDnf: boolean;
  /** Worst Possible Ao5 (after 4 solves, assuming 5th solve is DNF/slowest) */
  wpaMs: number | null;
  wpaDnf: boolean;
}

/**
 * Evaluates a sequence of up to N (5 or 12) solve effective times (null = DNF)
 * following official WCA Regulations 9f8 (trimmed mean: drop 1 best & 1 worst) & 9f9 (max 1 DNF).
 */
export function evaluateWcaAverage(times: (number | null)[], size: 5 | 12 = 5): WcaAo5Summary {
  const slice = times.slice(0, size);
  const count = slice.length;
  const validValues = slice.filter((t): t is number => t !== null);
  const bestSingleMs = validValues.length > 0 ? Math.min(...validValues) : null;
  const middleCount = size - 2;

  let bpaMs: number | null = null;
  let bpaDnf = false;
  let wpaMs: number | null = null;
  let wpaDnf = false;

  // After (size - 1) solves: compute BPA (best possible) & WPA (worst possible)
  if (count === size - 1) {
    const dnfCount = slice.filter((t) => t === null).length;
    const sortedPrev = slice
      .map((t) => (t === null ? Number.MAX_SAFE_INTEGER : t))
      .sort((a, b) => a - b);

    // BPA: final solve is fastest -> drops final (best) & worst of previous -> average of sortedPrev[0..size-3]
    if (dnfCount >= 2) {
      bpaDnf = true;
    } else {
      let sum = 0;
      for (let i = 0; i < middleCount; i++) sum += sortedPrev[i];
      bpaMs = Math.round(sum / middleCount);
    }

    // WPA: final solve is DNF -> drops best of previous & final (DNF) -> average of sortedPrev[1..size-2]
    if (dnfCount >= 1) {
      wpaDnf = true;
    } else {
      let sum = 0;
      for (let i = 1; i <= middleCount; i++) sum += sortedPrev[i];
      wpaMs = Math.round(sum / middleCount);
    }
  }

  if (count < size) {
    return {
      count,
      ao5Ms: null,
      isDnf: false,
      bestIndex: null,
      worstIndex: null,
      bestSingleMs,
      bpaMs,
      bpaDnf,
      wpaMs,
      wpaDnf,
    };
  }

  const indexed = slice.map((val, idx) => ({
    idx,
    val,
    sortVal: val === null ? Number.MAX_SAFE_INTEGER : val,
  }));
  indexed.sort((a, b) => a.sortVal - b.sortVal);

  const bestIndex = indexed[0].idx;
  const worstIndex = indexed[size - 1].idx;
  const dnfCount = slice.filter((t) => t === null).length;

  if (dnfCount > 1) {
    return {
      count: size,
      ao5Ms: null,
      isDnf: true,
      bestIndex,
      worstIndex,
      bestSingleMs,
      bpaMs: null,
      bpaDnf: false,
      wpaMs: null,
      wpaDnf: false,
    };
  }

  let sum = 0;
  for (let i = 1; i <= middleCount; i++) sum += indexed[i].sortVal;
  const ao5Ms = Math.round(sum / middleCount);
  return {
    count: size,
    ao5Ms,
    isDnf: false,
    bestIndex,
    worstIndex,
    bestSingleMs,
    bpaMs: null,
    bpaDnf: false,
    wpaMs: null,
    wpaDnf: false,
  };
}

export function evaluateWcaAo5(times: (number | null)[]): WcaAo5Summary {
  return evaluateWcaAverage(times, 5);
}

export interface WcaAo5MatchResult {
  winner: 'p1' | 'p2' | 'draw';
  reason: 'ao5' | 'best_single' | 'draw';
  p1: WcaAo5Summary;
  p2: WcaAo5Summary;
}

/**
 * Resolves a head-to-head Ao5 or Ao12 match using official WCA rules:
 * 1) Lower valid average wins (any valid average beats DNF).
 * 2) Tie-breaker (WCA 9j/9f): lower Best Single among the solves wins.
 */
export function resolveWcaAverageMatch(
  p1Times: (number | null)[],
  p2Times: (number | null)[],
  size: 5 | 12 = 5
): WcaAo5MatchResult {
  const p1 = evaluateWcaAverage(p1Times, size);
  const p2 = evaluateWcaAverage(p2Times, size);

  if (p1.ao5Ms !== null && (p2.ao5Ms === null || p1.ao5Ms < p2.ao5Ms)) {
    return { winner: 'p1', reason: 'ao5', p1, p2 };
  }
  if (p2.ao5Ms !== null && (p1.ao5Ms === null || p2.ao5Ms < p1.ao5Ms)) {
    return { winner: 'p2', reason: 'ao5', p1, p2 };
  }

  // Tie-breaker: Best Single
  if (p1.bestSingleMs !== null && (p2.bestSingleMs === null || p1.bestSingleMs < p2.bestSingleMs)) {
    return { winner: 'p1', reason: 'best_single', p1, p2 };
  }
  if (p2.bestSingleMs !== null && (p1.bestSingleMs === null || p2.bestSingleMs < p1.bestSingleMs)) {
    return { winner: 'p2', reason: 'best_single', p1, p2 };
  }

  return { winner: 'draw', reason: 'draw', p1, p2 };
}

export function resolveWcaAo5Match(
  p1Times: (number | null)[],
  p2Times: (number | null)[]
): WcaAo5MatchResult {
  return resolveWcaAverageMatch(p1Times, p2Times, 5);
}

export function formatAo5Value(ao5Ms: number | null, isDnf: boolean): string {
  if (isDnf) return 'DNF';
  if (ao5Ms === null) return '--';
  return `${formatMs(ao5Ms)}s`;
}
