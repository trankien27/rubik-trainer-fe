import { CFOP_HANDBOOK, type CfopCase } from '../data/cfopHandbook';
import type { LlComboSolveDto } from '../types/api';

export interface CfopCaseWithGroup {
  item: CfopCase;
  groupTitle: string;
}

export const ALL_OLL_CASES: CfopCaseWithGroup[] = CFOP_HANDBOOK.oll.flatMap((g) =>
  g.cases.map((item) => ({ item, groupTitle: g.title }))
);

export const ALL_PLL_CASES: CfopCaseWithGroup[] = CFOP_HANDBOOK.pll.flatMap((g) =>
  g.cases.map((item) => ({ item, groupTitle: g.title }))
);

export const OLL_BY_ID: Record<string, CfopCaseWithGroup> = Object.fromEntries(
  ALL_OLL_CASES.map((entry) => [entry.item.id, entry])
);

export const PLL_BY_ID: Record<string, CfopCaseWithGroup> = Object.fromEntries(
  ALL_PLL_CASES.map((entry) => [entry.item.id, entry])
);

const AUF_CHOICES = ['', 'U', "U'", 'U2'] as const;

interface MoveToken {
  base: string;
  turns: number; // 1 = CW, 2 = 180, 3 = CCW
}

function parseMoveTokens(raw: string): MoveToken[] {
  const parts = raw
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const out: MoveToken[] = [];
  for (const rawTok of parts) {
    const tok = rawTok.replace(/^([XYZ])/, (m) => m.toLowerCase());
    const match = tok.match(/^([RLUDFBrludfbMESxyz])(2'?|'|2)?$/);
    if (!match) continue;
    const base = match[1];
    const mod = match[2] ?? '';
    const turns = mod === '2' || mod === "2'" ? 2 : mod === "'" ? 3 : 1;
    out.push({ base, turns });
  }
  return out;
}

function invertTokens(tokens: MoveToken[]): MoveToken[] {
  const out: MoveToken[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    out.push({ base: t.base, turns: (4 - t.turns) % 4 });
  }
  return out;
}

function simplifyTokens(tokens: MoveToken[]): MoveToken[] {
  const stack: MoveToken[] = [];
  for (const t of tokens) {
    if (t.turns === 0) continue;
    const top = stack[stack.length - 1];
    if (top && top.base === t.base) {
      const merged = (top.turns + t.turns) % 4;
      if (merged === 0) stack.pop();
      else top.turns = merged;
    } else {
      stack.push({ ...t });
    }
  }
  return stack;
}

function formatTokens(tokens: MoveToken[]): string {
  return tokens
    .map((t) => (t.turns === 2 ? `${t.base}2` : t.turns === 3 ? `${t.base}'` : t.base))
    .join(' ');
}

function pickRandomAuf(enabled: boolean): MoveToken[] {
  if (!enabled) return [];
  const auf = AUF_CHOICES[Math.floor(Math.random() * AUF_CHOICES.length)];
  return auf ? parseMoveTokens(auf) : [];
}

/**
 * Generates an exact Setup Scramble for a SINGLE algorithm from a Solved cube so that:
 * Solved --(Setup)--> Target Case State --(Algorithm)--> Solved.
 */
export function buildSingleCaseSetupScramble(algorithm: string): string {
  return formatTokens(simplifyTokens(invertTokens(parseMoveTokens(algorithm))));
}

/**
 * Generates an exact mathematical Setup Scramble from a Solved cube so that:
 * Solved --(Setup)--> Target LL State --(OLL + AUF + PLL + AUF)--> Solved.
 */
export function buildComboSetupScramble(
  ollAlgorithm: string,
  pllAlgorithm: string,
  randomAuf = true
): string {
  const seq: MoveToken[] = [
    ...pickRandomAuf(randomAuf),
    ...invertTokens(parseMoveTokens(pllAlgorithm)),
    ...pickRandomAuf(randomAuf),
    ...invertTokens(parseMoveTokens(ollAlgorithm)),
    ...pickRandomAuf(randomAuf),
  ];
  return formatTokens(simplifyTokens(seq));
}

export interface ComboStatRow {
  key: string;
  ollCaseId: string;
  pllCaseId: string;
  ollLabel: string;
  pllLabel: string;
  ollImage: string;
  pllImage: string;
  solveCount: number;
  validCount: number;
  dnfCount: number;
  meanMs: number | null;
  bestMs: number | null;
  worstMs: number | null;
  avgInspectionMs: number | null;
  lastEffectiveMs: number | null;
  /** Positive = getting faster (older mean - recent mean), Negative = getting slower */
  improvementMs: number | null;
  /** Primary bottleneck hint */
  diagnosis: 'recognition' | 'execution' | 'ok';
}

export interface SingleCaseRollup {
  caseId: string;
  label: string;
  image: string;
  solveCount: number;
  meanMs: number;
  avgInspectionMs: number | null;
}

export interface LlComboAnalytics {
  totalSolves: number;
  uniqueCombos: number;
  overallMeanMs: number | null;
  overallAvgInspectionMs: number | null;
  comboRows: ComboStatRow[]; // Sorted slowest first
  slowestOlls: SingleCaseRollup[];
  slowestPlls: SingleCaseRollup[];
}

