import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  FastForward,
  LogOut,
  RotateCcw,
  Swords,
  Trophy,
} from 'lucide-react';
import { CubeNet2D } from './CubeNet2D';
import { useWcaTimer } from '../hooks/useWcaTimer';
import { api } from '../lib/api';
import { evaluateWcaAverage, formatAo5Value, resolveWcaAverageMatch } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay, generateScramble3x3 } from '../lib/cubeEngine';
import {
  generateBotRoundPlan,
  getSoloBotProfile,
  SOLO_BOT_PROFILES,
  type BotMatchFormat,
  type BotPhase,
  type BotRoundPlan,
  type SoloBotId,
} from '../lib/soloBotEngine';
import type { SolvePenalty, UserDto } from '../types/api';

interface BotSoloViewProps {
  user: UserDto | null;
}

interface BotMatchRound {
  roundNumber: number;
  scramble: string;
  playerRawMs: number;
  playerPenalty: SolvePenalty;
  playerEffectiveMs: number | null;
  botRawMs: number;
  botPenalty: SolvePenalty;
  botEffectiveMs: number | null;
  botEventNote: string | null;
  winner: 'player' | 'bot' | 'draw';
}

const BOT_SESSION_NAME = 'Solo vs Bot';

function calcEffectiveMs(rawMs: number, penalty: SolvePenalty): number | null {
  if (penalty === 'DNF') return null;
  return penalty === 'PLUS2' ? rawMs + 2000 : rawMs;
}

function phaseLabel(phase: BotPhase): string {
  switch (phase) {
    case 'SCRAMBLING':
      return 'Đang tráo cube...';
    case 'INSPECTING':
      return 'Đang xem đề (15s)...';
    case 'SOLVING':
      return 'Đang giải...';
    case 'REVIEWING':
      return 'Đang kiểm tra kết quả...';
    case 'DONE':
      return 'Đã xong ✓';
  }
}

