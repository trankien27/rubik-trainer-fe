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
 * Evaluates a sequence of up to 5 solve effective times (null = DNF)
 * following official WCA Regulations 9f8 (trimmed mean of 5) & 9f9 (max 1 DNF).
 */
export function evaluateWcaAo5(times: (number | null)[]): WcaAo5Summary {
  const slice = times.slice(0, 5);
  const count = slice.length;
  const validValues = slice.filter((t): t is number => t !== null);
  const bestSingleMs = validValues.length > 0 ? Math.min(...validValues) : null;

  let bpaMs: number | null = null;
  let bpaDnf = false;
  let wpaMs: number | null = null;
  let wpaDnf = false;

  // After 4 solves: compute BPA (best possible Ao5) & WPA (worst possible Ao5)
  if (count === 4) {
    const dnfCount = slice.filter((t) => t === null).length;
    const sorted4 = slice
      .map((t) => (t === null ? Number.MAX_SAFE_INTEGER : t))
      .sort((a, b) => a - b);

    // BPA: 5th solve is faster than or equal to best -> drops 5th (best) & worst of 4 -> average of sorted4[0..2]
    if (dnfCount >= 2) {
      bpaDnf = true;
    } else {
      bpaMs = Math.round((sorted4[0] + sorted4[1] + sorted4[2]) / 3);
    }

    // WPA: 5th solve is DNF -> drops best of 4 & 5th (DNF) -> average of sorted4[1..3]
    if (dnfCount >= 1) {
      wpaDnf = true;
    } else {
      wpaMs = Math.round((sorted4[1] + sorted4[2] + sorted4[3]) / 3);
    }
  }

  if (count < 5) {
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
  const worstIndex = indexed[4].idx;
  const dnfCount = slice.filter((t) => t === null).length;

  if (dnfCount > 1) {
    return {
      count: 5,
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

  const ao5Ms = Math.round((indexed[1].sortVal + indexed[2].sortVal + indexed[3].sortVal) / 3);
  return {
    count: 5,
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

export interface WcaAo5MatchResult {
  winner: 'p1' | 'p2' | 'draw';
  reason: 'ao5' | 'best_single' | 'draw';
  p1: WcaAo5Summary;
  p2: WcaAo5Summary;
}

/**
 * Resolves a 5-solve head-to-head Ao5 match using official WCA rules:
 * 1) Lower valid Ao5 wins (any valid Ao5 beats DNF).
 * 2) Tie-breaker (WCA 9j/9f): lower Best Single among the 5 solves wins.
 */
export function resolveWcaAo5Match(
  p1Times: (number | null)[],
  p2Times: (number | null)[]
): WcaAo5MatchResult {
  const p1 = evaluateWcaAo5(p1Times);
  const p2 = evaluateWcaAo5(p2Times);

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

export function formatAo5Value(ao5Ms: number | null, isDnf: boolean): string {
  if (isDnf) return 'DNF';
  if (ao5Ms === null) return '--';
  return `${formatMs(ao5Ms)}s`;
}