export function computeLlComboAnalytics(solvesDesc: LlComboSolveDto[]): LlComboAnalytics {
  const validAll = solvesDesc
    .map((s) => s.effectiveMs)
    .filter((x): x is number => x !== null);
  const inspAll = solvesDesc
    .map((s) => s.inspectionMs)
    .filter((x): x is number => x !== null && x > 0);

  const overallMeanMs = validAll.length
    ? Math.round(validAll.reduce((a, b) => a + b, 0) / validAll.length)
    : null;
  const overallAvgInspectionMs = inspAll.length
    ? Math.round(inspAll.reduce((a, b) => a + b, 0) / inspAll.length)
    : null;

  const grouped = new Map<string, LlComboSolveDto[]>();
  const ollMap = new Map<string, LlComboSolveDto[]>();
  const pllMap = new Map<string, LlComboSolveDto[]>();

  for (const s of solvesDesc) {
    const key = `${s.ollCaseId}__${s.pllCaseId}`;
    const arr = grouped.get(key);
    if (arr) arr.push(s);
    else grouped.set(key, [s]);

    const oArr = ollMap.get(s.ollCaseId);
    if (oArr) oArr.push(s);
    else ollMap.set(s.ollCaseId, [s]);

    const pArr = pllMap.get(s.pllCaseId);
    if (pArr) pArr.push(s);
    else pllMap.set(s.pllCaseId, [s]);
  }

  const comboRows: ComboStatRow[] = [];
  for (const [key, listDesc] of grouped.entries()) {
    const first = listDesc[0];
    const ollMeta = OLL_BY_ID[first.ollCaseId]?.item;
    const pllMeta = PLL_BY_ID[first.pllCaseId]?.item;

    const valid = listDesc
      .map((s) => s.effectiveMs)
      .filter((x): x is number => x !== null);
    const insps = listDesc
      .map((s) => s.inspectionMs)
      .filter((x): x is number => x !== null && x > 0);

    const meanMs = valid.length
      ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)
      : null;
    const avgInspectionMs = insps.length
      ? Math.round(insps.reduce((a, b) => a + b, 0) / insps.length)
      : null;

    // Trend: compare older half vs recent half (listDesc is newest-first)
    let improvementMs: number | null = null;
    if (valid.length >= 4) {
      const mid = Math.floor(valid.length / 2);
      const recentAvg = valid.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const olderAvg = valid.slice(mid).reduce((a, b) => a + b, 0) / (valid.length - mid);
      improvementMs = Math.round(olderAvg - recentAvg);
    }

    let diagnosis: 'recognition' | 'execution' | 'ok' = 'ok';
    if (
      avgInspectionMs !== null &&
      overallAvgInspectionMs !== null &&
      avgInspectionMs > overallAvgInspectionMs * 1.25 &&
      avgInspectionMs > 1800
    ) {
      diagnosis = 'recognition';
    } else if (meanMs !== null && overallMeanMs !== null && meanMs > overallMeanMs * 1.15) {
      diagnosis = 'execution';
    }

    comboRows.push({
      key,
      ollCaseId: first.ollCaseId,
      pllCaseId: first.pllCaseId,
      ollLabel: ollMeta?.label ?? first.ollCaseId,
      pllLabel: pllMeta?.label ?? first.pllCaseId,
      ollImage: ollMeta?.image ?? '',
      pllImage: pllMeta?.image ?? '',
      solveCount: listDesc.length,
      validCount: valid.length,
      dnfCount: listDesc.filter((s) => s.penalty === 'DNF').length,
      meanMs,
      bestMs: valid.length ? Math.min(...valid) : null,
      worstMs: valid.length ? Math.max(...valid) : null,
      avgInspectionMs,
      lastEffectiveMs: first.effectiveMs,
      improvementMs,
      diagnosis,
    });
  }

  // Sort slowest first (DNF-only combos or highest meanMs at top)
  comboRows.sort((a, b) => (b.meanMs ?? Number.MAX_SAFE_INTEGER) - (a.meanMs ?? Number.MAX_SAFE_INTEGER));

  function buildRollup(
    map: Map<string, LlComboSolveDto[]>,
    lookup: Record<string, CfopCaseWithGroup>
  ): SingleCaseRollup[] {
    const out: SingleCaseRollup[] = [];
    for (const [caseId, list] of map.entries()) {
      const valid = list.map((s) => s.effectiveMs).filter((x): x is number => x !== null);
      if (valid.length === 0) continue;
      const insps = list
        .map((s) => s.inspectionMs)
        .filter((x): x is number => x !== null && x > 0);
      const meta = lookup[caseId]?.item;
      out.push({
        caseId,
        label: meta?.label ?? caseId,
        image: meta?.image ?? '',
        solveCount: list.length,
        meanMs: Math.round(valid.reduce((a, b) => a + b, 0) / valid.length),
        avgInspectionMs: insps.length
          ? Math.round(insps.reduce((a, b) => a + b, 0) / insps.length)
          : null,
      });
    }
    out.sort((a, b) => b.meanMs - a.meanMs);
    return out;
  }

  return {
    totalSolves: solvesDesc.length,
    uniqueCombos: comboRows.length,
    overallMeanMs,
    overallAvgInspectionMs,
    comboRows,
    slowestOlls: buildRollup(ollMap, OLL_BY_ID).slice(0, 5),
    slowestPlls: buildRollup(pllMap, PLL_BY_ID).slice(0, 5),
  };
}
