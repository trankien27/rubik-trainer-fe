import type { SolvePenalty } from '../types/api';

export type SoloBotId = 'sub25' | 'sub20' | 'sub15';
export type BotMatchFormat = 'FIRST_TO_5' | 'BO5' | 'AO5' | 'AO12';
export type BotPhase = 'SCRAMBLING' | 'INSPECTING' | 'SOLVING' | 'REVIEWING' | 'DONE';

export interface SoloBotProfile {
  id: SoloBotId;
  name: string;
  tierLabel: string;
  tagline: string;
  targetMs: number;
  minMs: number;
  maxMs: number;
  baseCv: number;
  rightTailRatio: number;
  lockupChance: number;
  lockupRange: [number, number];
  luckyChance: number;
  luckyRange: [number, number];
  plus2Chance: number;
  dnfChance: number;
  warmUpBias: number;
  pressureJitter: number;
  scrambleRangeMs: [number, number];
  inspectRangeMs: [number, number];
  accentColor: string;
}

export interface BotRoundContext {
  roundNumber: number;
  format: BotMatchFormat;
  botScore: number;
  playerScore: number;
  /** Positive = bot win streak, negative = bot loss streak */
  botStreak: number;
}

export interface BotRoundPlan {
  scrambleMs: number;
  inspectMs: number;
  rawMs: number;
  penalty: SolvePenalty;
  effectiveMs: number | null;
  reviewMs: number;
  eventNote: string | null;
  reaction: string | null;
}

export const SOLO_BOT_PROFILES: SoloBotProfile[] = [
  {
    id: 'sub25',
    name: 'Minh Quân',
    tierLabel: 'Sub-25',
    tagline: 'Dao động khá rộng, hay khựng tìm F2L và dễ hơi khớp đầu trận.',
    targetMs: 23600,
    minMs: 16800,
    maxMs: 36000,
    baseCv: 0.115,
    rightTailRatio: 0.055,
    lockupChance: 0.16,
    lockupRange: [0.16, 0.36],
    luckyChance: 0.06,
    luckyRange: [0.13, 0.22],
    plus2Chance: 0.035,
    dnfChance: 0.012,
    warmUpBias: 0.045,
    pressureJitter: 0.06,
    scrambleRangeMs: [5200, 9000],
    inspectRangeMs: [6000, 13200],
    accentColor: '#16a34a',
  },
  {
    id: 'sub20',
    name: 'Gia Huy',
    tierLabel: 'Sub-20',
    tagline: 'Cân bằng, có chuỗi vào tay tốt nhưng vẫn dính lockup & +2 khi vội.',
    targetMs: 18800,
    minMs: 13200,
    maxMs: 29000,
    baseCv: 0.095,
    rightTailRatio: 0.045,
    lockupChance: 0.135,
    lockupRange: [0.14, 0.30],
    luckyChance: 0.065,
    luckyRange: [0.12, 0.21],
    plus2Chance: 0.03,
    dnfChance: 0.01,
    warmUpBias: 0.035,
    pressureJitter: 0.045,
    scrambleRangeMs: [4200, 7600],
    inspectRangeMs: [5500, 12400],
    accentColor: '#2563eb',
  },
  {
    id: 'sub15',
    name: 'Hoàng Nam',
    tierLabel: 'Sub-15',
    tagline: 'Nhịp tay sắc và ổn định hơn, nhìn Cross nhanh nhưng vẫn có ván lỗi.',
    targetMs: 14100,
    minMs: 10200,
    maxMs: 22500,
    baseCv: 0.08,
    rightTailRatio: 0.035,
    lockupChance: 0.11,
    lockupRange: [0.12, 0.26],
    luckyChance: 0.07,
    luckyRange: [0.11, 0.20],
    plus2Chance: 0.025,
    dnfChance: 0.008,
    warmUpBias: 0.025,
    pressureJitter: 0.035,
    scrambleRangeMs: [3400, 6200],
    inspectRangeMs: [5000, 11400],
    accentColor: '#ea580c',
  },
];

export function getSoloBotProfile(id: SoloBotId): SoloBotProfile {
  return SOLO_BOT_PROFILES.find((b) => b.id === id) ?? SOLO_BOT_PROFILES[1];
}

