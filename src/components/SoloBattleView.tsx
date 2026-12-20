import { useCallback, useEffect, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { Swords, Copy, Check, LogOut, Trophy, History, Globe, Monitor } from 'lucide-react';
import { api, getStoredToken } from '../lib/api';
import { evaluateWcaAo5, formatAo5Value } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import { useWcaTimer, type TimerPhase } from '../hooks/useWcaTimer';
import { useSoloMedia } from '../hooks/useSoloMedia';
import { CubeNet2D } from './CubeNet2D';
import { LocalSoloView } from './LocalSoloView';
import { SoloVideoSpotlight } from './SoloVideoSpotlight';
import type { MatchHistoryDto, SoloRoomSnapshot, SolvePenalty, UserDto } from '../types/api';

interface SoloBattleViewProps {
  user: UserDto | null;
  onRequireLogin: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  SCRAMBLING: 'Đang tráo',
  INSPECTING: 'Đang quan sát (15s)',
  SOLVING: 'Đang giải...',
  DONE: '✓ Đã xong (ẩn giờ)',
};

function extractHubError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const idx = err.message.indexOf('HubException:');
  if (idx !== -1) {
    const cleaned = err.message.slice(idx + 'HubException:'.length).trim();
    if (cleaned) return cleaned;
  }
  return err.message;
}

