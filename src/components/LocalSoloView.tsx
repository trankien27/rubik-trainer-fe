import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Swords,
  Trophy,
  RefreshCw,
  ArrowLeftRight,
  LogOut,
  Grid2x2,
  Volume2,
  VolumeX,
  Timer as TimerIcon,
  Eye,
  EyeOff,
  History,
  Trash2,
  ArrowRight,
  Keyboard,
} from 'lucide-react';
import { CubeNet2D } from './CubeNet2D';
import { useDualWcaTimer, type DualPlayerTimerState } from '../hooks/useDualWcaTimer';
import { evaluateWcaAverage, formatAo5Value, resolveWcaAverageMatch } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay, generateScramble3x3 } from '../lib/cubeEngine';
import type { SolvePenalty, UserDto } from '../types/api';

type LocalFormat = 'FIRST_TO_5' | 'BO5' | 'AO5' | 'AO12' | 'FREE';
type PlayMode = 'SIMULTANEOUS' | 'TURN_BASED';

interface KeyPreset {
  id: string;
  label: string;
  p1Code: string;
  p1Label: string;
  p2Code: string;
  p2Label: string;
}

const KEY_PRESETS: KeyPreset[] = [
  { id: 'shift', label: 'Shift Trái / Shift Phải', p1Code: 'ShiftLeft', p1Label: 'Shift Trái', p2Code: 'ShiftRight', p2Label: 'Shift Phải' },
  { id: 'al', label: 'Phím A / Phím L', p1Code: 'KeyA', p1Label: 'Phím A', p2Code: 'KeyL', p2Label: 'Phím L' },
  { id: 'zslash', label: 'Phím Z / Phím /', p1Code: 'KeyZ', p1Label: 'Phím Z', p2Code: 'Slash', p2Label: 'Phím /' },
];

interface LocalRoundRecord {
  roundNumber: number;
  scramble: string;
  p1EffectiveMs: number | null;
  p1Penalty: SolvePenalty;
  p2EffectiveMs: number | null;
  p2Penalty: SolvePenalty;
  winner: 'p1' | 'p2' | 'draw';
}

interface LocalMatchHistoryItem {
  id: string;
  format: LocalFormat;
  playMode: PlayMode;
  p1Name: string;
  p2Name: string;
  p1Score: number;
  p2Score: number;
  p1Ao5Ms: number | null;
  p2Ao5Ms: number | null;
  p1Ao5Dnf?: boolean;
  p2Ao5Dnf?: boolean;
  ao5Reason?: 'ao5' | 'best_single' | 'draw';
  winner: 'p1' | 'p2' | 'draw';
  finishedAt: string;
}

const LOCAL_HISTORY_KEY = 'rubik_trainer_local_solo_history';

function calcEffectiveMs(rawMs: number | null, penalty: SolvePenalty): number | null {
  if (rawMs === null || penalty === 'DNF') return null;
  return penalty === 'PLUS2' ? rawMs + 2000 : rawMs;
}

function resolveRoundWinner(p1Ms: number | null, p2Ms: number | null): 'p1' | 'p2' | 'draw' {
  if (p1Ms !== null && (p2Ms === null || p1Ms < p2Ms)) return 'p1';
  if (p2Ms !== null && (p1Ms === null || p2Ms < p1Ms)) return 'p2';
  return 'draw';
}

function loadHistory(): LocalMatchHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

interface LocalSoloViewProps {
  user: UserDto | null;
  onFocusModeChange?: (focused: boolean) => void;
}

