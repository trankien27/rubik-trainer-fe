import {
  ALL_OLL_CASES,
  ALL_PLL_CASES,
  OLL_BY_ID,
  PLL_BY_ID,
  buildComboSetupScramble,
  buildSingleCaseSetupScramble,
  type CfopCaseWithGroup,
} from './llComboUtils';

export { buildSingleCaseSetupScramble };

export const DAILY_OLL_PLL_STORAGE_KEY = 'rubik_trainer_daily_oll_pll_v1';

export type DailyOllPllStep = 'setup' | 'learn' | 'practice';

export interface DailyOllPllState {
  dateKey: string;
  ollCaseId: string;
  pllCaseId: string;
  /** True when all 57 OLLs are learned -> random review/check mode */
  ollReviewMode: boolean;
  /** True when all 21 PLLs are learned -> random review/check mode */
  pllReviewMode: boolean;
  setupScramble: string;
  timesMs: number[];
  /** Current workflow step: setup -> learn -> practice */
  step: DailyOllPllStep;
  /** Untimed study reps completed for today's OLL in step 2 (Learn) */
  ollLearnReps: number;
  /** Untimed study reps completed for today's PLL in step 2 (Learn) */
  pllLearnReps: number;
}

export function getVietnamDateKey(date = new Date()): string {
  const vnMs = date.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(vnMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function pickCase(
  allCases: CfopCaseWithGroup[],
  learnedIds: Set<string>,
  excludeId?: string
): { caseId: string; reviewMode: boolean } {
  const unlearned = allCases.filter((c) => !learnedIds.has(c.item.id));
  if (unlearned.length > 0) {
    const filtered = excludeId ? unlearned.filter((c) => c.item.id !== excludeId) : unlearned;
    const pool = filtered.length > 0 ? filtered : unlearned;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { caseId: picked.item.id, reviewMode: false };
  }

  // All cases mastered -> random check/review mode
  const filtered = excludeId ? allCases.filter((c) => c.item.id !== excludeId) : allCases;
  const pool = filtered.length > 0 ? filtered : allCases;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return { caseId: picked.item.id, reviewMode: true };
}

function buildSetupForIds(ollCaseId: string, pllCaseId: string): string {
  const ollAlg = OLL_BY_ID[ollCaseId]?.item.algorithm ?? '';
  const pllAlg = PLL_BY_ID[pllCaseId]?.item.algorithm ?? '';
  return buildComboSetupScramble(ollAlg, pllAlg, true);
}

export function generateDailyOllPll(
  dateKey: string,
  learnedIds: Set<string>,
  exclude?: { ollCaseId?: string; pllCaseId?: string },
  initialStep?: DailyOllPllStep
): DailyOllPllState {
  const oll = pickCase(ALL_OLL_CASES, learnedIds, exclude?.ollCaseId);
  const pll = pickCase(ALL_PLL_CASES, learnedIds, exclude?.pllCaseId);
  const defaultStep: DailyOllPllStep =
    initialStep ?? (oll.reviewMode && pll.reviewMode ? 'practice' : 'setup');
  return {
    dateKey,
    ollCaseId: oll.caseId,
    pllCaseId: pll.caseId,
    ollReviewMode: oll.reviewMode,
    pllReviewMode: pll.reviewMode,
    setupScramble: buildSetupForIds(oll.caseId, pll.caseId),
    timesMs: [],
    step: defaultStep,
    ollLearnReps: 0,
    pllLearnReps: 0,
  };
}

export function rerollSingleDailyCase(
  current: DailyOllPllState,
  target: 'oll' | 'pll',
  learnedIds: Set<string>
): DailyOllPllState {
  const nextOll =
    target === 'oll'
      ? pickCase(ALL_OLL_CASES, learnedIds, current.ollCaseId)
      : { caseId: current.ollCaseId, reviewMode: current.ollReviewMode };
  const nextPll =
    target === 'pll'
      ? pickCase(ALL_PLL_CASES, learnedIds, current.pllCaseId)
      : { caseId: current.pllCaseId, reviewMode: current.pllReviewMode };

  return {
    ...current,
    ollCaseId: nextOll.caseId,
    pllCaseId: nextPll.caseId,
    ollReviewMode: nextOll.reviewMode,
    pllReviewMode: nextPll.reviewMode,
    setupScramble: buildSetupForIds(nextOll.caseId, nextPll.caseId),
    timesMs: [],
    ollLearnReps: target === 'oll' ? 0 : current.ollLearnReps,
    pllLearnReps: target === 'pll' ? 0 : current.pllLearnReps,
  };
}

export interface ReconcileResult {
  state: DailyOllPllState;
  changed: boolean;
  ollSwapped: boolean;
  pllSwapped: boolean;
}

export function reconcileDailyOllPll(
  existing: DailyOllPllState | null,
  dateKey: string,
  learnedIds: Set<string>
): ReconcileResult {
  if (!existing || existing.dateKey !== dateKey) {
    return {
      state: generateDailyOllPll(dateKey, learnedIds),
      changed: true,
      ollSwapped: false,
      pllSwapped: false,
    };
  }

  const hasUnlearnedOll = ALL_OLL_CASES.some((c) => !learnedIds.has(c.item.id));
  const hasUnlearnedPll = ALL_PLL_CASES.some((c) => !learnedIds.has(c.item.id));

  let nextOllId = existing.ollCaseId;
  let nextOllReview = existing.ollReviewMode;
  let ollSwapped = false;

  const ollMissing = !OLL_BY_ID[nextOllId];
  const ollNowLearnedWhileUnlearnedExists = hasUnlearnedOll && learnedIds.has(nextOllId);
  const ollShouldEnterReview = !hasUnlearnedOll && !existing.ollReviewMode;
  const ollShouldExitReview = hasUnlearnedOll && existing.ollReviewMode;

  if (ollMissing || ollNowLearnedWhileUnlearnedExists || ollShouldExitReview || ollShouldEnterReview) {
    const picked = pickCase(ALL_OLL_CASES, learnedIds, nextOllId);
    nextOllId = picked.caseId;
    nextOllReview = picked.reviewMode;
    ollSwapped = true;
  }

  let nextPllId = existing.pllCaseId;
  let nextPllReview = existing.pllReviewMode;
  let pllSwapped = false;

  const pllMissing = !PLL_BY_ID[nextPllId];
  const pllNowLearnedWhileUnlearnedExists = hasUnlearnedPll && learnedIds.has(nextPllId);
  const pllShouldEnterReview = !hasUnlearnedPll && !existing.pllReviewMode;
  const pllShouldExitReview = hasUnlearnedPll && existing.pllReviewMode;

  if (pllMissing || pllNowLearnedWhileUnlearnedExists || pllShouldExitReview || pllShouldEnterReview) {
    const picked = pickCase(ALL_PLL_CASES, learnedIds, nextPllId);
    nextPllId = picked.caseId;
    nextPllReview = picked.reviewMode;
    pllSwapped = true;
  }

  if (!ollSwapped && !pllSwapped) {
    return {
      state: existing,
      changed: false,
      ollSwapped: false,
      pllSwapped: false,
    };
  }

  const nextStep: DailyOllPllStep =
    nextOllReview && nextPllReview
      ? 'practice'
      : existing.step === 'practice'
        ? 'learn'
        : existing.step;

  return {
    state: {
      dateKey,
      ollCaseId: nextOllId,
      pllCaseId: nextPllId,
      ollReviewMode: nextOllReview,
      pllReviewMode: nextPllReview,
      setupScramble: buildSetupForIds(nextOllId, nextPllId),
      timesMs: [],
      step: nextStep,
      ollLearnReps: ollSwapped ? 0 : existing.ollLearnReps,
      pllLearnReps: pllSwapped ? 0 : existing.pllLearnReps,
    },
    changed: true,
    ollSwapped,
    pllSwapped,
  };
}

export function loadDailyOllPllState(): DailyOllPllState | null {
  try {
    const raw = localStorage.getItem(DAILY_OLL_PLL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyOllPllState>;
    if (!parsed || typeof parsed.dateKey !== 'string' || !parsed.ollCaseId || !parsed.pllCaseId) {
      return null;
    }
    const ollReviewMode = Boolean(parsed.ollReviewMode);
    const pllReviewMode = Boolean(parsed.pllReviewMode);
    const validStep: DailyOllPllStep =
      parsed.step === 'setup' || parsed.step === 'learn' || parsed.step === 'practice'
        ? parsed.step
        : ollReviewMode && pllReviewMode
          ? 'practice'
          : 'setup';
    return {
      dateKey: parsed.dateKey,
      ollCaseId: parsed.ollCaseId,
      pllCaseId: parsed.pllCaseId,
      ollReviewMode,
      pllReviewMode,
      setupScramble: typeof parsed.setupScramble === 'string' ? parsed.setupScramble : buildSetupForIds(parsed.ollCaseId, parsed.pllCaseId),
      timesMs: Array.isArray(parsed.timesMs) ? parsed.timesMs : [],
      step: validStep,
      ollLearnReps: typeof parsed.ollLearnReps === 'number' && parsed.ollLearnReps >= 0 ? parsed.ollLearnReps : 0,
      pllLearnReps: typeof parsed.pllLearnReps === 'number' && parsed.pllLearnReps >= 0 ? parsed.pllLearnReps : 0,
    };
  } catch {
    return null;
  }
}

export function saveDailyOllPllState(state: DailyOllPllState): void {
  try {
    localStorage.setItem(DAILY_OLL_PLL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}