export function BotSoloView({ user }: BotSoloViewProps) {
  const [selectedBotId, setSelectedBotId] = useState<SoloBotId>('sub20');
  const [format, setFormat] = useState<BotMatchFormat>('BO5');
  const [recordToSolves, setRecordToSolves] = useState(true);

  const [inMatch, setInMatch] = useState(false);
  const [finished, setFinished] = useState(false);
  const [matchWinner, setMatchWinner] = useState<'player' | 'bot' | 'draw' | null>(null);

  const [roundNumber, setRoundNumber] = useState(1);
  const [scramble, setScramble] = useState(() => generateScramble3x3());
  const [playerScore, setPlayerScore] = useState(0);
  const [botScore, setBotScore] = useState(0);
  const [botStreak, setBotStreak] = useState(0);
  const [rounds, setRounds] = useState<BotMatchRound[]>([]);

  const [draftSolve, setDraftSolve] = useState<{
    rawMs: number;
    penalty: SolvePenalty;
  } | null>(null);
  const [playerSubmitted, setPlayerSubmitted] = useState<{
    rawMs: number;
    penalty: SolvePenalty;
    effectiveMs: number | null;
  } | null>(null);

  const [botPhase, setBotPhase] = useState<BotPhase>('SCRAMBLING');
  const [botPlan, setBotPlan] = useState<BotRoundPlan | null>(null);
  const [botReaction, setBotReaction] = useState<string | null>(null);
  const [lastRoundSummary, setLastRoundSummary] = useState<BotMatchRound | null>(null);

  const botTimersRef = useRef<number[]>([]);
  const botSessionIdRef = useRef<string | null>(null);
  const botProfile = useMemo(() => getSoloBotProfile(selectedBotId), [selectedBotId]);

  const clearBotTimers = useCallback(() => {
    for (const id of botTimersRef.current) {
      window.clearTimeout(id);
    }
    botTimersRef.current = [];
  }, []);

  const ensureBotSessionId = useCallback(async (): Promise<string | null> => {
    if (!user || !recordToSolves) return null;
    if (botSessionIdRef.current) return botSessionIdRef.current;
    try {
      const sessions = await api.getSessions();
      const existing = sessions.find(
        (s) => s.eventType === '333' && s.name === BOT_SESSION_NAME
      );
      if (existing) {
        botSessionIdRef.current = existing.id;
        return existing.id;
      }
      const created = await api.createSession(BOT_SESSION_NAME, '333');
      botSessionIdRef.current = created.id;
      return created.id;
    } catch {
      return null;
    }
  }, [user, recordToSolves]);

  const persistPlayerSolve = useCallback(
    async (rawMs: number, penalty: SolvePenalty, roundScramble: string, rNum: number) => {
      if (!user || !recordToSolves) return;
      const sessionId = await ensureBotSessionId();
      if (!sessionId) return;
      try {
        await api.createSolve({
          sessionId,
          rawMs: Math.max(1, rawMs),
          penalty,
          scramble: roundScramble,
          comment: `Solo vs Bot (${botProfile.tierLabel} · ${botProfile.name}) · Ván #${rNum}`,
        });
      } catch {
        // Keep practice flow smooth if network fails
      }
    },
    [user, recordToSolves, ensureBotSessionId, botProfile.tierLabel, botProfile.name]
  );

  const startBotForRound = useCallback(
    (
      nextRound: number,
      nextPlayerScore: number,
      nextBotScore: number,
      nextBotStreak: number,
      activeFormat: BotMatchFormat,
      botId: SoloBotId
    ) => {
      clearBotTimers();
      const profile = getSoloBotProfile(botId);
      const plan = generateBotRoundPlan(profile, {
        roundNumber: nextRound,
        format: activeFormat,
        botScore: nextBotScore,
        playerScore: nextPlayerScore,
        botStreak: nextBotStreak,
      });
      setBotPlan(plan);
      setBotPhase('SCRAMBLING');

      const t1 = window.setTimeout(() => {
        setBotPhase('INSPECTING');
      }, plan.scrambleMs);

      const t2 = window.setTimeout(() => {
        setBotPhase('SOLVING');
      }, plan.scrambleMs + plan.inspectMs);

      const t3 = window.setTimeout(() => {
        setBotPhase('REVIEWING');
      }, plan.scrambleMs + plan.inspectMs + plan.rawMs);

      const t4 = window.setTimeout(() => {
        setBotPhase('DONE');
        if (plan.reaction) {
          setBotReaction(plan.reaction);
          const tReact = window.setTimeout(() => {
            setBotReaction((cur) => (cur === plan.reaction ? null : cur));
          }, 3200);
          botTimersRef.current.push(tReact);
        }
      }, plan.scrambleMs + plan.inspectMs + plan.rawMs + plan.reviewMs);

      botTimersRef.current.push(t1, t2, t3, t4);
    },
    [clearBotTimers]
  );

  useEffect(() => clearBotTimers, [clearBotTimers]);

  const handleStartMatch = () => {
    const firstScramble = generateScramble3x3();
    setInMatch(true);
    setFinished(false);
    setMatchWinner(null);
    setRoundNumber(1);
    setScramble(firstScramble);
    setPlayerScore(0);
    setBotScore(0);
    setBotStreak(0);
    setRounds([]);
    setDraftSolve(null);
    setPlayerSubmitted(null);
    setLastRoundSummary(null);
    setBotReaction(null);
    startBotForRound(1, 0, 0, 0, format, selectedBotId);
  };

  const handleExitMatch = () => {
    clearBotTimers();
    setInMatch(false);
    setFinished(false);
    setDraftSolve(null);
    setPlayerSubmitted(null);
    setBotPlan(null);
  };

  const handleFastForwardBot = () => {
    if (!botPlan || botPhase === 'DONE') return;
    clearBotTimers();
    setBotPhase('DONE');
    if (botPlan.reaction) {
      setBotReaction(botPlan.reaction);
      window.setTimeout(() => {
        setBotReaction((cur) => (cur === botPlan.reaction ? null : cur));
      }, 2800);
    }
  };

  // Resolve round once both playerSubmitted and botPhase === 'DONE'
  useEffect(() => {
    if (!inMatch || finished || !playerSubmitted || botPhase !== 'DONE' || !botPlan) return;

    const pEff = playerSubmitted.effectiveMs;
    const bEff = botPlan.effectiveMs;
    let winner: 'player' | 'bot' | 'draw' = 'draw';
    if (pEff !== null && (bEff === null || pEff < bEff)) winner = 'player';
    else if (bEff !== null && (pEff === null || bEff < pEff)) winner = 'bot';

    const nextPlayerScore = playerScore + (winner === 'player' ? 1 : 0);
    const nextBotScore = botScore + (winner === 'bot' ? 1 : 0);
    const nextBotStreak =
      winner === 'bot'
        ? Math.max(1, botStreak + 1)
        : winner === 'player'
          ? Math.min(-1, botStreak - 1)
          : 0;

    const record: BotMatchRound = {
      roundNumber,
      scramble,
      playerRawMs: playerSubmitted.rawMs,
      playerPenalty: playerSubmitted.penalty,
      playerEffectiveMs: pEff,
      botRawMs: botPlan.rawMs,
      botPenalty: botPlan.penalty,
      botEffectiveMs: bEff,
      botEventNote: botPlan.eventNote,
      winner,
    };

    const nextRounds = [...rounds, record];
    setRounds(nextRounds);
    setPlayerScore(nextPlayerScore);
    setBotScore(nextBotScore);
    setBotStreak(nextBotStreak);
    setLastRoundSummary(record);
    setPlayerSubmitted(null);
    setDraftSolve(null);

    let isDone = false;
    let overallWinner: 'player' | 'bot' | 'draw' | null = null;

    if (format === 'FIRST_TO_5' && (nextPlayerScore >= 5 || nextBotScore >= 5)) {
      isDone = true;
      overallWinner = nextPlayerScore >= 5 ? 'player' : 'bot';
    } else if (format === 'BO5' && (nextPlayerScore >= 3 || nextBotScore >= 3)) {
      isDone = true;
      overallWinner = nextPlayerScore >= 3 ? 'player' : 'bot';
    } else if ((format === 'AO5' && nextRounds.length >= 5) || (format === 'AO12' && nextRounds.length >= 12)) {
      isDone = true;
      const aoRes = resolveWcaAverageMatch(
        nextRounds.map((r) => r.playerEffectiveMs),
        nextRounds.map((r) => r.botEffectiveMs),
        format === 'AO12' ? 12 : 5
      );
      overallWinner =
        aoRes.winner === 'p1' ? 'player' : aoRes.winner === 'p2' ? 'bot' : 'draw';
    }

    if (isDone) {
      clearBotTimers();
      setFinished(true);
      setMatchWinner(overallWinner);
      setBotReaction(overallWinner === 'player' ? '👏 GG! Bạn đánh tốt quá!' : '🔥 GG! Làm ván nữa không?');
    } else {
      const nextR = roundNumber + 1;
      setRoundNumber(nextR);
      setScramble(generateScramble3x3());
      startBotForRound(nextR, nextPlayerScore, nextBotScore, nextBotStreak, format, selectedBotId);
    }
  }, [
    inMatch,
    finished,
    playerSubmitted,
    botPhase,
    botPlan,
    playerScore,
    botScore,
    botStreak,
    roundNumber,
    scramble,
    rounds,
    format,
    selectedBotId,
    clearBotTimers,
    startBotForRound,
  ]);

  const confirmPlayerSolve = useCallback(
    (rawMs: number, penalty: SolvePenalty) => {
      const effectiveMs = calcEffectiveMs(rawMs, penalty);
      setPlayerSubmitted({ rawMs, penalty, effectiveMs });
      setDraftSolve(null);
      void persistPlayerSolve(rawMs, penalty, scramble, roundNumber);
    },
    [persistPlayerSolve, scramble, roundNumber]
  );

  const canTimerRun = inMatch && !finished && !draftSolve && !playerSubmitted;

  const { phase, elapsedMs, inspectionLeft, handlePressDown, handlePressUp } = useWcaTimer({
    inspectionEnabled: true,
    soundEnabled: true,
    disabled: !canTimerRun,
    onFinish: (rawMs, penalty) => {
      if (!inMatch || finished) return;
      confirmPlayerSolve(rawMs, penalty);
    },
  });

  const updateSubmittedPenalty = useCallback((nextPenalty: SolvePenalty) => {
    setPlayerSubmitted((cur) => {
      if (!cur) return null;
      return {
        ...cur,
        penalty: nextPenalty,
        effectiveMs: calcEffectiveMs(cur.rawMs, nextPenalty),
      };
    });
  }, []);

  // Keyboard shortcuts to adjust penalty on submitted solve (2 = +2, D = DNF, O = OK)
  useEffect(() => {
    if (!playerSubmitted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === '2' && playerSubmitted.rawMs > 0) {
        e.preventDefault();
        updateSubmittedPenalty(playerSubmitted.penalty === 'PLUS2' ? 'OK' : 'PLUS2');
      } else if ((e.key === 'd' || e.key === 'D') && playerSubmitted.rawMs > 0) {
        e.preventDefault();
        updateSubmittedPenalty(playerSubmitted.penalty === 'DNF' ? 'OK' : 'DNF');
      } else if ((e.key === 'o' || e.key === 'O') && playerSubmitted.rawMs > 0) {
        e.preventDefault();
        updateSubmittedPenalty('OK');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playerSubmitted, updateSubmittedPenalty]);

  const isAvgFormat = format === 'AO5' || format === 'AO12';
  const avgTargetCount: 5 | 12 = format === 'AO12' ? 12 : 5;
  const avgLabel = format === 'AO12' ? 'Ao12' : 'Ao5';

  const playerAo5 = useMemo(
    () => (isAvgFormat ? evaluateWcaAverage(rounds.map((r) => r.playerEffectiveMs), avgTargetCount) : null),
    [isAvgFormat, rounds, avgTargetCount]
  );
  const botAo5 = useMemo(
    () => (isAvgFormat ? evaluateWcaAverage(rounds.map((r) => r.botEffectiveMs), avgTargetCount) : null),
    [isAvgFormat, rounds, avgTargetCount]
  );

  const isSolvingFocus = phase === 'RUNNING' || phase === 'INSPECTING';

  // === LOBBY ===
  if (!inMatch) {
    return (
      <div className="neo-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
            >
              <Bot className="w-5 h-5" style={{ color: 'var(--rt-text)' }} />
            </div>
            <div>
              <h2 className="text-base font-extrabold" style={{ color: 'var(--rt-text)' }}>
                Solo Luyện Tập Với Bot
              </h2>
              <p className="text-xs" style={{ color: 'var(--rt-text-muted)' }}>
                Mô phỏng nhịp độ &amp; tâm lý người thật · Khựng F2L · Áp lực match point · +2 / DNF
              </p>
            </div>
          </div>
          {user && (
            <label
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer select-none"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text-muted)' }}
            >
              <input
                type="checkbox"
                checked={recordToSolves}
                onChange={(e) => setRecordToSolves(e.target.checked)}
                className="rounded accent-zinc-900"
              />
              Lưu vào phiên &ldquo;{BOT_SESSION_NAME}&rdquo;
            </label>
          )}
        </div>

        {/* 3 Bot Cards */}
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--rt-text-muted)' }}>
            CHỌN ĐỐI THỦ BOT
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {SOLO_BOT_PROFILES.map((bot) => {
              const active = selectedBotId === bot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => setSelectedBotId(bot.id)}
                  className="text-left p-3.5 rounded-xl transition-all cursor-pointer space-y-1.5"
                  style={
                    active
                      ? {
                          background: 'var(--rt-surface)',
                          border: '1.5px solid var(--rt-accent)',
                          boxShadow: 'var(--rt-shadow-sm)',
                        }
                      : {
                          background: 'var(--rt-surface-soft)',
                          border: 'var(--rt-border-subtle)',
                        }
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm" style={{ color: 'var(--rt-text)' }}>
                      {bot.name}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-md text-[11px] font-extrabold"
                      style={{
                        background: `${bot.accentColor}18`,
                        color: bot.accentColor,
                      }}
                    >
                      {bot.tierLabel}
                    </span>
                  </div>
                  <div className="font-mono text-[11.5px] font-semibold" style={{ color: 'var(--rt-text-muted)' }}>
                    Mục tiêu ~{(bot.targetMs / 1000).toFixed(1)}s · Lệch ±{Math.round(bot.baseCv * 100)}%
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--rt-text-muted)' }}>
                    {bot.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Format Selection (matched 1:1 with Solo Online) */}
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--rt-text-muted)' }}>
            CHỌN THỂ THỨC THI ĐẤU
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'FIRST_TO_5', label: 'First to 5', sub: 'Chạm 5 điểm' },
                { id: 'BO5', label: 'BO5', sub: 'Chạm 3 điểm' },
                { id: 'AO5', label: 'Ao5 WCA', sub: 'Trung bình 5 ván' },
                { id: 'AO12', label: 'Ao12 WCA', sub: 'Trung bình 12 ván' },
              ] as const
            ).map((opt) => {
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className="px-3.5 py-3 rounded-xl text-left transition-all cursor-pointer"
                  style={
                    active
                      ? {
                          background: 'var(--rt-surface)',
                          border: '1.5px solid var(--rt-accent)',
                          boxShadow: 'var(--rt-shadow-sm)',
                        }
                      : {
                          background: 'var(--rt-surface-soft)',
                          border: 'var(--rt-border-subtle)',
                        }
                  }
                >
                  <div className="text-xs font-extrabold" style={{ color: 'var(--rt-text)' }}>
                    {opt.label}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartMatch}
          className="neo-btn w-full py-3.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
        >
          <Swords className="w-4 h-4" /> Bắt đầu đấu với {botProfile.name} ({botProfile.tierLabel})
        </button>
      </div>
    );
  }

  // === ACTIVE ARENA ===
  return (
    <div className="space-y-4">
      {/* Header + Scoreboard */}
      <div className={`neo-card p-4 transition-opacity duration-200 ${isSolvingFocus ? 'opacity-25' : 'opacity-100'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--rt-text-muted)' }}>
            <Bot className="w-4 h-4" style={{ color: botProfile.accentColor }} />
            <span>
              Solo vs Bot · {format === 'FIRST_TO_5' ? 'FT5' : format} · Ván #{roundNumber}
            </span>
          </div>
          <button
            type="button"
            onClick={handleExitMatch}
            className="neo-btn px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
            style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
          >
            <LogOut className="w-3.5 h-3.5" /> Đổi Bot / Thoát
          </button>
        </div>

        <div className="grid grid-cols-3 items-center gap-2">
          <div
            className="p-3 rounded-xl text-center"
            style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
          >
            <div className="text-xs font-extrabold truncate" style={{ color: 'var(--rt-text)' }}>
              {user?.displayName || 'Bạn'}
            </div>
            <div className="text-3xl font-mono font-black my-0.5" style={{ color: 'var(--rt-text)' }}>
              {isAvgFormat && playerAo5?.count === avgTargetCount
                ? formatAo5Value(playerAo5.ao5Ms, playerAo5.isDnf)
                : playerScore}
            </div>
            <div className="text-[11px] font-bold text-emerald-600">
              {playerSubmitted ? 'Đã xong ✓' : draftSolve ? 'Chọn phạt...' : phase === 'RUNNING' ? 'Đang giải...' : 'Sẵn sàng'}
            </div>
          </div>

          <div className="text-center font-mono font-black text-sm" style={{ color: 'var(--rt-text-muted)' }}>
            VS
          </div>

          <div
            className="p-3 rounded-xl text-center relative"
            style={{ background: 'var(--rt-surface-soft)', border: `1.5px solid ${botProfile.accentColor}` }}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-xs font-extrabold truncate" style={{ color: 'var(--rt-text)' }}>
                {botProfile.name}
              </span>
              <span
                className="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold text-white"
                style={{ background: botProfile.accentColor }}
              >
                {botProfile.tierLabel}
              </span>
            </div>
            <div className="text-3xl font-mono font-black my-0.5" style={{ color: 'var(--rt-text)' }}>
              {isAvgFormat && botAo5?.count === avgTargetCount
                ? formatAo5Value(botAo5.ao5Ms, botAo5.isDnf)
                : botScore}
            </div>
            <div className="text-[11px] font-bold" style={{ color: botPhase === 'DONE' ? '#16a34a' : 'var(--rt-text-muted)' }}>
              {finished ? 'Kết thúc' : phaseLabel(botPhase)}
            </div>
            {botReaction && (
              <div className="mt-1 inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-extrabold">
                {botReaction}
              </div>
            )}
          </div>
        </div>

        {/* Last Round Summary Banner */}
        {lastRoundSummary && (
          <div
            className="mt-3 px-3 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
          >
            <span className="font-bold" style={{ color: 'var(--rt-text)' }}>
              Ván #{lastRoundSummary.roundNumber}: Bạn{' '}
              <span className="font-mono font-extrabold">
                {formatSolveDisplay(lastRoundSummary.playerEffectiveMs, lastRoundSummary.playerPenalty)}
              </span>{' '}
              vs {botProfile.name}{' '}
              <span className="font-mono font-extrabold">
                {formatSolveDisplay(lastRoundSummary.botEffectiveMs, lastRoundSummary.botPenalty)}
              </span>
            </span>
            <div className="flex items-center gap-2">
              {lastRoundSummary.botEventNote && (
                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10.5px] font-bold">
                  Bot: {lastRoundSummary.botEventNote}
                </span>
              )}
              <span
                className={`font-extrabold ${
                  lastRoundSummary.winner === 'player'
                    ? 'text-emerald-600'
                    : lastRoundSummary.winner === 'bot'
                      ? 'text-rose-600'
                      : 'text-slate-500'
                }`}
              >
                {lastRoundSummary.winner === 'player'
                  ? 'Bạn thắng ván!'
                  : lastRoundSummary.winner === 'bot'
                    ? `${botProfile.name} thắng ván`
                    : 'Hòa ván'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main Stage: Finished vs Active Timer */}
      {finished ? (
        <div className="neo-card p-6 text-center space-y-4">
          <div className="inline-flex p-3 rounded-2xl bg-amber-100 text-amber-700">
            <Trophy className="w-7 h-7" />
          </div>
          <h3 className="text-2xl font-black" style={{ color: 'var(--rt-text)' }}>
            {matchWinner === 'player'
              ? `Bạn thắng ${botProfile.name} (${botProfile.tierLabel})!`
              : matchWinner === 'bot'
                ? `${botProfile.name} (${botProfile.tierLabel}) chiến thắng!`
                : 'Trận đấu hòa!'}
          </h3>
          {isAvgFormat && playerAo5 && botAo5 ? (
            <p className="text-sm font-mono font-bold" style={{ color: 'var(--rt-text-muted)' }}>
              {avgLabel}: {formatAo5Value(playerAo5.ao5Ms, playerAo5.isDnf)} vs{' '}
              {formatAo5Value(botAo5.ao5Ms, botAo5.isDnf)}
            </p>
          ) : (
            <p className="text-sm font-mono font-bold" style={{ color: 'var(--rt-text-muted)' }}>
              Tỷ số chung cuộc: {playerScore} – {botScore}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleStartMatch}
              className="neo-btn px-5 py-2.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
            >
              <RotateCcw className="w-4 h-4" /> Đấu lại ngay
            </button>
            <button
              type="button"
              onClick={handleExitMatch}
              className="neo-btn px-4 py-2.5 text-xs font-bold cursor-pointer"
              style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
            >
              Chọn Bot khác
            </button>
          </div>
        </div>
      ) : (
        <div className="neo-card p-4 sm:p-6 flex flex-col items-center justify-between gap-4">
          <div
            className="w-full px-4 py-2.5 rounded-xl text-center font-mono font-bold text-sm sm:text-base"
            style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text)' }}
          >
            {scramble}
          </div>

          <div
            onPointerDown={draftSolve || playerSubmitted ? undefined : handlePressDown}
            onPointerUp={draftSolve || playerSubmitted ? undefined : handlePressUp}
            className={`w-full py-6 md:py-10 text-center select-none touch-none flex flex-col items-center justify-center ${
              draftSolve || playerSubmitted ? '' : 'cursor-pointer'
            }`}
          >
            <div
              className={`text-7xl md:text-8xl font-mono font-extrabold tracking-tight tab-nums transition-colors ${
                draftSolve
                  ? draftSolve.penalty === 'DNF'
                    ? 'text-rose-600'
                    : draftSolve.penalty === 'PLUS2'
                      ? 'text-amber-600'
                      : 'text-slate-900'
                  : phase === 'HOLDING'
                    ? 'text-rose-500'
                    : phase === 'READY'
                      ? 'text-emerald-500'
                      : phase === 'INSPECTING'
                        ? 'text-amber-500'
                        : 'text-slate-900'
              }`}
            >
              {playerSubmitted
                ? formatSolveDisplay(playerSubmitted.effectiveMs, playerSubmitted.penalty)
                : draftSolve
                  ? formatSolveDisplay(
                      calcEffectiveMs(draftSolve.rawMs, draftSolve.penalty),
                      draftSolve.penalty
                    )
                  : phase === 'INSPECTING'
                    ? `${Math.max(0, inspectionLeft)}`
                    : formatMs(phase === 'HOLDING' || phase === 'READY' ? 0 : elapsedMs)}
            </div>

            {draftSolve && !playerSubmitted ? (
              <div
                className="mt-4 flex flex-col items-center gap-2.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {draftSolve.rawMs > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDraftSolve((cur) => (cur ? { ...cur, penalty: 'OK' } : null))}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                          draftSolve.penalty === 'OK'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSolve((cur) =>
                            cur ? { ...cur, penalty: cur.penalty === 'PLUS2' ? 'OK' : 'PLUS2' } : null
                          )
                        }
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                          draftSolve.penalty === 'PLUS2'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-white text-amber-700 border-amber-300'
                        }`}
                      >
                        +2
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSolve((cur) =>
                        cur
                          ? { ...cur, penalty: cur.rawMs === 0 ? 'DNF' : cur.penalty === 'DNF' ? 'OK' : 'DNF' }
                          : null
                      )
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      draftSolve.penalty === 'DNF'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-rose-600 border-rose-300'
                    }`}
                  >
                    DNF
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmPlayerSolve(draftSolve.rawMs, draftSolve.penalty)}
                    className="neo-btn px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                    style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
                  >
                    Gửi kết quả (Enter)
                  </button>
                  {draftSolve.rawMs === 0 && (
                    <button
                      type="button"
                      onClick={() => setDraftSolve(null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-300 cursor-pointer"
                    >
                      Hủy
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Kiểm tra +2 / DNF (phím 2 / D) rồi bấm Gửi kết quả (Enter)
                </p>
              </div>
            ) : playerSubmitted ? (
              <div
                className="mt-3 flex flex-col items-center gap-2"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateSubmittedPenalty('OK')}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      playerSubmitted.penalty === 'OK'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSubmittedPenalty(playerSubmitted.penalty === 'PLUS2' ? 'OK' : 'PLUS2')
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      playerSubmitted.penalty === 'PLUS2'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-amber-700 border-amber-300'
                    }`}
                  >
                    +2
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSubmittedPenalty(playerSubmitted.penalty === 'DNF' ? 'OK' : 'DNF')
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      playerSubmitted.penalty === 'DNF'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-rose-600 border-rose-300'
                    }`}
                  >
                    DNF
                  </button>
                </div>
                <p className="text-xs font-medium text-slate-500">
                  Đã ghi kết quả · Đang chờ {botProfile.name} ({phaseLabel(botPhase)})
                </p>
                {botPhase !== 'DONE' && (
                  <button
                    type="button"
                    onClick={handleFastForwardBot}
                    className="px-3 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5" /> Tua nhanh chờ Bot
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="text-xs font-medium text-slate-500 mt-3">
                  Nhấn Space / Chạm giữ 0.3s để bắt đầu Inspection 15s & bấm giờ
                </p>
                {canTimerRun && phase === 'IDLE' && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerUp={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      confirmPlayerSolve(1, 'DNF');
                    }}
                    className="mt-3 px-3 py-1 rounded-lg text-[11px] font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                  >
                    Bỏ lượt (DNF)
                  </button>
                )}
              </>
            )}
          </div>

          <div className={`transition-opacity duration-200 ${isSolvingFocus ? 'opacity-20' : 'opacity-100'}`}>
            <CubeNet2D scramble={scramble} stickerSize={10} />
          </div>
        </div>
      )}

      {/* Round History */}
      {rounds.length > 0 && (
        <div className={`neo-card p-4 space-y-2 transition-opacity duration-200 ${isSolvingFocus ? 'opacity-20' : 'opacity-100'}`}>
          <div className="text-xs font-extrabold" style={{ color: 'var(--rt-text-muted)' }}>
            Lịch sử các ván ({rounds.length})
          </div>
          <div className="space-y-1.5">
            {[...rounds].reverse().map((r) => (
              <div
                key={r.roundNumber}
                className="px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--rt-surface-soft)' }}
              >
                <span className="font-mono font-bold">
                  #{r.roundNumber}: {formatSolveDisplay(r.playerEffectiveMs, r.playerPenalty)} vs{' '}
                  {formatSolveDisplay(r.botEffectiveMs, r.botPenalty)}
                </span>
                <div className="flex items-center gap-2">
                  {r.botEventNote && (
                    <span className="text-[10.5px] text-slate-500">({r.botEventNote})</span>
                  )}
                  <span
                    className={`font-extrabold ${
                      r.winner === 'player'
                        ? 'text-emerald-600'
                        : r.winner === 'bot'
                          ? 'text-rose-600'
                          : 'text-slate-500'
                    }`}
                  >
                    {r.winner === 'player' ? 'Thắng' : r.winner === 'bot' ? 'Thua' : 'Hòa'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