function randUniform(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Standard normal N(0, 1) via Box-Muller */
function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/** Exponential(mean) for realistic right-skewed human reaction / lookahead pauses */
function randExponential(mean: number): number {
  let u = 0;
  while (u === 0) u = Math.random();
  return -Math.log(u) * mean;
}

function isPressureRound(ctx: BotRoundContext): boolean {
  if (ctx.format === 'FIRST_TO_5') {
    return ctx.botScore >= 4 || ctx.playerScore >= 4;
  }
  if (ctx.format === 'BO5') {
    return ctx.botScore >= 2 || ctx.playerScore >= 2;
  }
  if (ctx.format === 'AO12') {
    return ctx.roundNumber >= 10;
  }
  // AO5
  return ctx.roundNumber >= 4;
}

export function generateBotRoundPlan(
  bot: SoloBotProfile,
  ctx: BotRoundContext
): BotRoundPlan {
  const pressure = isPressureRound(ctx);

  // 1. Psychological modifiers
  const warmUpFactor =
    ctx.roundNumber === 1
      ? 1 + bot.warmUpBias
      : ctx.roundNumber === 2
        ? 1 + bot.warmUpBias * 0.45
        : 1;

  // Winning streak: slightly sharper & tighter; losing streak: slightly wider variance
  const momentumMeanShift =
    ctx.botStreak >= 2 ? -0.022 : ctx.botStreak <= -2 ? 0.018 : 0;

  const cv =
    bot.baseCv *
    (ctx.botStreak >= 2 ? 0.88 : ctx.botStreak <= -2 ? 1.15 : 1) *
    (pressure ? 1 + bot.pressureJitter * 4 : 1);

  // 2. Ex-Gaussian base time (Gaussian core + exponential right tail)
  const centerMs = bot.targetMs * warmUpFactor * (1 + momentumMeanShift);
  const gaussianPart = centerMs * (1 + randNormal() * cv);
  const tailPart = randExponential(bot.targetMs * bot.rightTailRatio) * 0.65;
  let rawMs = gaussianPart + tailPart - bot.targetMs * bot.rightTailRatio * 0.45;

  let eventNote: string | null = null;
  let reaction: string | null = null;

  // 3. Discrete human events: Lockup vs Lucky skip
  const eventRoll = Math.random();
  const effectiveLockupChance = bot.lockupChance + (pressure ? 0.035 : 0);

  if (eventRoll < effectiveLockupChance) {
    const bump = randUniform(bot.lockupRange[0], bot.lockupRange[1]);
    rawMs *= 1 + bump;
    eventNote = 'Khựng tay / Pause F2L';
    if (Math.random() < 0.25) reaction = '😅 Khựng F2L mất rồi';
  } else if (eventRoll < effectiveLockupChance + bot.luckyChance) {
    const drop = randUniform(bot.luckyRange[0], bot.luckyRange[1]);
    rawMs *= 1 - drop;
    eventNote = 'Vào tay / Skip đẹp';
    if (Math.random() < 0.35) reaction = '🔥 Ván này mượt quá!';
  }

  rawMs = Math.round(Math.max(bot.minMs, Math.min(bot.maxMs, rawMs)));

  // 4. Scramble & Inspection pacing (with tiny chance of >15s inspection +2)
  const scrambleMs = Math.round(
    randUniform(bot.scrambleRangeMs[0], bot.scrambleRangeMs[1])
  );
  let inspectMs = Math.round(
    randUniform(bot.inspectRangeMs[0], bot.inspectRangeMs[1])
  );
  let penalty: SolvePenalty = 'OK';

  const inspectionOverRoll = Math.random();
  if (inspectionOverRoll < 0.012) {
    inspectMs = Math.round(randUniform(15200, 16500));
    penalty = 'PLUS2';
    eventNote = 'Quá 15s xem đề (+2)';
  }

  // 5. Solve-end WCA penalties (+2 / DNF)
  if (penalty === 'OK') {
    const penRoll = Math.random();
    const dnfProb = bot.dnfChance + (pressure ? 0.005 : 0);
    const plus2Prob = bot.plus2Chance + (pressure ? 0.018 : 0);

    if (penRoll < dnfProb) {
      penalty = 'DNF';
      eventNote = 'DNF (Pop / sai bước cuối)';
      reaction = Math.random() < 0.7 ? '💀 DNF rồi!' : 'Toang bước cuối 😭';
    } else if (penRoll < dnfProb + plus2Prob) {
      penalty = 'PLUS2';
      eventNote = 'Lệch mặt (+2)';
      if (Math.random() < 0.45) reaction = '😬 Dính +2 rồi!';
    }
  }

  const effectiveMs =
    penalty === 'DNF' ? null : penalty === 'PLUS2' ? rawMs + 2000 : rawMs;

  const reviewMs = Math.round(randUniform(900, 2100));

  return {
    scrambleMs,
    inspectMs,
    rawMs,
    penalty,
    effectiveMs,
    reviewMs,
    eventNote,
    reaction,
  };
}
