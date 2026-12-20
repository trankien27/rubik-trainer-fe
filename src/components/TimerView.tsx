import { useMemo, useState } from 'react';
import {
  RefreshCw,
  Volume2,
  VolumeX,
  Timer as TimerIcon,
  Plus,
  Trash2,
  TrendingUp,
  Grid2x2,
  X,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { CubeNet2D } from './CubeNet2D';
import { useWcaTimer } from '../hooks/useWcaTimer';
import {
  formatAverageDisplay,
  formatMs,
  formatSolveDisplay,
} from '../lib/cubeEngine';
import type { SessionDto, SessionStatsDto, SolveDto, SolvePenalty } from '../types/api';

interface TimerViewProps {
  sessions: SessionDto[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: (name: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  scramble: string;
  onNewScramble: () => void;
  solves: SolveDto[];
  stats: SessionStatsDto;
  onSaveSolve: (rawMs: number, penalty: SolvePenalty, scramble: string) => Promise<void>;
  onUpdatePenalty: (solveId: string, penalty: SolvePenalty) => Promise<void>;
  onDeleteSolve: (solveId: string) => Promise<void>;
  isGuest: boolean;
}

export function TimerView({
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  scramble,
  onNewScramble,
  solves,
  stats,
  onSaveSolve,
  onUpdatePenalty,
  onDeleteSolve,
  isGuest,
}: TimerViewProps) {
  const [inspectionEnabled, setInspectionEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newSessionName, setNewSessionName] = useState('');
  const [addingSession, setAddingSession] = useState(false);
  const [showMobileCube, setShowMobileCube] = useState(false);

  const latestSolve = solves[0] ?? null;

  const {
    phase,
    elapsedMs,
    inspectionLeft,
    inspectionPenalty,
    handlePressDown,
    handlePressUp,
  } = useWcaTimer({
    inspectionEnabled,
    soundEnabled,
    onFinish: (rawMs, penalty) => {
      void onSaveSolve(rawMs, penalty, scramble);
      onNewScramble();
    },
  });

  const isFocusHidden = phase === 'RUNNING' || phase === 'READY';

  const timerColor =
    phase === 'HOLDING'
      ? 'text-[#ef4444]'
      : phase === 'READY'
        ? 'text-[#16a34a]'
        : phase === 'INSPECTING'
          ? inspectionLeft <= 3
            ? 'text-[#ef4444]'
            : 'text-[#f97316]'
          : 'text-zinc-900';

  const mainDisplay = useMemo(() => {
    if (phase === 'INSPECTING') {
      if (inspectionPenalty === 'PLUS2') return '+2';
      return `${Math.max(0, inspectionLeft)}`;
    }
    if (phase === 'RUNNING' || phase === 'HOLDING' || phase === 'READY') {
      return formatMs(phase === 'READY' || phase === 'HOLDING' ? 0 : elapsedMs);
    }
    if (latestSolve) {
      return formatSolveDisplay(latestSolve.effectiveMs, latestSolve.penalty);
    }
    return '0.00';
  }, [elapsedMs, inspectionLeft, inspectionPenalty, latestSolve, phase]);

  const chartData = useMemo(() => {
    const asc = [...solves].reverse().slice(-30);
    return asc.map((s, idx) => ({
      n: idx + 1,
      single: s.effectiveMs ? +(s.effectiveMs / 1000).toFixed(2) : null,
      ao5: s.ao5Ms ? +(s.ao5Ms / 1000).toFixed(2) : null,
    }));
  }, [solves]);

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newSessionName.trim()) return;
    await onCreateSession(newSessionName.trim());
    setNewSessionName('');
    setAddingSession(false);
  }

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Mobile Compact Top Controls + Scramble (Neo-Brutalist Pocket) */}
      <div
        className={`md:hidden space-y-2 transition-opacity ${
          isFocusHidden ? 'opacity-20 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="px-2 py-1 rounded-lg bg-[#3b82f6] text-white border-2 border-zinc-900 text-[11px] font-black shrink-0">
              3x3x3
            </span>
            <select
              value={activeSessionId}
              onChange={(e) => onSelectSession(e.target.value)}
              className="neo-input text-xs py-1 px-2 min-w-0 flex-1 truncate"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.solveCount})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setInspectionEnabled((v) => !v)}
              className={`neo-btn px-2 py-1 text-[11px] ${
                inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-600'
              }`}
              title="Bật/tắt Inspection 15s"
            >
              15s
            </button>
            <button
              onClick={() => setSoundEnabled((v) => !v)}
              className="neo-btn bg-white p-1.5"
              title="Bật/tắt âm báo"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setShowMobileCube(true)}
              className="neo-btn bg-white px-2 py-1 text-[11px] flex items-center gap-1"
              title="Xem mô phỏng 2D Scramble"
            >
              <Grid2x2 className="w-3.5 h-3.5" /> 2D
            </button>
            <button
              onClick={onNewScramble}
              className="neo-btn bg-[#facc15] text-zinc-900 p-1.5"
              title="Tráo mới"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 shadow-[3px_3px_0_#111827] text-center font-mono text-sm font-extrabold leading-snug tracking-wide text-zinc-900 select-all">
          {scramble}
        </div>
      </div>

      {/* Desktop Top Scramble Bar */}
      <div
        className={`hidden md:flex neo-card p-3.5 flex-wrap items-center justify-between gap-3 transition-opacity ${
          isFocusHidden ? 'opacity-20' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-[#3b82f6] text-white border-2 border-zinc-900 text-xs font-black">
            3x3x3 WCA
          </span>
          <p className="font-mono font-extrabold text-sm md:text-lg tracking-wide text-zinc-900 select-all">
            {scramble}
          </p>
        </div>
        <button
          onClick={onNewScramble}
          className="neo-btn bg-[#facc15] text-zinc-900 px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Tráo mới
        </button>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4">
        {/* Main Timer Card (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 md:gap-4">
          <div
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              handlePressDown();
            }}
            onPointerUp={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              handlePressUp();
            }}
            className="neo-card p-4 sm:p-6 md:p-10 flex flex-col items-center justify-between min-h-[260px] sm:min-h-[300px] md:min-h-[340px] select-none touch-none cursor-pointer relative overflow-hidden"
          >
            {/* Top Controls inside Timer Card (Desktop only; mobile uses compact bar above) */}
            <div
              className={`hidden md:flex w-full flex-wrap items-center justify-between gap-2 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setInspectionEnabled((v) => !v)}
                  className={`neo-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    inspectionEnabled ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-700'
                  }`}
                >
                  <TimerIcon className="w-3.5 h-3.5" />
                  Inspection 15s: {inspectionEnabled ? 'BẬT' : 'TẮT'}
                </button>
                <button
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="neo-btn bg-white px-2.5 py-1 text-xs flex items-center gap-1"
                  title="Bật/tắt âm báo 8s & 12s"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              </div>
              {isGuest && (
                <span className="px-2.5 py-1 rounded-lg bg-[#fef08a] border-2 border-zinc-900 text-xs font-bold">
                  Chế độ Khách (Lưu tạm trên máy)
                </span>
              )}
            </div>

            {/* Big Tabular Display */}
            <div className="py-5 md:py-8 text-center flex-1 flex flex-col items-center justify-center">
              <div
                className={`text-7xl sm:text-8xl md:text-9xl font-mono font-black tab-nums leading-none transition-colors ${timerColor}`}
              >
                {mainDisplay}
              </div>
              <p className="text-[11px] md:text-sm font-bold text-zinc-600 mt-3 md:mt-4 px-2">
                {phase === 'IDLE' &&
                  (inspectionEnabled
                    ? 'Chạm / Space bắt đầu 15s Inspection • Giữ 0.3s để sẵn sàng'
                    : 'Giữ Chạm / Space 0.3s (Đỏ → Xanh), thả ra để chạy')}
                {phase === 'INSPECTING' && 'Đang quan sát! Giữ 0.3s để bắt đầu giải'}
                {phase === 'HOLDING' && 'Tiếp tục giữ...'}
                {phase === 'READY' && 'SẴN SÀNG! Thả tay để bắt đầu'}
                {phase === 'RUNNING' && 'Đang giải — Chạm bất kỳ để dừng'}
              </p>
            </div>

            {/* Quick Penalty Bar for Latest Solve */}
            <div
              className={`flex flex-wrap items-center justify-center gap-2 transition-opacity ${
                isFocusHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {latestSolve ? (
                <>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'OK')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'OK' ? 'bg-[#22c55e] text-zinc-900' : 'bg-white'
                    }`}
                  >
                    OK
                  </button>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'PLUS2')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'PLUS2' ? 'bg-[#f97316] text-white' : 'bg-white'
                    }`}
                  >
                    +2
                  </button>
                  <button
                    onClick={() => onUpdatePenalty(latestSolve.id, 'DNF')}
                    className={`neo-btn px-3.5 py-1.5 md:px-3 md:py-1 text-xs ${
                      latestSolve.penalty === 'DNF' ? 'bg-[#ef4444] text-white' : 'bg-white'
                    }`}
                  >
                    DNF
                  </button>
                  <button
                    onClick={() => onDeleteSolve(latestSolve.id)}
                    className="neo-btn bg-[#fee2e2] md:bg-white text-[#ef4444] px-3 py-1.5 md:py-1 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                </>
              ) : (
                <span className="text-xs font-bold text-zinc-500">Chưa có lượt giải nào trong session này</span>
              )}
            </div>
          </div>

          {/* Mobile 3-Pill Stats Strip (Visible immediately below timer without scrolling) */}
          <div
            className={`grid lg:hidden grid-cols-3 gap-2 text-center transition-opacity ${
              isFocusHidden ? 'opacity-20' : 'opacity-100'
            }`}
          >
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Ao5</div>
              <div className="font-mono text-base font-black text-[#ef4444] tab-nums">
                {formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf)}
              </div>
            </div>
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Ao12</div>
              <div className="font-mono text-base font-black text-[#2563eb] tab-nums">
                {formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf)}
              </div>
            </div>
            <div className="neo-card-sm p-2">
              <div className="text-[10px] font-bold text-zinc-500">Best</div>
              <div className="font-mono text-base font-black text-[#16a34a] tab-nums">
                {formatMs(stats.bestSingleMs)}
              </div>
            </div>
          </div>

          {/* Progress Chart Card */}
          <div
            className={`neo-card p-4 transition-opacity ${
              isFocusHidden ? 'opacity-20' : 'opacity-100'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#ef4444]" />
                <h3 className="text-sm font-black">Biểu đồ tiến bộ (30 lượt gần nhất)</h3>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] border border-zinc-900 inline-block" /> Single
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] border border-zinc-900 inline-block" /> Ao5
                </span>
              </div>
            </div>
            {chartData.length >= 2 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="n" tick={{ fontSize: 11, fontWeight: 700 }} />
                    <YAxis tick={{ fontSize: 11, fontWeight: 700 }} width={36} unit="s" />
                    <Tooltip
                      contentStyle={{
                        border: '2px solid #111827',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="single"
                      name="Single (s)"
                      stroke="#3b82f6"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#3b82f6', stroke: '#111827', strokeWidth: 1.5 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="ao5"
                      name="Ao5 (s)"
                      stroke="#ef4444"
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-28 flex items-center justify-center text-xs font-bold text-zinc-500 bg-[#fef9c3] rounded-xl border-2 border-dashed border-zinc-900">
                Giải ít nhất 2 lượt để hiển thị biểu đồ tiến bộ
              </div>
            )}
          </div>
        </div>

        {/* Right Bento Column: Stats + 2D Cube + Session & History (4 cols) */}
        <div
          className={`lg:col-span-4 flex flex-col gap-4 transition-opacity ${
            isFocusHidden ? 'opacity-20' : 'opacity-100'
          }`}
        >
          {/* Stats Grid (Desktop right column; mobile already shows 3-pill strip above) */}
          <div className="hidden lg:grid neo-card-yellow p-3.5 grid-cols-2 gap-2.5">
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Ao5 Hiện tại</div>
              <div className="text-xl font-mono font-black text-[#ef4444] tab-nums">
                {formatAverageDisplay(stats.currentAo5Ms, stats.currentAo5Dnf)}
              </div>
              <div className="text-[11px] font-bold text-zinc-500">Best: {formatMs(stats.bestAo5Ms)}</div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Ao12 Hiện tại</div>
              <div className="text-xl font-mono font-black text-[#2563eb] tab-nums">
                {formatAverageDisplay(stats.currentAo12Ms, stats.currentAo12Dnf)}
              </div>
              <div className="text-[11px] font-bold text-zinc-500">Best: {formatMs(stats.bestAo12Ms)}</div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Best Single</div>
              <div className="text-lg font-mono font-black text-[#16a34a] tab-nums">
                {formatMs(stats.bestSingleMs)}
              </div>
            </div>
            <div className="neo-card-sm p-2.5">
              <div className="text-xs font-bold text-zinc-600">Mean ({stats.totalSolves})</div>
              <div className="text-lg font-mono font-black text-zinc-900 tab-nums">
                {formatMs(stats.meanMs)}
              </div>
            </div>
          </div>

          {/* 2D Scramble Preview Card (Desktop inline; mobile opens via 2D button) */}
          <div className="hidden lg:flex neo-card p-3.5 flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-black uppercase tracking-wide">Mô phỏng 2D Scramble</span>
              <span className="text-[11px] font-bold text-zinc-500">Trắng trên • Xanh lá trước</span>
            </div>
            <CubeNet2D scramble={scramble} stickerSize={15} />
          </div>

          {/* Session Selector & Solve History */}
          <div className="neo-card p-3.5 flex flex-col flex-1 max-h-[340px]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <select
                value={activeSessionId}
                onChange={(e) => onSelectSession(e.target.value)}
                className="neo-input text-xs py-1.5 flex-1"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.solveCount})
                  </option>
                ))}
              </select>
              {!isGuest && (
                <>
                  <button
                    onClick={() => setAddingSession((v) => !v)}
                    className="neo-btn bg-[#22c55e] p-1.5"
                    title="Tạo session mới"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {sessions.length > 1 && !sessions.find((s) => s.id === activeSessionId)?.isDefault && (
                    <button
                      onClick={() => onDeleteSession(activeSessionId)}
                      className="neo-btn bg-white text-[#ef4444] p-1.5"
                      title="Xóa session hiện tại"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>

            {addingSession && (
              <form onSubmit={handleAddSession} className="flex gap-1.5 mb-2.5">
                <input
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  placeholder="Tên session mới..."
                  className="neo-input text-xs py-1 flex-1"
                  autoFocus
                />
                <button type="submit" className="neo-btn bg-[#3b82f6] text-white px-2.5 py-1 text-xs">
                  Lưu
                </button>
              </form>
            )}

            <div className="grid grid-cols-12 text-[11px] font-black text-zinc-500 px-2 pb-1 border-b-2 border-zinc-900">
              <span className="col-span-2">#</span>
              <span className="col-span-4">Time</span>
              <span className="col-span-3">Ao5</span>
              <span className="col-span-3 text-right">Ao12</span>
            </div>

            <div className="overflow-y-auto divide-y divide-zinc-200 flex-1 mt-1">
              {solves.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-zinc-500">
                  Bấm Space để bắt đầu lượt giải đầu tiên!
                </div>
              ) : (
                solves.map((s, i) => {
                  const num = solves.length - i;
                  const isBest = stats.bestSingleMs !== null && s.effectiveMs === stats.bestSingleMs;
                  return (
                    <div
                      key={s.id}
                      className="grid grid-cols-12 items-center px-2 py-1.5 text-xs font-mono hover:bg-[#fef9c3] group"
                    >
                      <span className="col-span-2 font-bold text-zinc-500">#{num}</span>
                      <span
                        className={`col-span-4 font-black tab-nums ${
                          s.penalty === 'DNF'
                            ? 'text-[#ef4444]'
                            : isBest
                              ? 'text-[#16a34a]'
                              : 'text-zinc-900'
                        }`}
                      >
                        {formatSolveDisplay(s.effectiveMs, s.penalty)}
                      </span>
                      <span className="col-span-3 tab-nums text-zinc-700">
                        {formatAverageDisplay(s.ao5Ms, s.ao5Dnf)}
                      </span>
                      <div className="col-span-3 flex items-center justify-end gap-1">
                        <span className="tab-nums text-zinc-500 group-hover:hidden">
                          {formatAverageDisplay(s.ao12Ms, s.ao12Dnf)}
                        </span>
                        <button
                          onClick={() => onDeleteSolve(s.id)}
                          className="hidden group-hover:inline-flex text-[#ef4444] hover:scale-110"
                          title="Xóa lượt này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile 2D Cube Popup */}
      {showMobileCube && (
        <div
          className="fixed inset-0 z-50 md:hidden flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowMobileCube(false)}
        >
          <div
            className="neo-card p-4 w-full max-w-xs space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase">Mô phỏng 2D Scramble</span>
              <button
                onClick={() => setShowMobileCube(false)}
                className="neo-btn bg-white p-1"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 font-mono text-xs font-bold text-center">
              {scramble}
            </div>
            <div className="flex justify-center py-1">
              <CubeNet2D scramble={scramble} stickerSize={16} />
            </div>
            <p className="text-[11px] font-bold text-zinc-500 text-center">
              Trắng trên • Xanh lá trước
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
