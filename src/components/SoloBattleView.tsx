import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Swords,
  Copy,
  Check,
  LogOut,
  Trophy,
  History,
  Globe,
  Monitor,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  SwitchCamera,
  Eye,
  Share2,
  RotateCcw,
  MessageCircle,
  UserPlus,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { api } from '../lib/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { evaluateWcaAo5, formatAo5Value } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import { copyShareCardToClipboard, downloadShareCard } from '../lib/shareCard';
import { playBeep } from '../lib/sound';
import { useWcaTimer, type TimerPhase } from '../hooks/useWcaTimer';
import { useSoloMedia } from '../hooks/useSoloMedia';
import { CubeNet2D } from './CubeNet2D';
import { LocalSoloView } from './LocalSoloView';
import { SoloBroadcastCamCard } from './SoloBroadcastCamCard';
import { SoloChatPanel, SOLO_STICKER_PACK } from './SoloChatPanel';
import { SoloFriendsPanel } from './SoloFriendsPanel';
import type {
  FriendItemDto,
  MatchHistoryDto,
  SoloChatMessage,
  SoloRoomSnapshot,
  SolvePenalty,
  UserDto,
} from '../types/api';

const QUICK_STICKERS = SOLO_STICKER_PACK.slice(0, 4);

interface SoloBattleViewProps {
  user: UserDto | null;
  onRequireLogin: () => void;
  initialWatchCode?: string | null;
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

export function SoloBattleView({ user, onRequireLogin, initialWatchCode }: SoloBattleViewProps) {
  const {
    connection,
    connectionState,
    connected,
    reconnectNow,
    friendsOverview,
    friendsLoading,
    refreshFriends,
    pendingAutoJoinCode,
    consumeAutoJoinCode,
  } = useRealtime();

  const [soloMode, setSoloMode] = useState<'online' | 'local'>(() => (user || initialWatchCode ? 'online' : 'local'));
  const [room, setRoom] = useState<SoloRoomSnapshot | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [format, setFormat] = useState<'FIRST_TO_5' | 'BO5' | 'AO5'>('FIRST_TO_5');
  const [joinCode, setJoinCode] = useState(() => initialWatchCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [watchLinkCopied, setWatchLinkCopied] = useState(false);
  const [shareDone, setShareDone] = useState(false);
  const [history, setHistory] = useState<MatchHistoryDto[]>([]);
  const [myReaction, setMyReaction] = useState<string | null>(null);
  const [oppReaction, setOppReaction] = useState<string | null>(null);

  // Phase 3 UX states
  const [oppDisconnectedSec, setOppDisconnectedSec] = useState<number | null>(null);
  const [pendingSolve, setPendingSolve] = useState<{
    roomCode: string;
    rawMs: number;
    penalty: SolvePenalty;
  } | null>(null);

  // In-match chat state
  const [chatMessages, setChatMessages] = useState<SoloChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(true);
  const [unreadChat, setUnreadChat] = useState(0);

  // Rematch state
  const [rematchFormat, setRematchFormat] = useState<'FIRST_TO_5' | 'BO5' | 'AO5'>('FIRST_TO_5');
  const [rematchBusy, setRematchBusy] = useState(false);

  // Friends & online invites state
  const [invitedUserIds, setInvitedUserIds] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [addingOppFriend, setAddingOppFriend] = useState(false);

  const connRef = useRef(connection);
  const roomRef = useRef<SoloRoomSnapshot | null>(null);
  const pendingSolveRef = useRef<{ roomCode: string; rawMs: number; penalty: SolvePenalty } | null>(null);
  const lastStickerAtRef = useRef<number>(0);
  const chatOpenRef = useRef<boolean>(true);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const myReactTimerRef = useRef<number | null>(null);
  const oppReactTimerRef = useRef<number | null>(null);
  connRef.current = connection;
  roomRef.current = room;
  pendingSolveRef.current = pendingSolve;
  chatOpenRef.current = chatOpen;

  const userId = user?.id ?? null;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 4000);
  }, []);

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
  }, [userId, loadHistory]);

  // Subscribe to room-level events on the shared global SignalR connection
  useEffect(() => {
    if (!connection || !userId) return;

    const onRoomStateUpdated = (snapshot: SoloRoomSnapshot) => {
      const prev = roomRef.current;
      setRoom(snapshot);
      setRematchFormat(snapshot.format);
      if (snapshot.chatMessages) {
        setChatMessages(snapshot.chatMessages);
      }
      if (snapshot.status === 'IN_PROGRESS') {
        setInvitedUserIds({});
        if (prev?.status === 'WAITING') {
          try { playBeep(740, 90, 2); } catch {}
        }
      }
      if (snapshot.status === 'FINISHED') {
        setOppDisconnectedSec(null);
        void loadHistory();
      }
    };

    const onRoomChatMessage = (msg: SoloChatMessage) => {
      setChatMessages((prev) => {
        if (prev.some((x) => x.id === msg.id)) return prev;
        // Replace matching optimistic message if present
        const filtered = prev.filter(
          (x) => !(x.id.startsWith('opt-') && x.senderId === msg.senderId && x.content === msg.content)
        );
        return [...filtered.slice(-99), msg];
      });
      if (!chatOpenRef.current && msg.senderId.toLowerCase() !== userId.toLowerCase()) {
        setUnreadChat((c) => c + 1);
      }
    };

    const onRoomReaction = (fromUserId: string, reactionText: string) => {
      if (fromUserId.toLowerCase() === userId.toLowerCase()) {
        setMyReaction(reactionText);
        if (myReactTimerRef.current) window.clearTimeout(myReactTimerRef.current);
        myReactTimerRef.current = window.setTimeout(() => setMyReaction(null), 2400);
      } else {
        setOppReaction(reactionText);
        if (oppReactTimerRef.current) window.clearTimeout(oppReactTimerRef.current);
        oppReactTimerRef.current = window.setTimeout(() => setOppReaction(null), 2400);
      }
    };

    const onRoomInviteDeclined = (roomCode: string, friendUserId: string, friendName: string) => {
      setInvitedUserIds((prev) => {
        const next = { ...prev };
        delete next[friendUserId];
        return next;
      });
      showNotice(`${friendName} đã từ chối lời mời vào phòng #${roomCode}.`);
    };

    const onOpponentConnectionChanged = (
      otherUserId: string,
      isDisconnected: boolean,
      graceSeconds: number
    ) => {
      if (otherUserId.toLowerCase() === userId.toLowerCase()) return;
      setOppDisconnectedSec(isDisconnected ? graceSeconds || 45 : null);
      if (!isDisconnected) {
        showNotice('Đối thủ đã kết nối lại!');
      }
    };

    connection.on('RoomStateUpdated', onRoomStateUpdated);
    connection.on('RoomChatMessage', onRoomChatMessage);
    connection.on('RoomReaction', onRoomReaction);
    connection.on('RoomInviteDeclined', onRoomInviteDeclined);
    connection.on('OpponentConnectionChanged', onOpponentConnectionChanged);

    return () => {
      connection.off('RoomStateUpdated', onRoomStateUpdated);
      connection.off('RoomChatMessage', onRoomChatMessage);
      connection.off('RoomReaction', onRoomReaction);
      connection.off('RoomInviteDeclined', onRoomInviteDeclined);
      connection.off('OpponentConnectionChanged', onOpponentConnectionChanged);
    };
  }, [connection, userId, loadHistory, showNotice]);

  // Auto-rejoin active room & flush pending solve when connection transitions back to connected
  useEffect(() => {
    if (!connected || !connection) return;
    const activeRoom = roomRef.current;
    if (activeRoom && activeRoom.status !== 'FINISHED') {
      const method = isSpectator ? 'WatchRoom' : 'JoinRoom';
      connection
        .invoke<SoloRoomSnapshot>(method, activeRoom.roomCode)
        .then(async (snap) => {
          setRoom(snap);
          if (snap.chatMessages) setChatMessages(snap.chatMessages);
          setError(null);
          const pending = pendingSolveRef.current;
          if (pending && pending.roomCode === snap.roomCode) {
            try {
              await connection.invoke('SubmitSolve', pending.roomCode, pending.rawMs, pending.penalty);
              setPendingSolve(null);
              showNotice('Đã tự động gửi kết quả ván vừa rồi sau khi nối lại mạng!');
            } catch {
              // ignore if round already resolved
              setPendingSolve(null);
            }
          }
        })
        .catch(() => {
          setRoom(null);
          setError('Phòng trước đó không còn tồn tại (đã hết hạn hoặc máy chủ vừa khởi động lại).');
        });
    }
  }, [connected, connection, isSpectator, showNotice]);

  // Initial watch code support
  useEffect(() => {
    if (!connected || !connection || !initialWatchCode || roomRef.current) return;
    connection
      .invoke<SoloRoomSnapshot>('WatchRoom', initialWatchCode)
      .then((snap) => {
        setRoom(snap);
        if (snap.chatMessages) setChatMessages(snap.chatMessages);
        setIsSpectator(true);
      })
      .catch((err) => {
        setError(extractHubError(err, 'Không tìm thấy phòng để xem trực tiếp.'));
      });
  }, [connected, connection, initialWatchCode]);

  // Auto-join room when user accepted an invite from GlobalInviteToast
  useEffect(() => {
    if (!connected || !connection || !pendingAutoJoinCode) return;
    const code = consumeAutoJoinCode();
    if (!code) return;
    setSoloMode('online');
    setError(null);
    (async () => {
      try {
        if (roomRef.current) {
          await connection.invoke('LeaveRoom', roomRef.current.roomCode).catch(() => {});
        }
        const snap = await connection.invoke<SoloRoomSnapshot>('JoinRoom', code);
        setIsSpectator(false);
        setRoom(snap);
        setRematchFormat(snap.format);
        setChatMessages(snap.chatMessages ?? []);
        setUnreadChat(0);
      } catch (err) {
        setError(extractHubError(err, 'Không thể vào phòng được mời (phòng có thể đã đủ người hoặc đóng).'));
      }
    })();
  }, [connected, connection, pendingAutoJoinCode, consumeAutoJoinCode]);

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
    connection,
    roomCode: room?.roomCode ?? null,
    hasOpponent: Boolean(opponentInRoom),
    isInitiator: amIPlayer1,
  });

  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    if (el.srcObject !== soloMedia.remoteStream) {
      el.srcObject = soloMedia.remoteStream;
    }
    el.muted = soloMedia.speakerMuted;
    if (soloMedia.remoteStream) {
      void el.play().catch(() => {});
    }
  }, [soloMedia.remoteStream, soloMedia.speakerMuted]);

  const handleSendChatMessage = useCallback(
    async (content: string, kind: 'text' | 'sticker') => {
      const activeRoom = roomRef.current;
      const trimmed = content.trim();
      if (!activeRoom || !connRef.current || !trimmed || !user) return;

      // 400ms cooldown on stickers to prevent spam
      if (kind === 'sticker') {
        const now = Date.now();
        if (now - lastStickerAtRef.current < 400) return;
        lastStickerAtRef.current = now;
      }

      // Optimistic local echo for 0ms perceived latency
      const optId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimistic: SoloChatMessage = {
        id: optId,
        senderId: user.id,
        senderName: user.displayName,
        content: trimmed,
        kind,
        sentAtUtc: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev.slice(-99), optimistic]);

      try {
        await connRef.current.invoke('SendChatMessage', activeRoom.roomCode, trimmed, kind);
      } catch (err) {
        setChatMessages((prev) => prev.filter((x) => x.id !== optId));
        setError(extractHubError(err, 'Không thể gửi tin nhắn.'));
      }
    },
    [user]
  );

  const handleRequestRematch = useCallback(async () => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setRematchBusy(true);
    setError(null);
    try {
      await connRef.current.invoke('RequestRematch', activeRoom.roomCode, rematchFormat);
    } catch (err) {
      setError(extractHubError(err, 'Không thể yêu cầu đấu lại.'));
    } finally {
      setRematchBusy(false);
    }
  }, [rematchFormat]);

  const handleCancelRematch = useCallback(async () => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    try {
      await connRef.current.invoke('CancelRematch', activeRoom.roomCode);
    } catch {
      // ignore
    }
  }, []);

  const handleInviteFriend = useCallback(
    async (friend: FriendItemDto) => {
      if (!connRef.current) return;
      setError(null);
      try {
        let targetRoomCode = roomRef.current?.roomCode;
        // If not in a room yet, auto-create a room first then invite!
        if (!targetRoomCode) {
          const snap = await connRef.current.invoke<SoloRoomSnapshot>('CreateRoom', format);
          setRoom(snap);
          setRematchFormat(snap.format);
          setChatMessages(snap.chatMessages ?? []);
          targetRoomCode = snap.roomCode;
        }
        await connRef.current.invoke('InviteFriendToRoom', targetRoomCode, friend.userId);
        setInvitedUserIds((prev) => ({ ...prev, [friend.userId]: true }));
        showNotice(`Đã gửi lời mời vào phòng #${targetRoomCode} tới ${friend.displayName}!`);
      } catch (err) {
        setError(extractHubError(err, 'Không thể gửi lời mời tới bạn bè.'));
      }
    },
    [format, showNotice]
  );

  const handleSetReady = useCallback(async (ready: boolean) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setError(null);
    try {
      await connRef.current.invoke('SetReady', activeRoom.roomCode, ready);
    } catch (err) {
      setError(extractHubError(err, 'Không thể xác nhận sẵn sàng.'));
    }
  }, []);

  const handleAddOpponentAsFriend = useCallback(async () => {
    if (!opponentInRoom) return;
    setAddingOppFriend(true);
    try {
      const res = await api.sendFriendRequest({ targetUserId: opponentInRoom.userId });
      showNotice(res.message);
      await refreshFriends();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.');
    } finally {
      setAddingOppFriend(false);
    }
  }, [opponentInRoom, refreshFriends, showNotice]);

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
    if (!activeRoom) return;
    if (!connRef.current || !connected) {
      setPendingSolve({ roomCode: activeRoom.roomCode, rawMs, penalty });
      showNotice('Mạng đang chập chờn — đã lưu tạm kết quả và sẽ tự gửi khi nối lại!');
      return;
    }
    try {
      await connRef.current.invoke('SubmitSolve', activeRoom.roomCode, rawMs, penalty);
      setPendingSolve(null);
    } catch (err) {
      setPendingSolve({ roomCode: activeRoom.roomCode, rawMs, penalty });
      setError(extractHubError(err, 'Mất kết nối khi gửi kết quả — đã lưu tạm để tự gửi lại.'));
    }
  }, [connected, showNotice]);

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
      setRematchFormat(snap.format);
      setChatMessages(snap.chatMessages ?? []);
      setUnreadChat(0);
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
      setIsSpectator(false);
      setRoom(snap);
      setRematchFormat(snap.format);
      setChatMessages(snap.chatMessages ?? []);
      setUnreadChat(0);
      setJoinCode('');
    } catch (err) {
      setError(extractHubError(err, 'Không thể vào phòng.'));
    }
  }

  async function handleWatchRoom() {
    const cleanedCode = joinCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!connRef.current || !cleanedCode) return;
    setError(null);
    try {
      const snap = await connRef.current.invoke<SoloRoomSnapshot>('WatchRoom', cleanedCode);
      setIsSpectator(true);
      setRoom(snap);
      setChatMessages(snap.chatMessages ?? []);
      setJoinCode('');
    } catch (err) {
      setError(extractHubError(err, 'Không thể xem phòng này.'));
    }
  }

  async function handleLeaveRoom() {
    soloMedia.stopAllMedia();
    if (connRef.current && room) {
      const method = isSpectator ? 'LeaveWatch' : 'LeaveRoom';
      await connRef.current.invoke(method, room.roomCode).catch(() => {});
    }
    setIsSpectator(false);
    setRoom(null);
    setChatMessages([]);
    setUnreadChat(0);
    setInvitedUserIds({});
  }

  function copyCode() {
    if (!room) return;
    void navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function copyWatchLink() {
    if (!room) return;
    const url = `${window.location.origin}/solo/watch/${room.roomCode}`;
    void navigator.clipboard.writeText(url);
    setWatchLinkCopied(true);
    setTimeout(() => setWatchLinkCopied(false), 1800);
  }

  async function handleShareSoloCard() {
    if (!room) return;
    const winnerName =
      room.winnerId === room.player1.userId
        ? room.player1.displayName
        : room.player2 && room.winnerId === room.player2.userId
          ? room.player2.displayName
          : 'Hòa / Đang đấu';
    const payload = {
      title: `Solo 1v1 • ${room.format} • Phòng ${room.roomCode}`,
      badge: room.status === 'FINISHED' ? `WINNER: ${winnerName}` : `LIVE VÁN ${room.currentRound}`,
      headline: `${room.player1.score} - ${room.player2?.score ?? 0}`,
      subtitle: `${room.player1.displayName} vs ${room.player2?.displayName ?? 'Đang chờ'}`,
      scramble: room.currentScramble,
      playerName: user?.displayName ?? 'Cuber',
      stats: [
        { label: room.player1.displayName, value: `${room.player1.score} điểm` },
        { label: room.player2?.displayName ?? 'Player 2', value: `${room.player2?.score ?? 0} điểm` },
        { label: 'Số ván', value: `${room.rounds.length}` },
        { label: 'Khán giả', value: `${room.spectatorCount ?? 0}` },
      ],
    };
    const ok = await copyShareCardToClipboard(payload);
    if (!ok) {
      await downloadShareCard(payload, `solo-${room.roomCode}.png`);
    }
    setShareDone(true);
    setTimeout(() => setShareDone(false), 1800);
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

  const onlineAvailableFriends = friendsOverview.friends.filter((f) => f.isOnline && !f.inRoom);
  const opponentIsFriend = Boolean(
    opponentInRoom &&
      friendsOverview.friends.some(
        (f) => f.userId.toLowerCase() === opponentInRoom.userId.toLowerCase()
      )
  );
  const opponentHasPendingReq = Boolean(
    opponentInRoom &&
      (friendsOverview.outgoingRequests.some(
        (r) => r.userId.toLowerCase() === opponentInRoom.userId.toLowerCase()
      ) ||
        friendsOverview.incomingRequests.some(
          (r) => r.userId.toLowerCase() === opponentInRoom.userId.toLowerCase()
        ))
  );
  const readyUserIds = room?.readyUserIds ?? [];
  const myReady = Boolean(
    user && readyUserIds.some((id) => id.toLowerCase() === user.id.toLowerCase())
  );
  const oppReady = Boolean(
    opponentInRoom &&
      readyUserIds.some((id) => id.toLowerCase() === opponentInRoom.userId.toLowerCase())
  );
  const rematchVotes = room?.rematchVotes ?? [];
  const leftUserIds = room?.leftUserIds ?? [];
  const myRematchVoted = Boolean(
    user && rematchVotes.some((id) => id.toLowerCase() === user.id.toLowerCase())
  );
  const oppRematchVoted = Boolean(
    opponentInRoom &&
      rematchVotes.some((id) => id.toLowerCase() === opponentInRoom.userId.toLowerCase())
  );
  const opponentLeftRoom = Boolean(
    opponentInRoom &&
      leftUserIds.some((id) => id.toLowerCase() === opponentInRoom.userId.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {!room && modeSwitcher}
      {connectionState !== 'connected' && (
        <div className="neo-card p-3 bg-[#fef9c3] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-zinc-900">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="w-4 h-4 text-amber-700" />
            {connectionState === 'reconnecting'
              ? 'Đang kết nối lại máy chủ Realtime...'
              : 'Mất kết nối máy chủ Realtime.'}
          </span>
          {connectionState === 'disconnected' && (
            <button
              type="button"
              onClick={() => void reconnectNow()}
              className="neo-btn bg-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Thử nối lại
            </button>
          )}
        </div>
      )}
      {oppDisconnectedSec !== null && room && room.status === 'IN_PROGRESS' && (
        <div className="neo-card p-3 bg-[#fee2e2] text-xs font-black text-[#991b1b] flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Đối thủ đang mất kết nối — hệ thống chờ {oppDisconnectedSec}s để đối thủ nối lại trước khi xử thua...
          </span>
        </div>
      )}
      {pendingSolve && (
        <div className="neo-card p-3 bg-[#dbeafe] text-xs font-black text-blue-900">
          ⏱ Đã lưu tạm kết quả ({formatMs(pendingSolve.rawMs)}) — sẽ tự động gửi lên phòng ngay khi mạng ổn định!
        </div>
      )}
      {notice && (
        <div className="neo-card p-3 bg-[#dcfce7] text-xs font-bold text-emerald-900">{notice}</div>
      )}
      {error && (
        <div className="neo-card p-3.5 bg-[#fee2e2] text-xs font-bold text-[#991b1b]">{error}</div>
      )}

      {!room ? (
        /* Lobby: Create or Join Room + Friends & Online Invite */
        <div className="space-y-4">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={!connected || !joinCode.trim()}
                  className="neo-btn w-full py-3 bg-[#3b82f6] text-white text-sm"
                >
                  Vào phòng chiến ngay
                </button>
                <button
                  type="button"
                  onClick={() => void handleWatchRoom()}
                  disabled={!connected || !joinCode.trim()}
                  className="neo-btn w-full py-3 bg-white text-zinc-900 text-sm flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4 text-indigo-600" /> Xem trực tiếp
                </button>
              </div>
            </form>
          </div>
          </div>

          <SoloFriendsPanel
            overview={friendsOverview}
            loading={friendsLoading}
            connected={connected}
            invitedUserIds={invitedUserIds}
            onRefresh={refreshFriends}
            onInviteFriend={handleInviteFriend}
            inviteButtonLabel="Mời đấu"
          />
        </div>
      ) : isSpectator ? (
        /* Spectator Live Broadcast View */
        <div className="space-y-4">
          <div className="neo-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-black flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" /> SPECTATOR LIVE ({room.spectatorCount ?? 1})
              </span>
              <span className="font-mono text-sm font-black">Phòng {room.roomCode} • {room.format}</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={copyWatchLink} className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1">
                {watchLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {watchLinkCopied ? 'Đã copy link' : 'Copy link xem'}
              </button>
              <button onClick={() => void handleShareSoloCard()} className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1">
                <Share2 className="w-3.5 h-3.5 text-indigo-600" /> {shareDone ? 'Đã xuất ảnh' : 'Share Card'}
              </button>
              <button onClick={() => void handleLeaveRoom()} className="neo-btn bg-[#ef4444] text-white px-3 py-1.5 text-xs flex items-center gap-1">
                <LogOut className="w-3.5 h-3.5" /> Rời xem
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[room.player1, room.player2].map((p, idx) => (
              <div key={idx} className="neo-card p-5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-zinc-500">Người chơi {idx + 1}</div>
                  <div className="text-lg font-black">{p ? p.displayName : 'Đang chờ đối thủ...'}</div>
                  {p && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 text-[11px] font-bold">
                      {STATUS_LABELS[p.status] ?? p.status}
                    </span>
                  )}
                </div>
                <div className="font-mono text-4xl font-black tab-nums">{p ? p.score : '—'}</div>
              </div>
            ))}
          </div>

          <div className="neo-card p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-black uppercase text-indigo-600">
                Scramble Ván {room.currentRound}
              </div>
              <div className="font-mono text-sm font-extrabold mt-0.5">{room.currentScramble}</div>
            </div>
            <CubeNet2D scramble={room.currentScramble} stickerSize={10} />
          </div>

          {room.rounds.length > 0 && (
            <div className="neo-card p-4 space-y-2">
              <div className="text-xs font-black uppercase text-zinc-500">Diễn biến các ván</div>
              <div className="space-y-1.5">
                {room.rounds.map((r) => (
                  <div key={r.roundNumber} className="neo-card-sm px-3 py-2 flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-zinc-500">Ván #{r.roundNumber}</span>
                    <span className="font-black">
                      {room.player1.displayName}: {formatSolveDisplay(r.p1EffectiveMs, r.p1Penalty)}
                    </span>
                    <span className="font-black">
                      {room.player2?.displayName ?? 'P2'}: {formatSolveDisplay(r.p2EffectiveMs, r.p2Penalty)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Active 1v1 Battle Arena — Mẫu 04: Esports Broadcast Arena */
        <div className="space-y-3.5">
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

          {soloMedia.mediaError && (
            <div className="neo-card-sm px-3.5 py-2 bg-[#fee2e2] text-xs font-bold text-[#991b1b]">
              {soloMedia.mediaError}
            </div>
          )}

          {/* Broadcast Scoreboard Header Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              onClick={copyWatchLink}
              className="neo-btn bg-white px-2.5 py-1 text-[11px] flex items-center gap-1"
              title="Gửi link để bạn bè vào xem live trận đấu"
            >
              {watchLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Eye className="w-3.5 h-3.5 text-indigo-600" />}
              {watchLinkCopied ? 'Đã copy link xem live' : `Link xem live (${room.spectatorCount ?? 0} đang xem)`}
            </button>
            <button
              onClick={() => void handleShareSoloCard()}
              className="neo-btn bg-white px-2.5 py-1 text-[11px] flex items-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5 text-indigo-600" />
              {shareDone ? 'Đã copy/tải ảnh' : 'Share Card trận'}
            </button>
          </div>
          <div className="rounded-2xl border-[2.5px] border-zinc-900 bg-zinc-900 text-white px-3.5 py-3 shadow-[5px_5px_0px_#111827] flex flex-wrap items-center justify-between gap-3">
            {/* Left: Me */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2.5 py-1 rounded-lg bg-[#22c55e] text-zinc-950 font-black text-xs uppercase truncate max-w-[130px]">
                {meInRoom?.displayName ?? user.displayName}
              </span>
              <span className="font-mono text-2xl sm:text-3xl font-black text-[#4ade80] tab-nums">
                {isRoomAo5 && myAo5Summary
                  ? myAo5Summary.count === 5
                    ? formatAo5Value(myAo5FinishedMs, myAo5Summary.isDnf)
                    : `${myAo5Summary.count}/5`
                  : meInRoom?.score ?? 0}
              </span>
            </div>

            {/* Center: Format, Round & Room Code */}
            <div className="flex flex-col items-center text-center order-first sm:order-none w-full sm:w-auto">
              <div className="text-[11px] font-black tracking-wider uppercase text-[#facc15]">
                {(room.matchNumber ?? 1) > 1 ? `TRẬN #${room.matchNumber} • ` : ''}
                {isRoomAo5 ? 'AO5 (WCA)' : room.format.replaceAll('_', ' ')} • VÁN{' '}
                {isRoomAo5 ? `${Math.min(room.currentRound, 5)}/5` : room.currentRound}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-mono text-xs font-bold text-zinc-300">#{room.roomCode}</span>
                <button
                  type="button"
                  onClick={copyCode}
                  className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-[10px] font-bold text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-[#4ade80]" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Đã chép' : 'Chép mã'}
                </button>
              </div>
            </div>

            {/* Right: Opponent */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-2xl sm:text-3xl font-black text-[#f87171] tab-nums">
                {isRoomAo5 && oppAo5Summary
                  ? oppAo5Summary.count === 5
                    ? formatAo5Value(oppAo5FinishedMs, oppAo5Summary.isDnf)
                    : `${oppAo5Summary.count}/5`
                  : opponentInRoom?.score ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#ef4444] text-white font-black text-xs uppercase truncate max-w-[130px]">
                {opponentInRoom?.displayName ?? 'Đang chờ...'}
              </span>
            </div>
          </div>

          {/* 3-Column Broadcast Arena: Me Cam (3) | Center Timer Arena (6) | Opponent Cam (3) */}
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 md:gap-4 items-stretch">
            {/* Left Cam: Me */}
            <div className="col-span-1 lg:col-span-3 lg:order-1">
              <SoloBroadcastCamCard
                name={meInRoom?.displayName ?? user.displayName}
                isMe={true}
                stream={soloMedia.localStream}
                camEnabled={soloMedia.camEnabled}
                micEnabled={soloMedia.micEnabled}
                speaking={soloMedia.localSpeaking}
                statusLabel={
                  room.status === 'WAITING'
                    ? 'Sẵn sàng vào trận'
                    : STATUS_LABELS[meInRoom?.status ?? 'SCRAMBLING']
                }
                reaction={myReaction}
              />
            </div>

            {/* Right Cam: Opponent (sits beside Me on mobile, right column on desktop) */}
            <div className="col-span-1 lg:col-span-3 lg:order-3">
              <SoloBroadcastCamCard
                name={opponentInRoom?.displayName ?? 'Đối thủ'}
                isMe={false}
                stream={soloMedia.remoteStream}
                camEnabled={soloMedia.remoteCamEnabled}
                micEnabled={soloMedia.remoteMicEnabled}
                speaking={soloMedia.remoteSpeaking}
                statusLabel={
                  opponentInRoom
                    ? STATUS_LABELS[opponentInRoom.status]
                    : 'Đang chờ đối thủ...'
                }
                reaction={oppReaction}
                waitingText={opponentInRoom ? undefined : 'Đang chờ vào phòng...'}
              />
            </div>

            {/* Center Arena (6 cols on desktop, full width below cams on mobile) */}
            <div className="col-span-2 lg:col-span-6 lg:order-2 flex flex-col">
              {room.status === 'WAITING' ? (
                opponentInRoom ? (
                  <div className="neo-card p-6 md:p-8 text-center flex-1 flex flex-col items-center justify-center space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fef08a] border-2 border-zinc-900 text-xs font-black uppercase">
                      <Swords className="w-4 h-4 text-[#ef4444]" /> Đủ 2 người — Xác nhận sẵn sàng
                    </div>
                    <p className="text-xs font-bold text-zinc-600 max-w-md">
                      Cả hai người chơi cần bấm <strong>Sẵn sàng</strong> để bắt đầu trận đấu (bạn có thể bật Cam/Mic hoặc chat trước).
                    </p>

                    <div className="w-full max-w-md grid grid-cols-2 gap-2.5">
                      <div
                        className={`p-3 rounded-xl border-2 border-zinc-900 ${
                          myReady ? 'bg-[#dcfce7]' : 'bg-zinc-50'
                        }`}
                      >
                        <div className="text-xs font-black truncate">
                          {meInRoom?.displayName ?? user.displayName} (Bạn)
                        </div>
                        <div
                          className={`text-[11px] font-black mt-1 ${
                            myReady ? 'text-emerald-700' : 'text-zinc-500'
                          }`}
                        >
                          {myReady ? '✓ Đã sẵn sàng' : '○ Chờ xác nhận'}
                        </div>
                      </div>

                      <div
                        className={`p-3 rounded-xl border-2 border-zinc-900 ${
                          oppReady ? 'bg-[#dcfce7]' : 'bg-zinc-50'
                        }`}
                      >
                        <div className="text-xs font-black truncate">
                          {opponentInRoom.displayName}
                        </div>
                        <div
                          className={`text-[11px] font-black mt-1 ${
                            oppReady ? 'text-emerald-700' : 'text-zinc-500'
                          }`}
                        >
                          {oppReady ? '✓ Đã sẵn sàng' : '○ Chờ xác nhận'}
                        </div>
                      </div>
                    </div>

                    {myReady ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className="text-xs font-black text-emerald-700">
                          ✓ Bạn đã sẵn sàng (1/2) — Đang chờ {opponentInRoom.displayName}...
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSetReady(false)}
                          className="neo-btn bg-white text-zinc-900 px-3 py-1.5 text-xs"
                        >
                          Hủy sẵn sàng
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSetReady(true)}
                        className="neo-btn bg-[#22c55e] text-zinc-950 px-6 py-3 text-sm inline-flex items-center gap-2"
                      >
                        <Check className="w-4 h-4" />
                        {oppReady ? 'Đối thủ đã sẵn sàng — Bắt đầu ngay!' : 'Sẵn sàng bắt đầu trận'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="neo-card-yellow p-6 md:p-8 text-center flex-1 flex flex-col items-center justify-center space-y-3">
                    <div className="text-sm font-black uppercase">Đang chờ đối thủ vào phòng...</div>
                    <div className="text-4xl font-mono font-black tracking-widest">{room.roomCode}</div>
                    <p className="text-xs font-bold text-zinc-700 max-w-md">
                      Gửi mã trên cho bạn bè hoặc mời trực tiếp bạn đang Online bên dưới để bắt đầu trận Solo 1v1!
                    </p>

                    {onlineAvailableFriends.length > 0 && (
                      <div className="w-full max-w-md pt-2 border-t-2 border-zinc-900/20 space-y-2">
                        <div className="text-[11px] font-black uppercase text-zinc-800">
                          Mời nhanh bạn đang Online ({onlineAvailableFriends.length})
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {onlineAvailableFriends.slice(0, 8).map((friend) => {
                            const invited = Boolean(invitedUserIds[friend.userId]);
                            return (
                              <button
                                key={friend.userId}
                                type="button"
                                disabled={invited}
                                onClick={() => void handleInviteFriend(friend)}
                                className={`px-2.5 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                                  invited
                                    ? 'bg-[#dcfce7] text-emerald-800'
                                    : 'bg-white hover:bg-[#22c55e] text-zinc-900'
                                }`}
                              >
                                <span className="w-2 h-2 rounded-full bg-[#22c55e] border border-zinc-900" />
                                <span>{friend.displayName}</span>
                                {invited ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Swords className="w-3.5 h-3.5 text-[#ef4444]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              ) : (
                <div className="neo-card p-4 md:p-5 flex-1 flex flex-col items-center justify-between gap-3 md:gap-4">
                  {room.status === 'FINISHED' ? (
                    <div className="py-5 text-center space-y-3 my-auto w-full max-w-md">
                      <Trophy className="w-12 h-12 mx-auto text-[#facc15]" />
                      <div className="inline-block px-2.5 py-0.5 rounded-full bg-zinc-900 text-[#facc15] text-[10px] font-black uppercase">
                        Trận #{room.matchNumber ?? 1} • {room.format.replaceAll('_', ' ')}
                      </div>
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

                      {/* Rematch Panel */}
                      <div className="p-3 rounded-xl bg-zinc-50 border-2 border-zinc-900 space-y-2.5">
                        {opponentLeftRoom ? (
                          <div className="text-xs font-black text-red-700">
                            {opponentInRoom?.displayName ?? 'Đối thủ'} đã rời phòng — không thể đấu lại.
                          </div>
                        ) : (
                          <>
                            {oppRematchVoted && !myRematchVoted && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-[#fef08a] border-2 border-zinc-900 text-xs font-black text-zinc-900 animate-pulse">
                                🔥 {opponentInRoom?.displayName} muốn đấu lại ngay!
                              </div>
                            )}

                            <div className="flex items-center justify-center gap-1.5">
                              {(['FIRST_TO_5', 'BO5', 'AO5'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={myRematchVoted}
                                  onClick={() => setRematchFormat(opt)}
                                  className={`px-2 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black cursor-pointer ${
                                    rematchFormat === opt
                                      ? 'bg-[#facc15] text-zinc-950'
                                      : 'bg-white text-zinc-700'
                                  }`}
                                >
                                  {opt === 'FIRST_TO_5' ? 'FT5' : opt}
                                </button>
                              ))}
                            </div>

                            {myRematchVoted ? (
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <span className="text-xs font-black text-emerald-700">
                                  ✓ Đã sẵn sàng (1/2) — Đang chờ {opponentInRoom?.displayName}...
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCancelRematch()}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-200 border-2 border-zinc-900 text-[11px] font-black cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={rematchBusy}
                                onClick={() => void handleRequestRematch()}
                                className="neo-btn w-full bg-[#22c55e] text-zinc-950 py-2.5 text-xs flex items-center justify-center gap-1.5"
                              >
                                <RotateCcw className="w-4 h-4" />
                                {oppRematchVoted
                                  ? 'Chấp nhận đấu lại ngay!'
                                  : 'Đấu lại ngay (giữ nguyên phòng)'}
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {opponentInRoom && !opponentIsFriend && !opponentHasPendingReq && (
                          <button
                            type="button"
                            disabled={addingOppFriend}
                            onClick={() => void handleAddOpponentAsFriend()}
                            className="neo-btn bg-[#facc15] text-zinc-950 px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Kết bạn với {opponentInRoom.displayName}
                          </button>
                        )}
                        <button
                          onClick={handleLeaveRoom}
                          className="neo-btn bg-[#3b82f6] text-white px-4 py-2 text-xs"
                        >
                          Quay lại sảnh Solo
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-full p-2.5 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 text-center font-mono font-extrabold text-sm">
                        {room.currentScramble}
                      </div>

                      <div
                        onPointerDown={handlePressDown}
                        onPointerUp={handlePressUp}
                        className="w-full py-4 md:py-6 text-center select-none touch-none cursor-pointer"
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
                              <span>BẠN</span>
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
                              <span>ĐỐI THỦ</span>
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

                      <CubeNet2D scramble={room.currentScramble} stickerSize={12} />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Media & Reaction Dock (Mẫu 04) */}
          <div className="rounded-2xl border-[2.5px] border-zinc-900 bg-zinc-900 text-white px-3 py-2.5 shadow-[5px_5px_0px_#111827] flex flex-wrap items-center justify-between gap-2.5">
            {/* Media Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void soloMedia.toggleMic()}
                className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  soloMedia.micEnabled ? 'bg-[#22c55e] text-zinc-950' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {soloMedia.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-red-400" />}
                {soloMedia.micEnabled ? 'Mic ON' : 'Mic OFF'}
              </button>

              <button
                type="button"
                onClick={() => void soloMedia.toggleCam()}
                className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  soloMedia.camEnabled ? 'bg-[#22c55e] text-zinc-950' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {soloMedia.camEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-red-400" />}
                {soloMedia.camEnabled ? 'Cam ON' : 'Cam OFF'}
              </button>

              <button
                type="button"
                onClick={soloMedia.toggleSpeaker}
                className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  soloMedia.speakerMuted ? 'bg-zinc-700 text-zinc-300' : 'bg-zinc-800 text-white hover:bg-zinc-700'
                }`}
                title={soloMedia.speakerMuted ? 'Bật tiếng đối thủ' : 'Tắt tiếng đối thủ'}
              >
                {soloMedia.speakerMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                {soloMedia.speakerMuted ? 'Tắt loa' : 'Âm lượng'}
              </button>

              {soloMedia.hasMultipleCameras && soloMedia.camEnabled && (
                <button
                  type="button"
                  onClick={() => void soloMedia.switchCamera()}
                  className="px-3 py-1.5 rounded-lg border-2 border-zinc-900 bg-[#facc15] text-zinc-950 text-xs font-black flex items-center gap-1.5 cursor-pointer hover:brightness-95"
                  title="Đổi camera trước / sau"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                  Đổi cam
                </button>
              )}
            </div>

            {/* Quick Stickers & Chat Toggle */}
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_STICKERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleSendChatMessage(item.label, 'sticker')}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 active:scale-95 border border-white/15 text-xs font-extrabold text-white cursor-pointer transition-transform"
                >
                  {item.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setChatOpen((o) => {
                    if (!o) setUnreadChat(0);
                    return !o;
                  });
                }}
                className={`px-2.5 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                  chatOpen ? 'bg-[#3b82f6] text-white' : 'bg-[#facc15] text-zinc-950'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat
                {unreadChat > 0 && !chatOpen && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#ef4444] text-white text-[10px]">
                    {unreadChat}
                  </span>
                )}
              </button>
            </div>

            {/* Leave Room */}
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="px-3 py-1.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] text-white border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Rời phòng
            </button>
          </div>

          {/* In-Match Chat & Icon Pack */}
          {chatOpen && (
            <SoloChatPanel
              messages={chatMessages}
              currentUserId={user.id}
              onSendMessage={handleSendChatMessage}
            />
          )}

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