export function LocalSoloView({ user, onFocusModeChange }: LocalSoloViewProps) {
  // Setup state
  const [p1Name, setP1Name] = useState(() => user?.displayName || 'Người chơi 1');
  const [p2Name, setP2Name] = useState('Người chơi 2');
  const [format, setFormat] = useState<LocalFormat>('BO5');
  const [playMode, setPlayMode] = useState<PlayMode>('SIMULTANEOUS');
  const [keyPresetId, setKeyPresetId] = useState<string>('shift');
  const [inspectionEnabled, setInspectionEnabled] = useState(true);
  const [hideFirstResult, setHideFirstResult] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Active match state
  const [matchActive, setMatchActive] = useState(false);
  const [matchFinished, setMatchFinished] = useState(false);
  const [currentRound, setCurrentRound] = useState(1);
  const [scramble, setScramble] = useState(() => generateScramble3x3());
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [rounds, setRounds] = useState<LocalRoundRecord[]>([]);
  const [p1Ao5Ms, setP1Ao5Ms] = useState<number | null>(null);
  const [p2Ao5Ms, setP2Ao5Ms] = useState<number | null>(null);
  const [ao5WinReason, setAo5WinReason] = useState<'ao5' | 'best_single' | 'draw' | null>(null);
  const [matchWinner, setMatchWinner] = useState<'p1' | 'p2' | 'draw' | null>(null);
  const [show2DCube, setShow2DCube] = useState(false);
  const [history, setHistory] = useState<LocalMatchHistoryItem[]>(loadHistory);

  useEffect(() => {
    onFocusModeChange?.(matchActive && !matchFinished);
    return () => {
      onFocusModeChange?.(false);
    };
  }, [matchActive, matchFinished, onFocusModeChange]);

  const keyPreset = useMemo(
    () => KEY_PRESETS.find((k) => k.id === keyPresetId) ?? KEY_PRESETS[0],
    [keyPresetId]
  );

  // In TURN_BASED mode, both players use Space sequentially: P1 first, then P2
  const isTurnBased = playMode === 'TURN_BASED';

  const { p1, p2, pressDown, pressUp, setPlayerPenalty, resetRound } = useDualWcaTimer({
    enabled: matchActive && !matchFinished,
    turnBased: isTurnBased,
    p1KeyCode: keyPreset.p1Code,
    p2KeyCode: keyPreset.p2Code,
    inspectionEnabled,
    soundEnabled,
  });

  const bothDone = p1.phase === 'DONE' && p2.phase === 'DONE';
  const anyoneStarted = p1.phase !== 'IDLE' || p2.phase !== 'IDLE';

  const p1EffMs = useMemo(() => calcEffectiveMs(p1.rawMs, p1.penalty), [p1.rawMs, p1.penalty]);
  const p2EffMs = useMemo(() => calcEffectiveMs(p2.rawMs, p2.penalty), [p2.rawMs, p2.penalty]);
  const pendingRoundWinner = useMemo(
    () => (bothDone ? resolveRoundWinner(p1EffMs, p2EffMs) : null),
    [bothDone, p1EffMs, p2EffMs]
  );

  const saveHistoryItem = useCallback((item: LocalMatchHistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 20);
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  function startMatch() {
    resetRound();
    setMatchActive(true);
    setMatchFinished(false);
    setCurrentRound(1);
    setScramble(generateScramble3x3());
    setP1Score(0);
    setP2Score(0);
    setRounds([]);
    setP1Ao5Ms(null);
    setP2Ao5Ms(null);
    setAo5WinReason(null);
    setMatchWinner(null);
  }

  function swapSides() {
    setP1Name(p2Name);
    setP2Name(p1Name);
    if (matchActive) {
      startMatch();
    }
  }

  const commitRoundAndContinue = useCallback(() => {
    if (!bothDone || matchFinished) return;

    const winner = resolveRoundWinner(p1EffMs, p2EffMs);
    const nextP1Score = p1Score + (winner === 'p1' ? 1 : 0);
    const nextP2Score = p2Score + (winner === 'p2' ? 1 : 0);

    const record: LocalRoundRecord = {
      roundNumber: currentRound,
      scramble,
      p1EffectiveMs: p1EffMs,
      p1Penalty: p1.penalty,
      p2EffectiveMs: p2EffMs,
      p2Penalty: p2.penalty,
      winner,
    };

    const nextRounds = [...rounds, record];
    setRounds(nextRounds);
    setP1Score(nextP1Score);
    setP2Score(nextP2Score);

    let finished = false;
    let finalWinner: 'p1' | 'p2' | 'draw' | null = null;
    let ao5P1: number | null = null;
    let ao5P2: number | null = null;
    let ao5P1Dnf = false;
    let ao5P2Dnf = false;
    let winReason: 'ao5' | 'best_single' | 'draw' | undefined = undefined;

    if (format === 'FIRST_TO_5' && (nextP1Score >= 5 || nextP2Score >= 5)) {
      finished = true;
      finalWinner = nextP1Score >= 5 ? 'p1' : 'p2';
    } else if (format === 'BO5' && (nextP1Score >= 3 || nextP2Score >= 3)) {
      finished = true;
      finalWinner = nextP1Score >= 3 ? 'p1' : 'p2';
    } else if ((format === 'AO5' && nextRounds.length >= 5) || (format === 'AO12' && nextRounds.length >= 12)) {
      finished = true;
      const aoResult = resolveWcaAverageMatch(
        nextRounds.map((r) => r.p1EffectiveMs),
        nextRounds.map((r) => r.p2EffectiveMs),
        format === 'AO12' ? 12 : 5
      );
      ao5P1 = aoResult.p1.ao5Ms;
      ao5P2 = aoResult.p2.ao5Ms;
      ao5P1Dnf = aoResult.p1.isDnf;
      ao5P2Dnf = aoResult.p2.isDnf;
      winReason = aoResult.reason;
      setP1Ao5Ms(ao5P1);
      setP2Ao5Ms(ao5P2);
      setAo5WinReason(aoResult.reason);
      finalWinner = aoResult.winner;
    }

    if (finished && finalWinner) {
      setMatchFinished(true);
      setMatchWinner(finalWinner);
      saveHistoryItem({
        id: crypto.randomUUID(),
        format,
        playMode,
        p1Name: p1Name.trim() || 'Người chơi 1',
        p2Name: p2Name.trim() || 'Người chơi 2',
        p1Score: nextP1Score,
        p2Score: nextP2Score,
        p1Ao5Ms: ao5P1,
        p2Ao5Ms: ao5P2,
        p1Ao5Dnf: ao5P1Dnf,
        p2Ao5Dnf: ao5P2Dnf,
        ao5Reason: winReason,
        winner: finalWinner,
        finishedAt: new Date().toISOString(),
      });
    } else {
      setCurrentRound((r) => r + 1);
      setScramble(generateScramble3x3());
      resetRound();
    }
  }, [
    bothDone,
    currentRound,
    format,
    matchFinished,
    p1.penalty,
    p1EffMs,
    p1Name,
    p1Score,
    p2.penalty,
    p2EffMs,
    p2Name,
    p2Score,
    playMode,
    resetRound,
    rounds,
    saveHistoryItem,
    scramble,
  ]);

  // Allow Space to advance to next round once both players are done
  useEffect(() => {
    if (!matchActive || !bothDone || matchFinished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        commitRoundAndContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bothDone, commitRoundAndContinue, matchActive, matchFinished]);

  function clearHistory() {
    setHistory([]);
    localStorage.removeItem(LOCAL_HISTORY_KEY);
  }

  function renderPlayerDisplay(state: DualPlayerTimerState, otherDone: boolean, isWaitingTurn: boolean) {
    if (isWaitingTurn) {
      return {
        main: 'CHỜ LƯỢT',
        sub: 'Đợi Người chơi 1 hoàn thành trước',
        colorClass: 'text-zinc-400 text-2xl md:text-3xl',
      };
    }

    if (state.phase === 'DONE') {
      if (hideFirstResult && !otherDone) {
        return {
          main: '✓ ĐÃ XONG',
          sub: 'Đã ẩn giờ • Đang chờ đối thủ hoàn thành...',
          colorClass: 'text-zinc-800 text-3xl md:text-4xl',
        };
      }
      const eff = calcEffectiveMs(state.rawMs, state.penalty);
      return {
        main: formatSolveDisplay(eff, state.penalty),
        sub: state.penalty === 'DNF' ? 'DNF' : state.penalty === 'PLUS2' ? 'Đã cộng +2s' : 'Hoàn thành',
        colorClass: state.penalty === 'DNF' ? 'text-[#ef4444] text-5xl md:text-6xl' : 'text-zinc-900 text-5xl md:text-6xl',
      };
    }

    if (state.phase === 'INSPECTING') {
      return {
        main: state.inspectionPenalty === 'PLUS2' ? '+2' : `${Math.max(0, state.inspectionLeft)}`,
        sub: 'Đang quan sát (15s) • Giữ 0.3s để sẵn sàng',
        colorClass: state.inspectionLeft <= 3 ? 'text-[#ef4444] text-6xl md:text-7xl' : 'text-[#f97316] text-6xl md:text-7xl',
      };
    }

    if (state.phase === 'HOLDING') {
      return {
        main: '0.00',
        sub: 'Tiếp tục giữ...',
        colorClass: 'text-[#ef4444] text-6xl md:text-7xl',
      };
    }

    if (state.phase === 'READY') {
      return {
        main: '0.00',
        sub: 'SẴN SÀNG! Thả ra để chạy',
        colorClass: 'text-[#16a34a] text-6xl md:text-7xl',
      };
    }

    if (state.phase === 'RUNNING') {
      return {
        main: formatMs(state.elapsedMs),
        sub: 'Đang giải — Nhấn phím / chạm để dừng',
        colorClass: 'text-zinc-900 text-6xl md:text-7xl',
      };
    }

    return {
      main: '0.00',
      sub: inspectionEnabled ? 'Nhấn để bắt đầu Inspection 15s' : 'Giữ 0.3s để sẵn sàng',
      colorClass: 'text-zinc-900 text-6xl md:text-7xl',
    };
  }

  // Format label helper
  const formatLabel =
    format === 'FIRST_TO_5'
      ? 'First to 5'
      : format === 'BO5'
        ? 'BO5 (Chạm 3)'
        : format === 'AO5'
          ? 'Ao5 Battle'
          : format === 'AO12'
            ? 'Ao12 Battle'
            : 'Tự do';

  if (!matchActive) {
    return (
      <div className="space-y-4">
        <div className="neo-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
              >
                <Swords className="w-5 h-5" style={{ color: 'var(--rt-text)' }} />
              </div>
              <div>
                <h2 className="text-base font-extrabold" style={{ color: 'var(--rt-text)' }}>
                  Solo 1v1 Cùng 1 Máy (2 Người)
                </h2>
                <p className="text-xs" style={{ color: 'var(--rt-text-muted)' }}>
                  Đấu trực tiếp trên cùng 1 bàn phím hoặc màn hình cảm ứng · 0ms độ trễ · Không cần tài khoản thứ 2
                </p>
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text-muted)' }}
            >
              Offline · 0ms
            </span>
          </div>

          {/* Player Names */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              className="p-3.5 rounded-xl space-y-1.5"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
            >
              <label
                htmlFor="local-p1-name"
                className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--rt-text-muted)' }}
              >
                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                Người chơi 1 (Bên trái)
              </label>
              <input
                id="local-p1-name"
                value={p1Name}
                onChange={(e) => setP1Name(e.target.value)}
                placeholder="Tên người chơi 1"
                maxLength={24}
                className="neo-input w-full text-sm"
                style={{ background: 'var(--rt-surface)' }}
              />
            </div>
            <div
              className="p-3.5 rounded-xl space-y-1.5"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
            >
              <label
                htmlFor="local-p2-name"
                className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--rt-text-muted)' }}
              >
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                Người chơi 2 (Bên phải)
              </label>
              <input
                id="local-p2-name"
                value={p2Name}
                onChange={(e) => setP2Name(e.target.value)}
                placeholder="Tên người chơi 2"
                maxLength={24}
                className="neo-input w-full text-sm"
                style={{ background: 'var(--rt-surface)' }}
              />
            </div>
          </div>

          {/* Format & Play Mode */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--rt-text-muted)' }}>
                CHỌN THỂ THỨC THI ĐẤU
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'FIRST_TO_5', label: 'First to 5', sub: 'Chạm 5 điểm' },
                    { id: 'BO5', label: 'BO5', sub: 'Chạm 3 điểm' },
                    { id: 'AO5', label: 'Ao5 WCA', sub: 'TB 5 ván' },
                    { id: 'AO12', label: 'Ao12 WCA', sub: 'TB 12 ván' },
                    { id: 'FREE', label: 'Tự do', sub: 'Không giới hạn' },
                  ] as const
                ).map((opt) => {
                  const active = format === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormat(opt.id)}
                      className="px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer"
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
                      <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                        {opt.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
              {(format === 'AO5' || format === 'AO12') && (
                <p className="text-[11px] font-medium pt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                  {format === 'AO12'
                    ? 'Chuẩn WCA: Đấu đủ 12 ván, bỏ 1 nhanh nhất & 1 chậm nhất, lấy trung bình 10 ván giữa (hòa Ao12 xét Best Single).'
                    : 'Chuẩn WCA: Đấu đủ 5 ván, bỏ 1 nhanh nhất & 1 chậm nhất, lấy trung bình 3 ván giữa (hòa Ao5 xét Best Single).'}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--rt-text-muted)' }}>
                KIỂU ĐẤU
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'SIMULTANEOUS', label: 'Đồng thời', sub: '2 Rubik · 2 phím' },
                    { id: 'TURN_BASED', label: 'Luân phiên', sub: '1 Rubik · Phím Space' },
                  ] as const
                ).map((opt) => {
                  const active = playMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPlayMode(opt.id)}
                      className="px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer"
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
                      <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                        {opt.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Key Preset (only when simultaneous) */}
          {playMode === 'SIMULTANEOUS' ? (
            <div className="space-y-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--rt-text-muted)' }}>
                <Keyboard className="w-3.5 h-3.5" /> CẶP PHÍM BẤM (2 ĐẦU BÀN PHÍM)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {KEY_PRESETS.map((preset) => {
                  const active = keyPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setKeyPresetId(preset.id)}
                      className="py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      style={
                        active
                          ? {
                              background: 'var(--rt-surface)',
                              color: 'var(--rt-text)',
                              border: '1.5px solid var(--rt-accent)',
                              boxShadow: 'var(--rt-shadow-sm)',
                            }
                          : {
                              background: 'var(--rt-surface-soft)',
                              color: 'var(--rt-text-muted)',
                              border: 'var(--rt-border-subtle)',
                            }
                      }
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              className="p-3 rounded-xl text-xs font-medium"
              style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text-muted)' }}
            >
              Chế độ luân phiên: Cả 2 cùng dùng phím <strong className="font-mono" style={{ color: 'var(--rt-text)' }}>Space</strong> (hoặc chạm màn hình). Người chơi 1 giải trước, sau đó tráo lại cùng Scramble để Người chơi 2 giải.
            </div>
          )}

          {/* Toggles */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setInspectionEnabled((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                inspectionEnabled
                  ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', border: '1.5px solid var(--rt-accent)' }
                  : { background: 'var(--rt-surface-soft)', color: 'var(--rt-text-muted)', border: 'var(--rt-border-subtle)' }
              }
            >
              <TimerIcon className="w-3.5 h-3.5" /> Inspection 15s: {inspectionEnabled ? 'Bật' : 'Tắt'}
            </button>
            <button
              type="button"
              onClick={() => setHideFirstResult((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                hideFirstResult
                  ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', border: '1.5px solid var(--rt-accent)' }
                  : { background: 'var(--rt-surface-soft)', color: 'var(--rt-text-muted)', border: 'var(--rt-border-subtle)' }
              }
            >
              {hideFirstResult ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              Ẩn giờ người xong trước: {hideFirstResult ? 'Bật' : 'Tắt'}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                soundEnabled
                  ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', border: '1.5px solid var(--rt-accent)' }
                  : { background: 'var(--rt-surface-soft)', color: 'var(--rt-text-muted)', border: 'var(--rt-border-subtle)' }
              }
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              Âm báo: {soundEnabled ? 'Bật' : 'Tắt'}
            </button>
          </div>

          <button
            onClick={startMatch}
            className="neo-btn w-full py-3.5 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
          >
            <Swords className="w-4 h-4" /> Bắt đầu trận đấu ngay!
          </button>
        </div>

        {/* Local Match History */}
        {history.length > 0 && (
          <div className="neo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5" style={{ color: 'var(--rt-text)' }}>
                <History className="w-4 h-4" /> Lịch sử Solo cùng máy ({history.length})
              </h3>
              <button
                onClick={clearHistory}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Xóa lịch sử
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {history.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl font-semibold"
                  style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
                >
                  <span className="font-mono" style={{ color: 'var(--rt-text-muted)' }}>
                    {m.format} · {m.playMode === 'SIMULTANEOUS' ? 'Đồng thời' : 'Luân phiên'}
                  </span>
                  <span style={{ color: 'var(--rt-text)' }}>
                    {m.p1Name}{' '}
                    <strong className="font-mono text-sm mx-1">
                      {m.format === 'AO5' || m.format === 'AO12'
                        ? `${formatAo5Value(m.p1Ao5Ms, Boolean(m.p1Ao5Dnf))} vs ${formatAo5Value(m.p2Ao5Ms, Boolean(m.p2Ao5Dnf))}`
                        : `${m.p1Score} - ${m.p2Score}`}
                    </strong>{' '}
                    {m.p2Name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-extrabold">
                    {m.winner === 'p1' ? `${m.p1Name} thắng` : m.winner === 'p2' ? `${m.p2Name} thắng` : 'Hòa'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Active Battle Arena (Mẫu 1: Neo-Brutalist Split Arena)
  const safeP1Name = p1Name.trim() || 'Người chơi 1';
  const safeP2Name = p2Name.trim() || 'Người chơi 2';

  const p2WaitingTurn = isTurnBased && p1.phase !== 'DONE';
  const p1Display = renderPlayerDisplay(p1, p2.phase === 'DONE', false);
  const p2Display = renderPlayerDisplay(p2, p1.phase === 'DONE', p2WaitingTurn);

  const diffMs =
    bothDone && p1EffMs !== null && p2EffMs !== null ? Math.abs(p1EffMs - p2EffMs) : null;

  const isAo5 = format === 'AO5' || format === 'AO12';
  const avgTargetCount: 5 | 12 = format === 'AO12' ? 12 : 5;
  const avgLabel = format === 'AO12' ? 'Ao12' : 'Ao5';
  const p1Ao5Summary = isAo5 ? evaluateWcaAverage(rounds.map((r) => r.p1EffectiveMs), avgTargetCount) : null;
  const p2Ao5Summary = isAo5 ? evaluateWcaAverage(rounds.map((r) => r.p2EffectiveMs), avgTargetCount) : null;

  return (
    <div className="space-y-3 md:space-y-4 pt-1 scroll-mt-20">
      {/* Top Scoreboard Bar */}
      <div className="neo-card p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-[#22c55e] border-2 border-zinc-900 font-black text-xs">
            {safeP1Name}
          </span>
          {isAo5 ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#fef08a] border-2 border-zinc-900 font-mono font-black text-xs tab-nums">
              {matchFinished
                ? `${avgLabel}: ${formatAo5Value(p1Ao5Ms, Boolean(p1Ao5Summary?.isDnf))} vs ${formatAo5Value(p2Ao5Ms, Boolean(p2Ao5Summary?.isDnf))}`
                : `WCA ${avgLabel} • Ván ${Math.min(currentRound, avgTargetCount)}/${avgTargetCount}`}
            </span>
          ) : (
            <span className="font-mono font-black text-xl px-1 tab-nums">
              {p1Score} - {p2Score}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-[#ef4444] text-white border-2 border-zinc-900 font-black text-xs">
            {safeP2Name}
          </span>
          {!isAo5 && (
            <span className="text-xs font-black text-zinc-600 ml-1">
              {formatLabel} • Ván #{currentRound}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShow2DCube((v) => !v)}
            className={`neo-btn px-2.5 py-1.5 text-xs flex items-center gap-1 ${
              show2DCube ? 'bg-[#facc15]' : 'bg-white'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" /> 2D
          </button>
          <button
            onClick={swapSides}
            className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1"
            title="Đổi bên và đấu lại"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Đổi bên
          </button>
          <button
            onClick={() => {
              resetRound();
              setMatchActive(false);
            }}
            className="neo-btn bg-white text-[#ef4444] px-2.5 py-1.5 text-xs flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Thoát
          </button>
        </div>
      </div>

      {/* Live WCA Ao5 5-Solve Strip (only for AO5 format) */}
      {isAo5 && p1Ao5Summary && p2Ao5Summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {[
            { name: safeP1Name, bg: 'bg-[#dcfce7]', summary: p1Ao5Summary, side: 'p1' as const },
            { name: safeP2Name, bg: 'bg-[#fee2e2]', summary: p2Ao5Summary, side: 'p2' as const },
          ].map((row) => (
            <div key={row.side} className={`neo-card-sm p-2.5 ${row.bg} space-y-1.5`}>
              <div className="flex items-center justify-between gap-2 text-xs font-black">
                <span className="truncate">{row.name}</span>
                <span className="font-mono tab-nums">
                  {row.summary.count === avgTargetCount
                    ? `${avgLabel}: ${formatAo5Value(row.summary.ao5Ms, row.summary.isDnf)}`
                    : row.summary.count === avgTargetCount - 1
                      ? `BPA: ${formatAo5Value(row.summary.bpaMs, row.summary.bpaDnf)} • WPA: ${formatAo5Value(row.summary.wpaMs, row.summary.wpaDnf)}`
                      : `${row.summary.count}/${avgTargetCount} ván`}
                </span>
              </div>
              <div className={`grid gap-1 ${avgTargetCount === 12 ? 'grid-cols-6' : 'grid-cols-5'}`}>
                {Array.from({ length: avgTargetCount }, (_, idx) => idx).map((idx) => {
                  const rec = rounds[idx];
                  const isDropped =
                    row.summary.count === avgTargetCount &&
                    (row.summary.bestIndex === idx || row.summary.worstIndex === idx);
                  const eff = rec ? (row.side === 'p1' ? rec.p1EffectiveMs : rec.p2EffectiveMs) : undefined;
                  const pen = rec ? (row.side === 'p1' ? rec.p1Penalty : rec.p2Penalty) : 'OK';
                  const text = rec ? formatSolveDisplay(eff ?? null, pen) : `#${idx + 1}`;
                  return (
                    <div
                      key={idx}
                      className={`px-1 py-1 rounded border border-zinc-900 text-center font-mono text-[11px] font-black tab-nums truncate ${
                        !rec
                          ? 'bg-white/60 text-zinc-400'
                          : isDropped
                            ? 'bg-zinc-200 text-zinc-500 line-through'
                            : 'bg-white text-zinc-900'
                      }`}
                      title={isDropped ? `Ván bị bỏ (Best/Worst theo luật WCA ${avgLabel})` : undefined}
                    >
                      {isDropped ? `(${text})` : text}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {matchFinished ? (
        /* Match Finished Celebration */
        <div className="neo-card-yellow p-6 md:p-8 text-center space-y-4">
          <Trophy className="w-14 h-14 mx-auto text-[#ca8a04]" />
          <h3 className="text-2xl md:text-3xl font-black">
            {matchWinner === 'p1'
              ? `🏆 ${safeP1Name.toUpperCase()} CHIẾN THẮNG!`
              : matchWinner === 'p2'
                ? `🏆 ${safeP2Name.toUpperCase()} CHIẾN THẮNG!`
                : '🤝 TRẬN ĐẤU HÒA!'}
          </h3>
          {isAo5 && p1Ao5Summary && p2Ao5Summary ? (
            <div className="space-y-1.5">
              <div className="text-2xl md:text-3xl font-mono font-black tab-nums">
                {formatAo5Value(p1Ao5Ms, p1Ao5Summary.isDnf)} vs {formatAo5Value(p2Ao5Ms, p2Ao5Summary.isDnf)}
              </div>
              <p className="text-xs font-bold text-zinc-700">
                Chuẩn WCA {avgLabel}: bỏ 1 ván nhanh nhất &amp; 1 ván chậm nhất, tính trung bình {avgTargetCount - 2} ván giữa.
              </p>
              {ao5WinReason === 'best_single' && (
                <p className="text-xs font-black text-[#1d4ed8]">
                  Phân thắng bại bằng Tie-breaker Best Single: {safeP1Name} ({formatMs(p1Ao5Summary.bestSingleMs)}s) vs {safeP2Name} ({formatMs(p2Ao5Summary.bestSingleMs)}s)
                </p>
              )}
            </div>
          ) : (
            <div className="text-3xl font-mono font-black">
              {p1Score} - {p2Score}
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button onClick={startMatch} className="neo-btn bg-[#22c55e] px-5 py-2.5 text-xs">
              Đấu lại (Rematch)
            </button>
            <button onClick={swapSides} className="neo-btn bg-white px-4 py-2.5 text-xs">
              Đổi bên &amp; Đấu lại
            </button>
            <button
              onClick={() => setMatchActive(false)}
              className="neo-btn bg-[#3b82f6] text-white px-4 py-2.5 text-xs"
            >
              Về cài đặt Local 1v1
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Shared Scramble Bar */}
          <div className="neo-card-yellow p-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono font-black text-sm md:text-lg tracking-wide text-center flex-1 select-all">
              {scramble}
            </p>
            <button
              onClick={() => {
                if (!anyoneStarted) setScramble(generateScramble3x3());
              }}
              disabled={anyoneStarted}
              className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1 shrink-0"
              title="Đổi Scramble mới (chỉ khi chưa bắt đầu ván)"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Tráo mới
            </button>
          </div>

          {show2DCube && (
            <div className="neo-card p-3 flex justify-center">
              <CubeNet2D scramble={scramble} stickerSize={13} />
            </div>
          )}

          {/* Split Arena: P1 Left (Green) | P2 Right (Red) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            {/* Player 1 Panel */}
            <div
              role="button"
              tabIndex={0}
              aria-label={`Khu vực bấm đồng hồ ${safeP1Name}`}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                pressDown('p1');
              }}
              onPointerUp={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                pressUp('p1');
              }}
              className={`neo-card p-5 min-h-[240px] md:min-h-[300px] flex flex-col justify-between items-center select-none touch-none cursor-pointer transition-colors ${
                bothDone && pendingRoundWinner === 'p1'
                  ? 'bg-[#bbf7d0] ring-4 ring-[#16a34a]'
                  : 'bg-[#dcfce7]'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span className="font-black text-xs md:text-sm uppercase truncate">
                  P1 • {safeP1Name}
                </span>
                <span className="hidden md:inline-block px-2 py-0.5 rounded-lg bg-white border-2 border-zinc-900 font-mono text-[11px] font-black shrink-0">
                  {isTurnBased ? 'Space' : keyPreset.p1Label}
                </span>
              </div>

              <div className="py-4 text-center">
                <div className={`font-mono font-black tab-nums leading-none ${p1Display.colorClass}`}>
                  {p1Display.main}
                </div>
                <p className="text-xs font-bold text-zinc-600 mt-3">{p1Display.sub}</p>
              </div>

              {/* Penalty controls shown when both players finish */}
              <div className="h-9 flex items-center justify-center gap-1.5">
                {bothDone ? (
                  <>
                    <button
                      onClick={() => setPlayerPenalty('p1', 'OK')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p1.penalty === 'OK' ? 'bg-[#22c55e]' : 'bg-white'
                      }`}
                    >
                      OK
                    </button>
                    <button
                      onClick={() => setPlayerPenalty('p1', 'PLUS2')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p1.penalty === 'PLUS2' ? 'bg-[#f97316] text-white' : 'bg-white'
                      }`}
                    >
                      +2
                    </button>
                    <button
                      onClick={() => setPlayerPenalty('p1', 'DNF')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p1.penalty === 'DNF' ? 'bg-[#ef4444] text-white' : 'bg-white'
                      }`}
                    >
                      DNF
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] font-bold text-zinc-500">
                    {p1.phase === 'IDLE' ? 'Chạm khung này hoặc bấm phím để chạy' : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Player 2 Panel */}
            <div
              role="button"
              tabIndex={p2WaitingTurn ? -1 : 0}
              aria-disabled={p2WaitingTurn}
              aria-label={`Khu vực bấm đồng hồ ${safeP2Name}`}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button') || p2WaitingTurn) return;
                pressDown('p2');
              }}
              onPointerUp={(e) => {
                if ((e.target as HTMLElement).closest('button') || p2WaitingTurn) return;
                pressUp('p2');
              }}
              className={`neo-card p-5 min-h-[240px] md:min-h-[300px] flex flex-col justify-between items-center select-none touch-none transition-colors ${
                p2WaitingTurn ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
              } ${
                bothDone && pendingRoundWinner === 'p2'
                  ? 'bg-[#fecaca] ring-4 ring-[#ef4444]'
                  : 'bg-[#fee2e2]'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span className="font-black text-xs md:text-sm uppercase truncate">
                  P2 • {safeP2Name}
                </span>
                <span className="hidden md:inline-block px-2 py-0.5 rounded-lg bg-white border-2 border-zinc-900 font-mono text-[11px] font-black shrink-0">
                  {isTurnBased ? 'Space' : keyPreset.p2Label}
                </span>
              </div>

              <div className="py-4 text-center">
                <div className={`font-mono font-black tab-nums leading-none ${p2Display.colorClass}`}>
                  {p2Display.main}
                </div>
                <p className="text-xs font-bold text-zinc-600 mt-3">{p2Display.sub}</p>
              </div>

              <div className="h-9 flex items-center justify-center gap-1.5">
                {bothDone ? (
                  <>
                    <button
                      onClick={() => setPlayerPenalty('p2', 'OK')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p2.penalty === 'OK' ? 'bg-[#22c55e]' : 'bg-white'
                      }`}
                    >
                      OK
                    </button>
                    <button
                      onClick={() => setPlayerPenalty('p2', 'PLUS2')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p2.penalty === 'PLUS2' ? 'bg-[#f97316] text-white' : 'bg-white'
                      }`}
                    >
                      +2
                    </button>
                    <button
                      onClick={() => setPlayerPenalty('p2', 'DNF')}
                      className={`neo-btn px-3 py-1 text-xs ${
                        p2.penalty === 'DNF' ? 'bg-[#ef4444] text-white' : 'bg-white'
                      }`}
                    >
                      DNF
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] font-bold text-zinc-500">
                    {!p2WaitingTurn && p2.phase === 'IDLE' ? 'Chạm khung này hoặc bấm phím để chạy' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Round Confirmation & Next Round Bar */}
          {bothDone && (
            <div className="neo-card p-3.5 bg-[#fef08a] flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-black">
                {isAo5 ? (
                  <>
                    ✅ Hoàn thành ván #{currentRound}/{avgTargetCount}
                    <span className="block text-[11px] font-bold text-zinc-700">
                      Kiểm tra +2 / DNF cho 2 bên rồi bấm tiếp tục để ghi nhận vào chuỗi {avgLabel} (không cộng điểm từng ván).
                    </span>
                  </>
                ) : (
                  <>
                    {pendingRoundWinner === 'p1'
                      ? `🎉 ${safeP1Name} thắng ván #${currentRound}${diffMs !== null ? ` (-${formatMs(diffMs)}s)` : ''}`
                      : pendingRoundWinner === 'p2'
                        ? `🎉 ${safeP2Name} thắng ván #${currentRound}${diffMs !== null ? ` (-${formatMs(diffMs)}s)` : ''}`
                        : `🤝 Ván #${currentRound} hòa!`}
                    <span className="block text-[11px] font-bold text-zinc-700">
                      Kiểm tra +2 / DNF cho 2 bên rồi bấm tiếp tục để cộng điểm.
                    </span>
                  </>
                )}
              </div>
              <button
                onClick={commitRoundAndContinue}
                className="neo-btn bg-[#3b82f6] text-white px-5 py-2.5 text-xs flex items-center gap-1.5"
              >
                {isAo5 && currentRound >= avgTargetCount ? `Chốt ván ${avgTargetCount}/${avgTargetCount} & Tính ${avgLabel} (Space)` : 'Ván tiếp theo (Space)'}{' '}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Rounds Log */}
      {rounds.length > 0 && (
        <div className="neo-card p-4">
          <h3 className="text-xs font-black uppercase mb-2">Diễn biến các ván ({rounds.length})</h3>
          <div className="space-y-1.5 text-xs font-mono">
            {[...rounds].reverse().map((r) => (
              <div
                key={r.roundNumber}
                className="flex flex-wrap items-center justify-between px-3 py-2 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 font-bold gap-2"
              >
                <span>Ván #{r.roundNumber}</span>
                <span>
                  {safeP1Name}: <strong>{formatSolveDisplay(r.p1EffectiveMs, r.p1Penalty)}</strong> vs{' '}
                  {safeP2Name}: <strong>{formatSolveDisplay(r.p2EffectiveMs, r.p2Penalty)}</strong>
                </span>
                <span className="text-[#16a34a]">
                  {r.winner === 'draw' ? 'Hòa' : r.winner === 'p1' ? `${safeP1Name} thắng` : `${safeP2Name} thắng`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