export function SoloBattleView({ user, onRequireLogin }: SoloBattleViewProps) {
  const [soloMode, setSoloMode] = useState<'online' | 'local'>(() => (user ? 'online' : 'local'));
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<SoloRoomSnapshot | null>(null);
  const [format, setFormat] = useState<'FIRST_TO_5' | 'BO5' | 'AO5'>('FIRST_TO_5');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<MatchHistoryDto[]>([]);
  const [hubConn, setHubConn] = useState<signalR.HubConnection | null>(null);

  const connRef = useRef<signalR.HubConnection | null>(null);
  const roomRef = useRef<SoloRoomSnapshot | null>(null);
  roomRef.current = room;

  const userId = user?.id ?? null;

  const loadHistory = useCallback(async () => {
    if (!userId) return;
    try {
      const data = await api.getMatchHistory();
      setHistory(data);
    } catch {
      // ignore if offline
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void loadHistory();

    const apiBase = import.meta.env.VITE_API_URL || '';
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${apiBase}/hubs/solo`, {
        accessTokenFactory: () => getStoredToken() || '',
      })
      .withAutomaticReconnect()
      .build();

    connection.on('RoomStateUpdated', (snapshot: SoloRoomSnapshot) => {
      setRoom(snapshot);
      if (snapshot.status === 'FINISHED') {
        void loadHistory();
      }
    });

    connection.onreconnected(async () => {
      setConnected(true);
      const activeRoom = roomRef.current;
      if (activeRoom && activeRoom.status !== 'FINISHED') {
        try {
          const snap = await connection.invoke<SoloRoomSnapshot>('JoinRoom', activeRoom.roomCode);
          setRoom(snap);
          setError(null);
        } catch {
          setRoom(null);
          setError('Phòng trước đó không còn tồn tại (đã hết hạn hoặc máy chủ vừa khởi động lại).');
        }
      }
    });
    connection.onclose(() => setConnected(false));

    connection
      .start()
      .then(() => {
        setConnected(true);
        setError(null);
      })
      .catch(() => {
        setConnected(false);
        setError('Không thể kết nối SignalR Hub (/hubs/solo). Kiểm tra Backend đã chạy chưa.');
      });

    connRef.current = connection;
    setHubConn(connection);
    return () => {
      void connection.stop();
      connRef.current = null;
      setHubConn(null);
    };
  }, [userId, loadHistory]);

  const meInRoom =
    room && user
      ? room.player1.userId === user.id
        ? room.player1
        : room.player2?.userId === user.id
          ? room.player2
          : null
      : null;

  const opponentInRoom =
    room && user
      ? room.player1.userId === user.id
        ? room.player2
        : room.player1
      : null;

  const isRoomAo5 = room?.format === 'AO5';
  const amIPlayer1 = Boolean(room && user && room.player1.userId === user.id);
  const myAo5Summary =
    isRoomAo5 && room
      ? evaluateWcaAo5(room.rounds.map((r) => (amIPlayer1 ? r.p1EffectiveMs : r.p2EffectiveMs)))
      : null;
  const oppAo5Summary =
    isRoomAo5 && room
      ? evaluateWcaAo5(room.rounds.map((r) => (amIPlayer1 ? r.p2EffectiveMs : r.p1EffectiveMs)))
      : null;
  const myAo5FinishedMs = room ? (amIPlayer1 ? room.p1Ao5Ms : room.p2Ao5Ms) : null;
  const oppAo5FinishedMs = room ? (amIPlayer1 ? room.p2Ao5Ms : room.p1Ao5Ms) : null;

  const canTimerRun =
    !!room &&
    room.status === 'IN_PROGRESS' &&
    !!meInRoom &&
    !meInRoom.submittedCurrentRound;

  const soloMedia = useSoloMedia({
    connection: hubConn,
    roomCode: room?.roomCode ?? null,
    hasOpponent: Boolean(opponentInRoom),
    isInitiator: amIPlayer1,
  });

  const handlePhaseChange = useCallback((phase: TimerPhase) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current || activeRoom.status !== 'IN_PROGRESS') return;
    if (phase === 'INSPECTING') {
      void connRef.current.invoke('UpdateStatus', activeRoom.roomCode, 'INSPECTING').catch(() => {});
    } else if (phase === 'RUNNING') {
      void connRef.current.invoke('UpdateStatus', activeRoom.roomCode, 'SOLVING').catch(() => {});
    }
  }, []);

  const handleSoloFinish = useCallback(async (rawMs: number, penalty: SolvePenalty) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    try {
      await connRef.current.invoke('SubmitSolve', activeRoom.roomCode, rawMs, penalty);
    } catch (err) {
      setError(extractHubError(err, 'Lỗi gửi kết quả.'));
    }
  }, []);

  const {
    phase,
    elapsedMs,
    inspectionLeft,
    handlePressDown,
    handlePressUp,
  } = useWcaTimer({
    inspectionEnabled: true,
    soundEnabled: true,
    disabled: !canTimerRun,
    onPhaseChange: handlePhaseChange,
    onFinish: handleSoloFinish,
  });

  async function handleCreateRoom() {
    if (!connRef.current) return;
    setError(null);
    try {
      const snap = await connRef.current.invoke<SoloRoomSnapshot>('CreateRoom', format);
      setRoom(snap);
    } catch (err) {
      setError(extractHubError(err, 'Không thể tạo phòng.'));
    }
  }

  async function handleJoinRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleanedCode = joinCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!connRef.current || !cleanedCode) return;
    setError(null);
    try {
      const snap = await connRef.current.invoke<SoloRoomSnapshot>('JoinRoom', cleanedCode);
      setRoom(snap);
      setJoinCode('');
    } catch (err) {
      setError(extractHubError(err, 'Không thể vào phòng.'));
    }
  }

  async function handleLeaveRoom() {
    soloMedia.stopAllMedia();
    if (connRef.current && room) {
      await connRef.current.invoke('LeaveRoom', room.roomCode).catch(() => {});
    }
    setRoom(null);
  }

  function copyCode() {
    if (!room) return;
    void navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const modeSwitcher = (
    <div className="neo-card p-2 flex items-center gap-2">
      <button
        type="button"
        onClick={() => setSoloMode('online')}
        className={`neo-btn flex-1 py-2 px-3 text-xs flex items-center justify-center gap-1.5 ${
          soloMode === 'online' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-900'
        }`}
      >
        <Globe className="w-4 h-4" /> Solo Online (Mã phòng)
      </button>
      <button
        type="button"
        onClick={() => setSoloMode('local')}
        className={`neo-btn flex-1 py-2 px-3 text-xs flex items-center justify-center gap-1.5 ${
          soloMode === 'local' ? 'bg-[#ef4444] text-white' : 'bg-white text-zinc-900'
        }`}
      >
        <Monitor className="w-4 h-4" /> Solo cùng 1 máy (2 người)
      </button>
    </div>
  );

  if (soloMode === 'local') {
    return (
      <div className="space-y-4">
        {modeSwitcher}
        <LocalSoloView user={user} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        {modeSwitcher}
        <div className="neo-card p-8 text-center space-y-3">
          <div className="inline-flex p-3 rounded-2xl bg-[#ef4444] text-white border-2 border-zinc-900">
            <Swords className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black">Solo Đối Đầu 1v1 Online</h2>
          <p className="text-xs font-bold text-zinc-600 max-w-md mx-auto">
            Đăng nhập để tạo phòng có mã mời, đấu cùng scramble thời gian thực với bạn bè trên 2 thiết bị khác nhau. Hoặc chuyển sang tab <strong>Solo cùng 1 máy</strong> để chơi ngay không cần đăng nhập!
          </p>
          <button onClick={onRequireLogin} className="neo-btn bg-[#ef4444] text-white px-5 py-2.5 text-xs">
            Đăng nhập để vào đấu trường Online
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!room && modeSwitcher}
      {error && (
        <div className="neo-card p-3.5 bg-[#fee2e2] text-xs font-bold text-[#991b1b]">{error}</div>
      )}

      {!room ? (
        /* Lobby: Create or Join Room */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="neo-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black flex items-center gap-2">
                <Swords className="w-5 h-5 text-[#ef4444]" /> Tạo phòng Solo 1v1
              </h2>
              <span
                className={`px-2 py-0.5 rounded-lg border-2 border-zinc-900 text-[11px] font-black ${
                  connected ? 'bg-[#22c55e]' : 'bg-zinc-200'
                }`}
              >
                {connected ? '● ONLINE' : '○ OFFLINE'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-extrabold mb-1.5">Chọn thể thức thi đấu</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'FIRST_TO_5', label: 'First to 5' },
                  { id: 'BO5', label: 'BO5 (Chạm 3)' },
                  { id: 'AO5', label: 'Ao5 (WCA 5 ván)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id as 'FIRST_TO_5' | 'BO5' | 'AO5')}
                    className={`neo-btn py-2 text-xs ${
                      format === opt.id ? 'bg-[#facc15] text-zinc-900' : 'bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {format === 'AO5' && (
                <p className="text-[11px] font-bold text-zinc-600 mt-1.5">
                  Chuẩn WCA: Đấu đủ 5 ván, bỏ 1 nhanh nhất &amp; 1 chậm nhất, lấy trung bình 3 ván giữa (hòa Ao5 xét Best Single).
                </p>
              )}
            </div>

            <button
              onClick={handleCreateRoom}
              disabled={!connected}
              className="neo-btn w-full py-3 bg-[#ef4444] text-white text-sm"
            >
              Tạo phòng &amp; Lấy mã mời
            </button>
          </div>

          <div className="neo-card-yellow p-5 space-y-4">
            <h2 className="text-lg font-black">Tham gia bằng mã phòng</h2>
            <p className="text-xs font-bold text-zinc-700">
              Nhập mã 6 ký tự từ đối thủ để vào phòng và nhận chung Scramble ngay lập tức.
            </p>
            <form onSubmit={handleJoinRoom} className="space-y-3">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
                placeholder="VD: RBK492"
                maxLength={8}
                className="neo-input w-full font-mono text-lg tracking-widest uppercase text-center"
              />
              <button
                type="submit"
                disabled={!connected || !joinCode.trim()}
                className="neo-btn w-full py-3 bg-[#3b82f6] text-white text-sm"
              >
                Vào phòng chiến ngay
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Active 1v1 Battle Arena — Mẫu 03: Opponent Spotlight + Self PiP */
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 items-stretch">
            {/* Left Column (7 cols): Room Bar + Scoreboard + Scramble + Timer */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              {/* Compact Room & Score Header Bar */}
              <div className="neo-card p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-lg bg-[#ef4444] text-white border-2 border-zinc-900 font-mono font-black text-xs">
                    #{room.roomCode}
                  </span>
                  <button onClick={copyCode} className="neo-btn bg-white px-2 py-1 text-[11px] flex items-center gap-1">
                    {copied ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Đã chép' : 'Chép mã'}
                  </button>
                  <span className="text-[11px] font-black text-zinc-600">
                    {isRoomAo5 ? 'Ao5' : room.format} • Ván {isRoomAo5 ? `${Math.min(room.currentRound, 5)}/5` : room.currentRound}
                  </span>
                </div>

                {room.status !== 'WAITING' && (
                  <div className="flex items-center gap-2 font-mono font-black text-sm px-2.5 py-1 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 tab-nums">
                    <span className="text-[#16a34a] truncate max-w-[90px]">{meInRoom?.displayName ?? 'Bạn'}</span>
                    <span className="text-lg text-[#16a34a]">
                      {isRoomAo5 && myAo5Summary
                        ? myAo5Summary.count === 5
                          ? formatAo5Value(myAo5FinishedMs, myAo5Summary.isDnf)
                          : `${myAo5Summary.count}/5`
                        : meInRoom?.score ?? 0}
                    </span>
                    <span className="text-zinc-400">:</span>
                    <span className="text-lg text-[#dc2626]">
                      {isRoomAo5 && oppAo5Summary
                        ? oppAo5Summary.count === 5
                          ? formatAo5Value(oppAo5FinishedMs, oppAo5Summary.isDnf)
                          : `${oppAo5Summary.count}/5`
                        : opponentInRoom?.score ?? 0}
                    </span>
                    <span className="text-[#dc2626] truncate max-w-[90px]">{opponentInRoom?.displayName ?? '...'}</span>
                  </div>
                )}

                <button
                  onClick={handleLeaveRoom}
                  className="neo-btn bg-white text-[#ef4444] px-2.5 py-1 text-xs flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Rời
                </button>
              </div>

              {room.status === 'WAITING' ? (
                <div className="neo-card-yellow p-8 text-center flex-1 flex flex-col items-center justify-center space-y-3">
                  <div className="text-sm font-black uppercase">Đang chờ đối thủ vào phòng...</div>
                  <div className="text-4xl font-mono font-black tracking-widest">{room.roomCode}</div>
                  <p className="text-xs font-bold text-zinc-700 max-w-md">
                    Gửi mã trên cho bạn bè để bắt đầu trận Solo 1v1! Bạn có thể bật sẵn Cam &amp; Mic ở khung bên phải để kiểm tra góc quay tay trước khi đấu.
                  </p>
                </div>
              ) : (
                /* Main Battle Card */
                <div className="neo-card p-4 md:p-5 flex-1 flex flex-col items-center justify-between gap-3 md:gap-4">
                  {room.status === 'FINISHED' ? (
                    <div className="py-8 text-center space-y-3 my-auto">
                      <Trophy className="w-12 h-12 mx-auto text-[#facc15]" />
                      <h3 className="text-2xl font-black">
                        {room.winnerId === user.id
                          ? 'CHÚC MỪNG! BẠN ĐÃ CHIẾN THẮNG!'
                          : room.winnerId === null
                            ? 'TRẬN ĐẤU HÒA!'
                            : 'BẠN ĐÃ THUA TRẬN NÀY!'}
                      </h3>
                      {room.format === 'AO5' && myAo5Summary && oppAo5Summary && (
                        <div className="space-y-1">
                          <p className="text-lg font-mono font-black tab-nums">
                            Ao5: {formatAo5Value(myAo5FinishedMs, myAo5Summary.isDnf)} vs{' '}
                            {formatAo5Value(oppAo5FinishedMs, oppAo5Summary.isDnf)}
                          </p>
                          <p className="text-[11px] font-bold text-zinc-600">
                            Chuẩn WCA: bỏ 1 nhanh nhất &amp; 1 chậm nhất, trung bình 3 ván giữa (hòa Ao5 xét Best Single).
                          </p>
                        </div>
                      )}
                      <button onClick={handleLeaveRoom} className="neo-btn bg-[#3b82f6] text-white px-5 py-2 text-xs">
                        Quay lại sảnh Solo
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="w-full p-2.5 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 text-center font-mono font-extrabold text-sm">
                        {room.currentScramble}
                      </div>

                      <div
                        onPointerDown={handlePressDown}
                        onPointerUp={handlePressUp}
                        className="w-full py-5 md:py-7 text-center select-none touch-none cursor-pointer"
                      >
                        <div
                          className={`text-6xl md:text-7xl font-mono font-black tab-nums ${
                            phase === 'HOLDING'
                              ? 'text-[#ef4444]'
                              : phase === 'READY'
                                ? 'text-[#16a34a]'
                                : phase === 'INSPECTING'
                                  ? 'text-[#f97316]'
                                  : 'text-zinc-900'
                          }`}
                        >
                          {meInRoom?.submittedCurrentRound
                            ? 'DONE'
                            : phase === 'INSPECTING'
                              ? `${Math.max(0, inspectionLeft)}`
                              : formatMs(phase === 'HOLDING' || phase === 'READY' ? 0 : elapsedMs)}
                        </div>
                        <p className="text-xs font-bold text-zinc-600 mt-2">
                          {meInRoom?.submittedCurrentRound
                            ? 'Đã gửi kết quả! Đang chờ đối thủ hoàn thành...'
                            : 'Nhấn Space / Chạm để bắt đầu Inspection 15s & bấm giờ'}
                        </p>
                      </div>

                      {/* Ao5 Compact Strip when format === AO5 */}
                      {isRoomAo5 && myAo5Summary && oppAo5Summary && (
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="p-2 rounded-xl bg-[#dcfce7] border-2 border-zinc-900 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-black">
                              <span>BẠN ({meInRoom?.displayName})</span>
                              {myAo5Summary.count === 4 && (
                                <span className="font-mono">
                                  BPA {formatAo5Value(myAo5Summary.bpaMs, myAo5Summary.bpaDnf)} • WPA {formatAo5Value(myAo5Summary.wpaMs, myAo5Summary.wpaDnf)}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {[0, 1, 2, 3, 4].map((idx) => {
                                const r = room.rounds[idx];
                                const eff = r ? (amIPlayer1 ? r.p1EffectiveMs : r.p2EffectiveMs) : undefined;
                                const pen = r ? (amIPlayer1 ? r.p1Penalty : r.p2Penalty) : 'OK';
                                const dropped =
                                  myAo5Summary.count === 5 &&
                                  (myAo5Summary.bestIndex === idx || myAo5Summary.worstIndex === idx);
                                const txt = r ? formatSolveDisplay(eff ?? null, pen) : `#${idx + 1}`;
                                return (
                                  <div
                                    key={idx}
                                    className={`px-1 py-0.5 rounded border border-zinc-900 font-mono text-[10px] font-black text-center truncate ${
                                      !r ? 'bg-white/60 text-zinc-400' : dropped ? 'bg-zinc-200 text-zinc-500 line-through' : 'bg-white'
                                    }`}
                                  >
                                    {dropped ? `(${txt})` : txt}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="p-2 rounded-xl bg-[#fee2e2] border-2 border-zinc-900 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-black">
                              <span>ĐỐI THỦ ({opponentInRoom?.displayName ?? '...'})</span>
                              {oppAo5Summary.count === 4 && (
                                <span className="font-mono">
                                  BPA {formatAo5Value(oppAo5Summary.bpaMs, oppAo5Summary.bpaDnf)} • WPA {formatAo5Value(oppAo5Summary.wpaMs, oppAo5Summary.wpaDnf)}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {[0, 1, 2, 3, 4].map((idx) => {
                                const r = room.rounds[idx];
                                const eff = r ? (amIPlayer1 ? r.p2EffectiveMs : r.p1EffectiveMs) : undefined;
                                const pen = r ? (amIPlayer1 ? r.p2Penalty : r.p1Penalty) : 'OK';
                                const dropped =
                                  oppAo5Summary.count === 5 &&
                                  (oppAo5Summary.bestIndex === idx || oppAo5Summary.worstIndex === idx);
                                const txt = r ? formatSolveDisplay(eff ?? null, pen) : `#${idx + 1}`;
                                return (
                                  <div
                                    key={idx}
                                    className={`px-1 py-0.5 rounded border border-zinc-900 font-mono text-[10px] font-black text-center truncate ${
                                      !r ? 'bg-white/60 text-zinc-400' : dropped ? 'bg-zinc-200 text-zinc-500 line-through' : 'bg-white'
                                    }`}
                                  >
                                    {dropped ? `(${txt})` : txt}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Bottom Status + CubeNet2D Row (Mẫu 03) */}
                      <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="px-2.5 py-1 rounded-lg bg-[#dcfce7] border-2 border-zinc-900 text-[11px] font-black">
                          Bạn: {STATUS_LABELS[meInRoom?.status ?? 'SCRAMBLING']}
                        </div>
                        <CubeNet2D scramble={room.currentScramble} stickerSize={11} />
                        <div className="px-2.5 py-1 rounded-lg bg-[#fee2e2] border-2 border-zinc-900 text-[11px] font-black">
                          {opponentInRoom?.displayName ?? 'Đối thủ'}: {STATUS_LABELS[opponentInRoom?.status ?? 'SCRAMBLING']}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Column (5 cols): Opponent Spotlight + Self PiP + Media Dock */}
            <div className="lg:col-span-5">
              <SoloVideoSpotlight
                media={soloMedia}
                myName={meInRoom?.displayName ?? user.displayName}
                opponentName={opponentInRoom?.displayName ?? null}
                myStatusLabel={STATUS_LABELS[meInRoom?.status ?? 'SCRAMBLING']}
                opponentStatusLabel={opponentInRoom ? STATUS_LABELS[opponentInRoom.status] : undefined}
              />
            </div>
          </div>

          {/* Rounds Log */}
          {room.rounds.length > 0 && (
            <div className="neo-card p-4">
              <h3 className="text-xs font-black uppercase mb-2">Diễn biến các ván</h3>
              <div className="space-y-1.5 text-xs font-mono">
                {room.rounds.map((r) => (
                  <div
                    key={r.roundNumber}
                    className="flex flex-wrap items-center justify-between px-3 py-2 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 font-bold"
                  >
                    <span>Ván #{r.roundNumber}</span>
                    <span>
                      {room.player1.displayName}: <strong>{formatSolveDisplay(r.p1EffectiveMs, r.p1Penalty)}</strong> vs{' '}
                      {room.player2?.displayName}: <strong>{formatSolveDisplay(r.p2EffectiveMs, r.p2Penalty)}</strong>
                    </span>
                    <span className="text-[#16a34a]">
                      {r.winnerId === null
                        ? 'Hòa'
                        : r.winnerId === room.player1.userId
                          ? `${room.player1.displayName} thắng`
                          : `${room.player2?.displayName} thắng`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Match History */}
      {history.length > 0 && (
        <div className="neo-card p-4">
          <h3 className="text-sm font-black flex items-center gap-1.5 mb-3">
            <History className="w-4 h-4" /> Lịch sử đối đầu gần đây
          </h3>
          <div className="space-y-2 text-xs">
            {history.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 border-2 border-zinc-900 font-bold"
              >
                <span className="font-mono text-zinc-500">#{m.roomCode} ({m.format})</span>
                <span>
                  {m.player1Name}{' '}
                  <strong className="font-mono text-sm mx-1">
                    {m.player1Score} - {m.player2Score}
                  </strong>{' '}
                  {m.player2Name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border border-zinc-900 ${
                    m.winnerId === user.id ? 'bg-[#22c55e]' : m.winnerId ? 'bg-[#fee2e2]' : 'bg-zinc-200'
                  }`}
                >
                  {m.winnerId === user.id ? 'THẮNG' : m.winnerId ? 'THUA' : 'HÒA'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
