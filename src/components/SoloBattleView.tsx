import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Swords,
  Copy,
  Check,
  LogOut,
  Trophy,
  History,
  Globe,
  Bot,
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
import { evaluateWcaAverage, formatAo5Value } from '../lib/ao5Utils';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import { copyShareCardToClipboard, downloadShareCard } from '../lib/shareCard';
import { playBeep } from '../lib/sound';
import { useWcaTimer, type TimerPhase } from '../hooks/useWcaTimer';
import { useSoloMedia } from '../hooks/useSoloMedia';
import { CubeNet2D } from './CubeNet2D';
import { LocalSoloView } from './LocalSoloView';
import { BotSoloView } from './BotSoloView';
import { SoloBroadcastCamCard } from './SoloBroadcastCamCard';
import { SoloChatPanel, SOLO_STICKER_PACK } from './SoloChatPanel';
import { SoloFriendsPanel } from './SoloFriendsPanel';
import type {
  FriendItemDto,
  MatchHistoryDto,
  SoloChatMessage,
  SoloMatchFormat,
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

  const [soloMode, setSoloMode] = useState<'online' | 'bot' | 'local'>(() => (user || initialWatchCode ? 'online' : 'bot'));
  const [room, setRoom] = useState<SoloRoomSnapshot | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [format, setFormat] = useState<SoloMatchFormat>('FIRST_TO_5');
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
  const [submittedSolve, setSubmittedSolve] = useState<{
    roomCode: string;
    matchNumber: number;
    roundNumber: number;
    rawMs: number;
    penalty: SolvePenalty;
    effectiveMs: number | null;
  } | null>(null);
  const [myAvgSolves, setMyAvgSolves] = useState<{
    matchKey: string;
    solves: Record<number, { rawMs: number; penalty: SolvePenalty; effectiveMs: number | null }>;
  }>({ matchKey: '', solves: {} });
  const [submittingDraft, setSubmittingDraft] = useState(false);

  // In-match chat state
  const [chatMessages, setChatMessages] = useState<SoloChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(true);
  const [unreadChat, setUnreadChat] = useState(0);

  // Rematch state
  const [rematchFormat, setRematchFormat] = useState<SoloMatchFormat>('FIRST_TO_5');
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
      ? room.player1?.userId === user.id
        ? room.player1
        : room.player2?.userId === user.id
          ? room.player2
          : null
      : null;

  const opponentInRoom =
    room && user
      ? room.player1?.userId === user.id
        ? room.player2
        : room.player2?.userId === user.id
          ? room.player1
          : null
      : null;

  const lobbySpectators = room?.spectators ?? [];
  const amISpectatorInLobby = Boolean(
    room &&
      user &&
      !meInRoom &&
      lobbySpectators.some((s) => s.userId.toLowerCase() === user.id.toLowerCase())
  );
  const effectiveSpectator = isSpectator || amISpectatorInLobby;
  const isHost = Boolean(
    room &&
      user &&
      ((room.hostUserId && room.hostUserId.toLowerCase() === user.id.toLowerCase()) ||
        (!room.hostUserId && room.player1?.userId.toLowerCase() === user.id.toLowerCase()))
  );

  const isRoomAvg = room?.format === 'AO5' || room?.format === 'AO12';
  const avgTargetCount: 5 | 12 = room?.format === 'AO12' ? 12 : 5;
  const avgLabel = room?.format === 'AO12' ? 'Ao12' : 'Ao5';
  const amIPlayer1 = Boolean(room && user && room.player1?.userId === user.id);
  const currentMatchKey = room ? `${room.roomCode}:${room.matchNumber ?? 1}` : '';
  const activeAvgSolvesMap = myAvgSolves.matchKey === currentMatchKey ? myAvgSolves.solves : {};
  const myCompletedCount = isRoomAvg
    ? Math.min(
        avgTargetCount,
        Math.max(meInRoom?.completedRounds ?? 0, Object.keys(activeAvgSolvesMap).length)
      )
    : room?.rounds.length ?? 0;
  const oppCompletedCount = isRoomAvg
    ? Math.min(avgTargetCount, opponentInRoom?.completedRounds ?? room?.rounds.length ?? 0)
    : room?.rounds.length ?? 0;
  const myAllDone = isRoomAvg
    ? myCompletedCount >= avgTargetCount
    : Boolean(meInRoom?.submittedCurrentRound);
  const activeScramble = (() => {
    if (!room) return '';
    if (isRoomAvg && room.scrambles && room.scrambles.length > 0) {
      const idx = Math.min(myCompletedCount, room.scrambles.length - 1);
      return room.scrambles[idx] ?? room.currentScramble;
    }
    return room.currentScramble;
  })();
  const currentSubmittedSolve =
    room &&
    submittedSolve &&
    submittedSolve.roomCode === room.roomCode &&
    submittedSolve.matchNumber === (room.matchNumber ?? 1)
      ? submittedSolve
      : null;

  const myAvgEffectiveList: (number | null)[] = [];
  if (isRoomAvg && room) {
    for (let i = 0; i < avgTargetCount; i++) {
      const rec = room.rounds[i];
      const local = activeAvgSolvesMap[i + 1];
      if (rec) {
        myAvgEffectiveList.push(amIPlayer1 ? rec.p1EffectiveMs : rec.p2EffectiveMs);
      } else if (local) {
        myAvgEffectiveList.push(local.effectiveMs);
      } else {
        break;
      }
    }
  }
  const myAo5Summary =
    isRoomAvg && room ? evaluateWcaAverage(myAvgEffectiveList, avgTargetCount) : null;
  const oppAo5Summary =
    isRoomAvg && room
      ? evaluateWcaAverage(
          room.rounds.map((r) => (amIPlayer1 ? r.p2EffectiveMs : r.p1EffectiveMs)),
          avgTargetCount
        )
      : null;
  const myAo5FinishedMs = room ? (amIPlayer1 ? room.p1Ao5Ms : room.p2Ao5Ms) : null;
  const oppAo5FinishedMs = room ? (amIPlayer1 ? room.p2Ao5Ms : room.p1Ao5Ms) : null;

  const canTimerRun =
    !!room &&
    room.status === 'IN_PROGRESS' &&
    !!meInRoom &&
    !myAllDone &&
    !submittingDraft;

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

  const handleSwitchSlot = useCallback(async (targetSlot: 'p1' | 'p2' | 'spectator') => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setError(null);
    try {
      await connRef.current.invoke('SwitchSlot', activeRoom.roomCode, targetSlot);
    } catch (err) {
      setError(extractHubError(err, 'Không thể đổi vị trí.'));
    }
  }, []);

  const handleMoveUserToSlot = useCallback(
    async (targetUserId: string, targetSlot: 'p1' | 'p2' | 'spectator') => {
      const activeRoom = roomRef.current;
      if (!activeRoom || !connRef.current) return;
      setError(null);
      try {
        await connRef.current.invoke('MoveUserToSlot', activeRoom.roomCode, targetUserId, targetSlot);
      } catch (err) {
        setError(extractHubError(err, 'Không thể sắp xếp vị trí.'));
      }
    },
    []
  );

  const handleSwapSides = useCallback(async () => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setError(null);
    try {
      await connRef.current.invoke('SwapSides', activeRoom.roomCode);
    } catch (err) {
      setError(extractHubError(err, 'Không thể đổi bên.'));
    }
  }, []);

  const handleUpdateRoomFormat = useCallback(async (nextFormat: SoloMatchFormat) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setError(null);
    try {
      await connRef.current.invoke('UpdateRoomFormat', activeRoom.roomCode, nextFormat);
    } catch (err) {
      setError(extractHubError(err, 'Không thể đổi thể thức.'));
    }
  }, []);

  const handleStartMatch = useCallback(async () => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !connRef.current) return;
    setError(null);
    try {
      await connRef.current.invoke('StartMatch', activeRoom.roomCode);
    } catch (err) {
      setError(extractHubError(err, 'Không thể bắt đầu trận đấu.'));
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

  const submitOnlineSolve = useCallback(async (rawMs: number, penalty: SolvePenalty) => {
    const activeRoom = roomRef.current;
    if (!activeRoom) return;
    const isAvg = activeRoom.format === 'AO5' || activeRoom.format === 'AO12';
    const matchKey = `${activeRoom.roomCode}:${activeRoom.matchNumber ?? 1}`;
    const myPlayer =
      user && activeRoom.player1?.userId === user.id
        ? activeRoom.player1
        : user && activeRoom.player2?.userId === user.id
          ? activeRoom.player2
          : null;
    const nextRoundNum = isAvg
      ? Math.max(myPlayer?.completedRounds ?? 0, myAvgSolves.matchKey === matchKey ? Object.keys(myAvgSolves.solves).length : 0) + 1
      : activeRoom.currentRound;
    const effectiveMs =
      penalty === 'DNF' ? null : penalty === 'PLUS2' ? rawMs + 2000 : rawMs;
    const submittedRecord = {
      roomCode: activeRoom.roomCode,
      matchNumber: activeRoom.matchNumber ?? 1,
      roundNumber: nextRoundNum,
      rawMs,
      penalty,
      effectiveMs,
    };

    // Optimistically display solved time & push into Ao5/Ao12 strip immediately
    setSubmittedSolve(submittedRecord);
    if (isAvg) {
      setMyAvgSolves((prev) => ({
        matchKey,
        solves: {
          ...(prev.matchKey === matchKey ? prev.solves : {}),
          [nextRoundNum]: { rawMs, penalty, effectiveMs },
        },
      }));
    }

    setSubmittingDraft(true);
    try {
      if (!connRef.current || !connected) {
        setPendingSolve({ roomCode: activeRoom.roomCode, rawMs, penalty });
        showNotice('Mạng đang chập chờn — đã lưu tạm kết quả và sẽ tự gửi khi nối lại!');
        return;
      }
      await connRef.current.invoke('SubmitSolve', activeRoom.roomCode, rawMs, penalty);
      setPendingSolve(null);
    } catch (err) {
      setPendingSolve({ roomCode: activeRoom.roomCode, rawMs, penalty });
      setError(extractHubError(err, 'Mất kết nối khi gửi kết quả — đã lưu tạm để tự gửi lại.'));
    } finally {
      setSubmittingDraft(false);
    }
  }, [connected, myAvgSolves, showNotice, user]);

  const handleUpdateSolvePenalty = useCallback(async (nextPenalty: SolvePenalty) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !submittedSolve) return;
    if (
      submittedSolve.roomCode !== activeRoom.roomCode ||
      submittedSolve.matchNumber !== (activeRoom.matchNumber ?? 1)
    ) {
      return;
    }
    const nextEffectiveMs =
      nextPenalty === 'DNF'
        ? null
        : nextPenalty === 'PLUS2'
          ? submittedSolve.rawMs + 2000
          : submittedSolve.rawMs;

    setSubmittedSolve((cur) =>
      cur ? { ...cur, penalty: nextPenalty, effectiveMs: nextEffectiveMs } : null
    );
    if (activeRoom.format === 'AO5' || activeRoom.format === 'AO12') {
      const matchKey = `${activeRoom.roomCode}:${activeRoom.matchNumber ?? 1}`;
      setMyAvgSolves((prev) => ({
        matchKey,
        solves: {
          ...(prev.matchKey === matchKey ? prev.solves : {}),
          [submittedSolve.roundNumber]: {
            rawMs: submittedSolve.rawMs,
            penalty: nextPenalty,
            effectiveMs: nextEffectiveMs,
          },
        },
      }));
    }

    if (!connRef.current || !connected) return;
    try {
      await connRef.current.invoke(
        'UpdateSolvePenalty',
        activeRoom.roomCode,
        submittedSolve.roundNumber,
        nextPenalty
      );
    } catch (err) {
      setError(extractHubError(err, 'Không thể cập nhật phạt thời gian.'));
    }
  }, [connected, submittedSolve]);

  const handleSoloFinish = useCallback((rawMs: number, penalty: SolvePenalty) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || activeRoom.status !== 'IN_PROGRESS') return;
    void submitOnlineSolve(rawMs, penalty);
  }, [submitOnlineSolve]);

  // Clear local solve cache when match changes, returns to WAITING, or leaves room
  useEffect(() => {
    if (!room || room.status === 'WAITING') {
      setSubmittedSolve(null);
      setMyAvgSolves({ matchKey: '', solves: {} });
      return;
    }
    const key = `${room.roomCode}:${room.matchNumber ?? 1}`;
    setSubmittedSolve((cur) =>
      cur && (cur.roomCode !== room.roomCode || cur.matchNumber !== (room.matchNumber ?? 1))
        ? null
        : cur
    );
    setMyAvgSolves((prev) => (prev.matchKey && prev.matchKey !== key ? { matchKey: key, solves: {} } : prev));
  }, [room?.roomCode, room?.matchNumber, room?.status]);

  // Keyboard shortcuts to update penalty on the just-submitted solve (2 = +2, D = DNF, O = OK)
  useEffect(() => {
    if (!currentSubmittedSolve || !room || room.status !== 'IN_PROGRESS') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === '2' && currentSubmittedSolve.rawMs > 0) {
        e.preventDefault();
        void handleUpdateSolvePenalty(currentSubmittedSolve.penalty === 'PLUS2' ? 'OK' : 'PLUS2');
      } else if ((e.key === 'd' || e.key === 'D') && currentSubmittedSolve.rawMs > 0) {
        e.preventDefault();
        void handleUpdateSolvePenalty(currentSubmittedSolve.penalty === 'DNF' ? 'OK' : 'DNF');
      } else if ((e.key === 'o' || e.key === 'O') && currentSubmittedSolve.rawMs > 0) {
        e.preventDefault();
        void handleUpdateSolvePenalty('OK');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentSubmittedSolve, room, handleUpdateSolvePenalty]);

  // Waiting lobby keyboard shortcut: Enter to ready, Enter again (host) when both ready to start match
  useEffect(() => {
    if (soloMode !== 'online' || !room || room.status !== 'WAITING' || !user) return;
    const readyIds = room.readyUserIds ?? [];
    const isMeReady = readyIds.some((id) => id.toLowerCase() === user.id.toLowerCase());
    const isP1Ready = Boolean(
      room.player1 && readyIds.some((id) => id.toLowerCase() === room.player1!.userId.toLowerCase())
    );
    const isP2Ready = Boolean(
      room.player2 && readyIds.some((id) => id.toLowerCase() === room.player2!.userId.toLowerCase())
    );
    const areBothReady = isP1Ready && isP2Ready;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (meInRoom && !isMeReady) {
        e.preventDefault();
        void handleSetReady(true);
      } else if (isHost && areBothReady) {
        e.preventDefault();
        void handleStartMatch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soloMode, room, user, meInRoom, isHost, handleSetReady, handleStartMatch]);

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
      room.player1 && room.winnerId === room.player1.userId
        ? room.player1.displayName
        : room.player2 && room.winnerId === room.player2.userId
          ? room.player2.displayName
          : 'Hòa / Đang đấu';
    const payload = {
      title: `Solo 1v1 • ${room.format} • Phòng ${room.roomCode}`,
      badge: room.status === 'FINISHED' ? `WINNER: ${winnerName}` : `LIVE VÁN ${room.currentRound}`,
      headline: `${room.player1?.score ?? 0} - ${room.player2?.score ?? 0}`,
      subtitle: `${room.player1?.displayName ?? 'Bên Xanh'} vs ${room.player2?.displayName ?? 'Bên Đỏ'}`,
      scramble: room.currentScramble,
      playerName: user?.displayName ?? 'Cuber',
      stats: [
        { label: room.player1?.displayName ?? 'Player 1', value: `${room.player1?.score ?? 0} điểm` },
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
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div
        className="p-1 rounded-xl inline-flex flex-wrap items-center gap-1"
        style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
      >
        {(
          [
            { id: 'online', label: 'Solo Online', icon: Globe },
            { id: 'bot', label: 'Đấu với Bot', icon: Bot },
            { id: 'local', label: 'Cùng 1 máy (2 người)', icon: Monitor },
          ] as const
        ).map((tab) => {
          const active = soloMode === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSoloMode(tab.id)}
              className="px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                active
                  ? {
                      background: 'var(--rt-surface)',
                      color: 'var(--rt-text)',
                      boxShadow: 'var(--rt-shadow-sm)',
                    }
                  : { color: 'var(--rt-text-muted)' }
              }
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (soloMode === 'bot') {
    return (
      <div className="space-y-4">
        {modeSwitcher}
        <BotSoloView user={user} />
      </div>
    );
  }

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

  const p1Ready = Boolean(
    room?.player1 &&
      readyUserIds.some((id) => id.toLowerCase() === room.player1!.userId.toLowerCase())
  );
  const p2Ready = Boolean(
    room?.player2 &&
      readyUserIds.some((id) => id.toLowerCase() === room.player2!.userId.toLowerCase())
  );
  const bothSidesReady = p1Ready && p2Ready;
  const hostDisplayName =
    room?.player1?.userId === room?.hostUserId
      ? room?.player1?.displayName
      : room?.player2?.userId === room?.hostUserId
        ? room?.player2?.displayName
        : lobbySpectators.find((s) => s.userId === room?.hostUserId)?.displayName ??
          room?.player1?.displayName ??
          'Chủ phòng';

  const lobbyMemberIds = new Set<string>(
    [
      room?.player1?.userId?.toLowerCase(),
      room?.player2?.userId?.toLowerCase(),
      ...lobbySpectators.map((s) => s.userId.toLowerCase()),
    ].filter((x): x is string => Boolean(x))
  );

  const isSolvingFocus =
    phase === 'HOLDING' || phase === 'READY' || phase === 'RUNNING';

  return (
    <div className="space-y-4">
      {/* Top Mode Switcher (only outside room) */}
      {!room && modeSwitcher}

      {/* Alerts & Status Banners */}
      {connectionState !== 'connected' && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="w-4 h-4 text-amber-600" />
            {connectionState === 'reconnecting'
              ? 'Đang kết nối lại...'
              : 'Mất kết nối mạng.'}
          </span>
          {connectionState === 'disconnected' && (
            <button
              type="button"
              onClick={() => void reconnectNow()}
              className="rounded-full bg-white hover:bg-amber-100 border border-amber-300 px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Thử nối lại
            </button>
          )}
        </div>
      )}
      {oppDisconnectedSec !== null && room && room.status === 'IN_PROGRESS' && (
        <div className="rounded-2xl bg-rose-50/90 backdrop-blur-md border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Đối thủ đang mất kết nối — hệ thống chờ {oppDisconnectedSec}s để đối thủ nối lại trước khi xử thua...
          </span>
        </div>
      )}
      {pendingSolve && (
        <div className="rounded-2xl bg-indigo-50/90 backdrop-blur-md border border-indigo-200 px-3.5 py-2.5 text-xs font-bold text-indigo-800">
          ⏱ Đã lưu tạm kết quả ({formatMs(pendingSolve.rawMs)}) — sẽ tự động gửi lên phòng ngay khi mạng ổn định!
        </div>
      )}
      {notice && (
        <div className="rounded-2xl bg-emerald-50/90 backdrop-blur-md border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-rose-50/90 backdrop-blur-md border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {!room ? (
        /* ===== MÀN 1: SẢNH SOLO (NATIVE WEBAPP THEME) ===== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7/12: Unified Create + Join Card + Recent History */}
          <div className="lg:col-span-7 space-y-4">
            <div className="neo-card p-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                  >
                    <Swords className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold leading-tight" style={{ color: 'var(--rt-text)' }}>
                      Đấu trường Solo 1v1
                    </h2>
                    <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                      Tạo phòng chờ · Chọn bên &amp; khán giả · Thi đấu trực tiếp cùng bạn bè
                    </p>
                  </div>
                </div>
              </div>

              {/* Format Cards */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--rt-text-muted)' }}>
                  Chọn thể thức thi đấu
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'FIRST_TO_5', label: 'First to 5', sub: 'Chạm 5 điểm' },
                    { id: 'BO5', label: 'BO5', sub: 'Chạm 3 điểm' },
                    { id: 'AO5', label: 'Ao5 WCA', sub: 'Trung bình 5 ván' },
                    { id: 'AO12', label: 'Ao12 WCA', sub: 'Trung bình 12 ván' },
                  ].map((opt) => {
                    const active = format === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormat(opt.id as SoloMatchFormat)}
                        className="p-3 rounded-xl text-left cursor-pointer transition-all"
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
                        <div className="text-xs font-extrabold" style={{ color: active ? 'var(--rt-text)' : undefined }}>
                          {opt.label}
                        </div>
                        <div
                          className="text-[10.5px] font-medium mt-0.5"
                          style={{ color: 'var(--rt-text-muted)' }}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={!connected}
                className="neo-btn w-full py-3 font-extrabold text-sm"
                style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
              >
                Tạo phòng &amp; Lấy mã mời
              </button>

              {/* Soft Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px" style={{ background: 'var(--rt-border-subtle)' }} />
                <span className="text-[11px] font-semibold" style={{ color: 'var(--rt-text-muted)' }}>
                  hoặc vào bằng mã phòng 6 ký tự
                </span>
                <div className="flex-1 h-px" style={{ background: 'var(--rt-border-subtle)' }} />
              </div>

              {/* Inline Join / Watch Form */}
              <form onSubmit={handleJoinRoom} className="flex flex-col sm:flex-row gap-2">
                <input
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                  }
                  placeholder="Nhập mã (VD: RBK492)"
                  maxLength={8}
                  className="neo-input flex-1 font-mono text-sm font-bold tracking-widest uppercase text-center sm:text-left"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!connected || !joinCode.trim()}
                    className="neo-btn flex-1 sm:flex-none px-4 py-2.5 text-white text-xs font-extrabold"
                    style={{ background: 'var(--rt-accent)', borderColor: 'transparent' }}
                  >
                    Vào phòng
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleWatchRoom()}
                    disabled={!connected || !joinCode.trim()}
                    className="neo-btn px-3.5 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
                  >
                    <Eye className="w-3.5 h-3.5" style={{ color: 'var(--rt-accent)' }} /> Xem Live
                  </button>
                </div>
              </form>
            </div>

            {/* Compact Recent Match History */}
            {history.length > 0 && (
              <div className="neo-card p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--rt-text)' }}>
                  <History className="w-4 h-4" style={{ color: 'var(--rt-accent)' }} /> Lịch sử đối đầu gần đây
                </h3>
                <div className="space-y-1.5">
                  {history.slice(0, 6).map((m) => {
                    const won = m.winnerId === user.id;
                    const draw = !m.winnerId;
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs"
                        style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
                      >
                        <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--rt-text-muted)' }}>
                          #{m.roomCode} · {m.format}
                        </span>
                        <span className="font-semibold" style={{ color: 'var(--rt-text)' }}>
                          {m.player1Name}{' '}
                          <strong className="font-mono text-sm mx-1">
                            {m.player1Score} — {m.player2Score}
                          </strong>{' '}
                          {m.player2Name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                            won
                              ? 'bg-emerald-100 text-emerald-700'
                              : draw
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {won ? 'THẮNG' : draw ? 'HÒA' : 'THUA'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right 5/12: Friends & Online Invites */}
          <div className="lg:col-span-5">
            <SoloFriendsPanel
              overview={friendsOverview}
              loading={friendsLoading}
              connected={connected}
              invitedUserIds={invitedUserIds}
              onRefresh={refreshFriends}
              onInviteFriend={handleInviteFriend}
              inviteButtonLabel="Thách đấu"
            />
          </div>
        </div>
      ) : room.status === 'WAITING' && !isSpectator ? (
        /* ===== MÀN CUSTOM LOBBY (ĐỒNG BỘ THEME WEB APP — CHỌN BÊN & KHÁN GIẢ) ===== */
        <div className="space-y-4">
          {/* Lobby Header Bar */}
          <div className="neo-card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
              >
                <Swords className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold" style={{ color: 'var(--rt-text)' }}>
                    Phòng chờ Solo 1v1
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600">
                    ● ONLINE
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="px-2.5 py-0.5 rounded-md font-mono text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                  >
                    #{room.roomCode}
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
                  </button>
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                  Chủ phòng: <strong style={{ color: 'var(--rt-text)' }}>{hostDisplayName}</strong> · Chọn bên thi đấu hoặc xuống khu vực khán giả bất cứ lúc nào
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="p-1 rounded-xl inline-flex items-center gap-1"
                style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
              >
                {([
                  { id: 'FIRST_TO_5', label: 'First to 5' },
                  { id: 'BO5', label: 'BO5 (Chạm 3)' },
                  { id: 'AO5', label: 'Ao5 (WCA 5 ván)' },
                  { id: 'AO12', label: 'Ao12 (WCA 12 ván)' },
                ] as const).map((opt) => {
                  const active = room.format === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => void handleUpdateRoomFormat(opt.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:cursor-default"
                      style={
                        active
                          ? { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                          : { color: 'var(--rt-text-muted)' }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="neo-btn px-3.5 py-2 text-xs text-red-600 hover:bg-red-500 hover:text-white inline-flex items-center gap-1.5"
                style={{ background: 'var(--rt-surface)' }}
              >
                <LogOut className="w-3.5 h-3.5" /> Rời phòng
              </button>
            </div>
          </div>

          {/* Main 8/4 Custom Lobby Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT 8/12: 2 Battle Sides + Spectator Bench + Action Bar */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              {/* 2 Sides Card */}
              <div className="neo-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold" style={{ color: 'var(--rt-text)' }}>
                      Đội hình thi đấu (1v1)
                    </span>
                    <span className="text-xs" style={{ color: 'var(--rt-text-muted)' }}>
                      · Bấm vào ô trống để chuyển bên
                    </span>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => void handleSwapSides()}
                      className="neo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
                    >
                      ⇄ Đổi bên
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
                  {([
                    {
                      slotKey: 'p1' as const,
                      label: 'Bên Xanh · P1',
                      player: room.player1,
                      isReady: p1Ready,
                      accent: '#0071e3',
                      soft: 'rgba(0, 113, 227, 0.10)',
                    },
                    {
                      slotKey: 'p2' as const,
                      label: 'Bên Đỏ · P2',
                      player: room.player2,
                      isReady: p2Ready,
                      accent: '#ef4444',
                      soft: 'rgba(239, 68, 68, 0.10)',
                    },
                  ]).map((side, idx) => (
                    <div key={side.slotKey} className="contents">
                      {idx === 1 && (
                        <div className="md:col-span-1 flex items-center justify-center py-1">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-extrabold"
                            style={{
                              background: 'var(--rt-surface-soft)',
                              border: 'var(--rt-border-subtle)',
                              color: 'var(--rt-text-muted)',
                            }}
                          >
                            VS
                          </div>
                        </div>
                      )}
                      <div className="md:col-span-5">
                        {!side.player ? (
                          <button
                            type="button"
                            onClick={() => void handleSwitchSlot(side.slotKey)}
                            className="w-full h-full min-h-[160px] p-4 rounded-xl flex flex-col items-center justify-center gap-2.5 cursor-pointer text-center transition-colors"
                            style={{
                              border: '1.5px dashed rgba(148, 163, 184, 0.45)',
                              background: 'var(--rt-surface-soft)',
                            }}
                          >
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                              style={{ background: side.soft, color: side.accent }}
                            >
                              {side.label}
                            </span>
                            <div
                              className="neo-btn px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                              style={{
                                background: 'var(--rt-surface)',
                                color: 'var(--rt-text)',
                              }}
                            >
                              ⇄ Đổi chỗ sang bên này
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--rt-text-muted)' }}>
                              Vị trí đang trống
                            </div>
                          </button>
                        ) : (
                          <div
                            className="neo-card-sm h-full min-h-[160px] overflow-hidden flex flex-col justify-between"
                            style={{ borderTop: `3px solid ${side.accent}` }}
                          >
                            <div className="p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="px-2 py-0.5 rounded-md text-[11px] font-bold"
                                  style={{ background: side.soft, color: side.accent }}
                                >
                                  {side.label}
                                </span>
                                {side.isReady ? (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600">
                                    ✓ Đã sẵn sàng
                                  </span>
                                ) : (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                                    style={{
                                      background: 'var(--rt-surface-soft)',
                                      color: 'var(--rt-text-muted)',
                                    }}
                                  >
                                    Đang chờ...
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3">
                                <div
                                  className="w-11 h-11 rounded-xl text-white font-extrabold text-base flex items-center justify-center shrink-0"
                                  style={{ background: side.accent }}
                                >
                                  {(side.player.displayName[0] ?? 'C').toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className="text-sm font-extrabold truncate"
                                      style={{ color: 'var(--rt-text)' }}
                                    >
                                      {side.player.displayName}
                                    </span>
                                    {side.player.userId.toLowerCase() ===
                                      (room.hostUserId ?? '').toLowerCase() && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-600">
                                        Chủ phòng
                                      </span>
                                    )}
                                    {side.player.userId.toLowerCase() === user.id.toLowerCase() && (
                                      <span
                                        className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                                        style={{
                                          background: 'var(--rt-accent-soft)',
                                          color: 'var(--rt-accent)',
                                        }}
                                      >
                                        Bạn
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className="text-xs mt-0.5"
                                    style={{ color: 'var(--rt-text-muted)' }}
                                  >
                                    {side.isReady ? 'Đã khóa vị trí' : 'Chờ xác nhận sẵn sàng'}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div
                              className="px-4 py-2.5 flex items-center justify-between gap-2"
                              style={{
                                background: 'var(--rt-surface-soft)',
                                borderTop: 'var(--rt-border-subtle)',
                              }}
                            >
                              {side.player.userId.toLowerCase() === user.id.toLowerCase() ? (
                                <button
                                  type="button"
                                  onClick={() => void handleSwitchSlot('spectator')}
                                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                                  style={{ color: 'var(--rt-text-muted)' }}
                                >
                                  ↓ Xuống Khán giả
                                </button>
                              ) : isHost ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleMoveUserToSlot(side.player!.userId, 'spectator')
                                  }
                                  className="text-[11px] font-semibold text-red-600 cursor-pointer hover:underline"
                                >
                                  ↓ Chuyển xuống Khán giả
                                </button>
                              ) : (
                                <span
                                  className="text-[11px] font-medium"
                                  style={{ color: 'var(--rt-text-muted)' }}
                                >
                                  Đang ở {side.label}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Spectator Bench */}
              <div className="neo-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold" style={{ color: 'var(--rt-text)' }}>
                        Khán giả ({lobbySpectators.length})
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                        style={{
                          background: 'var(--rt-surface-soft)',
                          color: 'var(--rt-text-muted)',
                        }}
                      >
                        Xem trực tiếp
                      </span>
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                      Khán giả tự động vào chế độ xem live Scramble, đồng hồ và tỷ số khi trận đấu bắt đầu.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={copyWatchLink}
                      className="neo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1"
                      style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
                    >
                      {watchLinkCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {watchLinkCopied ? 'Đã chép link xem' : 'Link xem live'}
                    </button>
                    {meInRoom && (
                      <button
                        type="button"
                        onClick={() => void handleSwitchSlot('spectator')}
                        className="neo-btn px-3 py-1.5 text-xs"
                        style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
                      >
                        Chuyển xuống Khán giả
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 min-h-[40px] items-center pt-1">
                  {lobbySpectators.length === 0 ? (
                    <span className="text-xs" style={{ color: 'var(--rt-text-muted)' }}>
                      Chưa có khán giả nào trong phòng.
                    </span>
                  ) : (
                    lobbySpectators.map((spec) => (
                      <div
                        key={spec.userId}
                        className="px-3 py-1.5 rounded-xl flex items-center gap-2"
                        style={{
                          background: 'var(--rt-surface-soft)',
                          border: 'var(--rt-border-subtle)',
                        }}
                      >
                        <span className="w-6 h-6 rounded-md bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center">
                          {(spec.displayName[0] ?? 'K').toUpperCase()}
                        </span>
                        <span className="text-xs font-bold" style={{ color: 'var(--rt-text)' }}>
                          {spec.displayName}
                          {spec.userId.toLowerCase() === user.id.toLowerCase() ? ' (Bạn)' : ''}
                        </span>
                        {isHost && !room.player1 && (
                          <button
                            type="button"
                            onClick={() => void handleMoveUserToSlot(spec.userId, 'p1')}
                            className="text-[11px] font-bold cursor-pointer ml-1"
                            style={{ color: '#0071e3' }}
                          >
                            ↑ P1
                          </button>
                        )}
                        {isHost && !room.player2 && (
                          <button
                            type="button"
                            onClick={() => void handleMoveUserToSlot(spec.userId, 'p2')}
                            className="text-[11px] font-bold cursor-pointer ml-1"
                            style={{ color: '#ef4444' }}
                          >
                            ↑ P2
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Bottom Ready / Start Action Bar */}
              <div className="neo-card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  {!room.player1 || !room.player2 ? (
                    <span style={{ color: 'var(--rt-text-muted)' }}>
                      Cần đủ 2 người ở Bên Xanh (P1) và Bên Đỏ (P2) để bắt đầu.
                    </span>
                  ) : bothSidesReady ? (
                    <span className="text-emerald-600 font-bold">
                      ✓ Cả 2 bên đã sẵn sàng!{' '}
                      {isHost ? 'Bạn có thể bấm Bắt đầu ngay.' : 'Đang chờ chủ phòng bấm Bắt đầu...'}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--rt-text-muted)' }}>
                      Sẵn sàng:{' '}
                      <strong style={{ color: 'var(--rt-text)' }}>
                        {(p1Ready ? 1 : 0) + (p2Ready ? 1 : 0)}/2
                      </strong>{' '}
                      người chơi
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {meInRoom ? (
                    <button
                      type="button"
                      onClick={() => void handleSetReady(!myReady)}
                      className={`neo-btn px-4 py-2.5 text-xs ${
                        myReady ? 'bg-emerald-600 text-white' : ''
                      }`}
                      style={
                        myReady
                          ? { borderColor: 'transparent' }
                          : { background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }
                      }
                    >
                      {myReady ? '✓ Đã sẵn sàng (Bấm để hủy)' : 'Xác nhận Sẵn sàng (Enter)'}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold px-2" style={{ color: 'var(--rt-text-muted)' }}>
                      Bạn đang ở hàng ghế Khán giả
                    </span>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      disabled={!bothSidesReady}
                      onClick={() => void handleStartMatch()}
                      className="neo-btn px-5 py-2.5 text-xs"
                      style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
                    >
                      {bothSidesReady ? 'Bắt đầu trận đấu (Enter)' : 'Bắt đầu trận đấu'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT 4/12: Invite Online Friends + Lobby Chat */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              {/* Online Friends Invite */}
              <div className="neo-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold" style={{ color: 'var(--rt-text)' }}>
                    Mời bạn bè vào phòng
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600">
                    {friendsOverview.friends.filter((f) => f.isOnline).length} online
                  </span>
                </div>

                {friendsOverview.friends.filter((f) => f.isOnline).length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--rt-text-muted)' }}>
                    Hiện chưa có bạn bè nào đang online. Bạn có thể chép mã{' '}
                    <strong className="font-mono">#{room.roomCode}</strong> gửi cho bạn bè.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
                    {friendsOverview.friends
                      .filter((f) => f.isOnline)
                      .map((friend) => {
                        const alreadyInLobby = lobbyMemberIds.has(friend.userId.toLowerCase());
                        const invited = Boolean(invitedUserIds[friend.userId]);
                        return (
                          <div
                            key={friend.userId}
                            className="px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                            style={{
                              background: 'var(--rt-surface-soft)',
                              border: 'var(--rt-border-subtle)',
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative shrink-0">
                                <div
                                  className="w-8 h-8 rounded-lg text-white text-xs font-bold flex items-center justify-center"
                                  style={{ background: 'var(--rt-accent)' }}
                                >
                                  {(friend.displayName[0] ?? 'B').toUpperCase()}
                                </div>
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white absolute -bottom-0.5 -right-0.5" />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className="text-xs font-bold truncate"
                                  style={{ color: 'var(--rt-text)' }}
                                >
                                  {friend.displayName}
                                </div>
                                <div
                                  className="text-[11px] font-mono"
                                  style={{ color: 'var(--rt-text-muted)' }}
                                >
                                  {friend.bestSingleMs
                                    ? `PB ${formatMs(friend.bestSingleMs)}`
                                    : `${friend.soloWins}W - ${friend.soloLosses}L`}
                                </div>
                              </div>
                            </div>
                            {alreadyInLobby ? (
                              <span
                                className="px-2 py-1 rounded-md text-[11px] font-bold"
                                style={{
                                  background: 'var(--rt-surface)',
                                  color: 'var(--rt-text-muted)',
                                }}
                              >
                                Trong phòng
                              </span>
                            ) : invited ? (
                              <span className="px-2 py-1 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-600">
                                ✓ Đã mời
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleInviteFriend(friend)}
                                className="neo-btn px-3 py-1 text-[11px] text-white"
                                style={{ background: 'var(--rt-accent)', borderColor: 'transparent' }}
                              >
                                + Mời
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Lobby Chat */}
              <div className="flex-1">
                <SoloChatPanel
                  compact
                  messages={chatMessages}
                  currentUserId={user.id}
                  onSendMessage={handleSendChatMessage}
                />
              </div>
            </div>
          </div>
        </div>
      ) : effectiveSpectator ? (
        /* ===== SPECTATOR LIVE BROADCAST VIEW ===== */
        <div className="space-y-4">
          <div className="neo-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white text-[11px] font-extrabold flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" /> LIVE ({room.spectatorCount ?? 1})
              </span>
              <span className="font-mono text-sm font-extrabold" style={{ color: 'var(--rt-text)' }}>
                Phòng #{room.roomCode} · {room.format}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyWatchLink}
                className="neo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1"
                style={{ background: 'var(--rt-surface)', color: 'var(--rt-text)' }}
              >
                {watchLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {watchLinkCopied ? 'Đã copy link' : 'Copy link xem'}
              </button>
              <button
                onClick={() => void handleShareSoloCard()}
                className="neo-btn px-3 py-1.5 text-xs inline-flex items-center gap-1"
                style={{ background: 'var(--rt-surface)', color: 'var(--rt-text)' }}
              >
                <Share2 className="w-3.5 h-3.5" style={{ color: 'var(--rt-accent)' }} /> {shareDone ? 'Đã xuất ảnh' : 'Chia sẻ ảnh'}
              </button>
              <button
                onClick={() => void handleLeaveRoom()}
                className="neo-btn bg-rose-500 hover:bg-rose-600 text-white px-3 py-1.5 text-xs inline-flex items-center gap-1"
                style={{ borderColor: 'transparent' }}
              >
                <LogOut className="w-3.5 h-3.5" /> Rời xem
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[room.player1, room.player2].map((p, idx) => (
                  <div
                    key={idx}
                    className="neo-card p-5 flex items-center justify-between gap-3"
                    style={{ borderTop: `3px solid ${idx === 0 ? '#0071e3' : '#ef4444'}` }}
                  >
                    <div>
                      <div className="text-[11px] font-bold" style={{ color: 'var(--rt-text-muted)' }}>
                        {idx === 0 ? 'Bên Xanh · P1' : 'Bên Đỏ · P2'}
                      </div>
                      <div className="text-lg font-extrabold" style={{ color: 'var(--rt-text)' }}>
                        {p ? p.displayName : 'Đang chờ đối thủ...'}
                      </div>
                      {p && (
                        <span
                          className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                          style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                        >
                          {STATUS_LABELS[p.status] ?? p.status}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-4xl font-black tab-nums" style={{ color: 'var(--rt-text)' }}>
                      {p ? p.score : '—'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="neo-card p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase" style={{ color: 'var(--rt-accent)' }}>
                    Scramble Ván {room.currentRound}
                  </div>
                  <div className="font-mono text-sm font-bold mt-0.5" style={{ color: 'var(--rt-text)' }}>
                    {room.currentScramble}
                  </div>
                </div>
                <CubeNet2D scramble={room.currentScramble} stickerSize={10} />
              </div>
            </div>

            {amISpectatorInLobby && (
              <div className="lg:col-span-4">
                <SoloChatPanel
                  compact
                  messages={chatMessages}
                  currentUserId={user.id}
                  onSendMessage={handleSendChatMessage}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ===== MÀN 2–4: GLASSMORPHISM 8/4 ZERO-SCROLL ARENA (MẪU 07) ===== */
        <div className="space-y-3.5">
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

          {soloMedia.mediaError && (
            <div className="rounded-2xl bg-rose-50/90 border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-800">
              {soloMedia.mediaError}
            </div>
          )}

          {/* Top HUD Bar (1 compact row) */}
          <div
            className={`neo-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 transition-opacity duration-200 ${
              isSolvingFocus ? 'opacity-30' : 'opacity-100'
            }`}
          >
            {/* Left: Me */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm">
                {((meInRoom?.displayName ?? user.displayName)[0] ?? 'B').toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 truncate max-w-[120px]">
                  {meInRoom?.displayName ?? user.displayName}
                </div>
                <div className="text-[10.5px] font-semibold text-emerald-600">
                  {room.status === 'WAITING'
                    ? myReady
                      ? '✓ Đã sẵn sàng'
                      : '● Trong phòng'
                    : STATUS_LABELS[meInRoom?.status ?? 'SCRAMBLING']}
                </div>
              </div>
            </div>

            {/* Center: Score + Format + Room Code */}
            <div className="flex flex-col items-center text-center order-first sm:order-none w-full sm:w-auto">
              <div className="font-mono text-2xl sm:text-3xl font-black text-slate-900 tab-nums leading-none">
                <span className="text-emerald-600">
                  {isRoomAvg && myAo5Summary
                    ? myAo5Summary.count === avgTargetCount
                      ? formatAo5Value(myAo5FinishedMs ?? myAo5Summary.ao5Ms, myAo5Summary.isDnf)
                      : `${myCompletedCount}/${avgTargetCount}`
                    : meInRoom?.score ?? 0}
                </span>
                <span className="mx-2 text-slate-300">—</span>
                <span className="text-indigo-600">
                  {isRoomAvg && oppAo5Summary
                    ? oppAo5Summary.count === avgTargetCount
                      ? formatAo5Value(oppAo5FinishedMs ?? oppAo5Summary.ao5Ms, oppAo5Summary.isDnf)
                      : `${oppCompletedCount}/${avgTargetCount}`
                    : opponentInRoom?.score ?? 0}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-1 text-[10.5px] font-bold text-slate-500">
                <span>
                  {(room.matchNumber ?? 1) > 1 ? `Trận #${room.matchNumber} · ` : ''}
                  {isRoomAvg ? `${avgLabel} WCA` : room.format.replaceAll('_', ' ')} · Ván{' '}
                  {isRoomAvg
                    ? `${Math.min(myCompletedCount + (myAllDone ? 0 : 1), avgTargetCount)}/${avgTargetCount}`
                    : room.currentRound}
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-mono font-bold cursor-pointer transition-colors"
                  title="Chép mã phòng"
                >
                  #{room.roomCode}
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* Right: Opponent + Quick Actions */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="text-right min-w-0 hidden sm:block">
                <div className="text-xs font-extrabold text-slate-900 truncate max-w-[120px]">
                  {opponentInRoom?.displayName ?? 'Đang chờ...'}
                </div>
                <div className="text-[10.5px] font-semibold text-indigo-600">
                  {opponentInRoom
                    ? room.status === 'WAITING'
                      ? oppReady
                        ? '✓ Đã sẵn sàng'
                        : 'Chờ xác nhận'
                      : STATUS_LABELS[opponentInRoom.status]
                    : 'Chưa vào'}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-indigo-500 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm">
                {((opponentInRoom?.displayName ?? '?')[0] ?? '?').toUpperCase()}
              </div>

              <div className="flex items-center gap-1 pl-1 border-l border-slate-200/80">
                <button
                  type="button"
                  onClick={copyWatchLink}
                  className="p-2 rounded-full bg-white/90 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200/70 cursor-pointer transition-colors"
                  title={`Copy link xem live (${room.spectatorCount ?? 0} đang xem)`}
                >
                  {watchLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareSoloCard()}
                  className="p-2 rounded-full bg-white/90 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200/70 cursor-pointer transition-colors"
                  title="Xuất Share Card trận đấu"
                >
                  {shareDone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="p-2 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200/80 cursor-pointer transition-colors"
                  title="Rời phòng"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 8/4 Split Arena: Main Timer / Ready / Summary (8) | Cams + Chat Sidebar (4) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left 8/12: Primary Stage */}
            <div className="lg:col-span-8 flex flex-col gap-3">
              {room.status === 'WAITING' ? (
                opponentInRoom ? (
                  /* VS Ready-Check Card */
                  <div className="rounded-3xl bg-white/75 backdrop-blur-xl border border-white/90 shadow-[0_12px_32px_rgba(99,102,241,0.1)] p-6 md:p-8 text-center flex-1 flex flex-col items-center justify-center space-y-5">
                    <span className="px-3.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-extrabold inline-flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5" /> Đủ 2 người — Xác nhận sẵn sàng
                    </span>
                    <p className="text-xs font-medium text-slate-500 max-w-md">
                      Cả hai cần bấm <strong>Sẵn sàng</strong> để bắt đầu trận đấu. Bạn có thể test Cam/Mic và chat bên cột phải trước khi vào trận.
                    </p>

                    <div className="w-full max-w-md grid grid-cols-2 gap-3">
                      <div
                        className={`p-4 rounded-2xl border transition-all ${
                          myReady
                            ? 'bg-emerald-50/90 border-emerald-300 shadow-sm'
                            : 'bg-white/80 border-slate-200/80'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {meInRoom?.displayName ?? user.displayName} (Bạn)
                        </div>
                        <div
                          className={`text-[11px] font-bold mt-1 ${
                            myReady ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        >
                          {myReady ? '✓ Đã sẵn sàng' : '○ Chờ xác nhận'}
                        </div>
                      </div>

                      <div
                        className={`p-4 rounded-2xl border transition-all ${
                          oppReady
                            ? 'bg-emerald-50/90 border-emerald-300 shadow-sm'
                            : 'bg-white/80 border-slate-200/80'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {opponentInRoom.displayName}
                        </div>
                        <div
                          className={`text-[11px] font-bold mt-1 ${
                            oppReady ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        >
                          {oppReady ? '✓ Đã sẵn sàng' : '○ Chờ xác nhận'}
                        </div>
                      </div>
                    </div>

                    {myReady ? (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <span className="text-xs font-bold text-emerald-700">
                          ✓ Bạn đã sẵn sàng (1/2) — Đang chờ {opponentInRoom.displayName}...
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSetReady(false)}
                          className="rounded-full bg-white hover:bg-slate-100 border border-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Hủy sẵn sàng
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSetReady(true)}
                        className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white px-7 py-3 text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_10px_24px_rgba(16,185,129,0.3)] cursor-pointer transition-all"
                      >
                        <Check className="w-4 h-4" />
                        {oppReady ? 'Đối thủ đã sẵn sàng — Bắt đầu ngay!' : 'Sẵn sàng bắt đầu trận'}
                      </button>
                    )}
                  </div>
                ) : (
                  /* Waiting for Opponent Card */
                  <div className="rounded-3xl bg-white/75 backdrop-blur-xl border border-white/90 shadow-[0_12px_32px_rgba(99,102,241,0.1)] p-6 md:p-8 text-center flex-1 flex flex-col items-center justify-center space-y-4">
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
                      Đang chờ đối thủ vào phòng...
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className="group px-6 py-3 rounded-2xl bg-indigo-50/90 hover:bg-indigo-100/90 border border-indigo-200/80 transition-colors cursor-pointer"
                      title="Bấm để sao chép mã phòng"
                    >
                      <div className="text-4xl font-mono font-black tracking-widest text-indigo-700">
                        {room.roomCode}
                      </div>
                      <div className="text-[11px] font-bold text-indigo-500 mt-1">
                        {copied ? '✓ Đã sao chép mã phòng!' : 'Bấm vào mã để sao chép'}
                      </div>
                    </button>
                    <p className="text-xs font-medium text-slate-500 max-w-md">
                      Gửi mã trên cho bạn bè hoặc mời trực tiếp bạn đang Online bên dưới.
                    </p>

                    {onlineAvailableFriends.length > 0 && (
                      <div className="w-full max-w-md pt-3 border-t border-slate-200/70 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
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
                                className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all border ${
                                  invited
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-white hover:bg-indigo-600 hover:text-white text-slate-800 border-slate-200 shadow-xs'
                                }`}
                              >
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span>{friend.displayName}</span>
                                {invited ? <Check className="w-3.5 h-3.5" /> : <Swords className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              ) : room.status === 'FINISHED' ? (
                /* Post-Match Victory & Rematch Card */
                <div className="neo-card p-6 text-center flex-1 flex flex-col items-center justify-center space-y-4">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                  >
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <span
                      className="px-3 py-0.5 rounded-md text-[11px] font-bold"
                      style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                    >
                      Trận #{room.matchNumber ?? 1} · {room.format.replaceAll('_', ' ')}
                    </span>
                    <h3 className="text-2xl font-black pt-1" style={{ color: 'var(--rt-text)' }}>
                      {room.winnerId === user.id
                        ? 'Chúc mừng! Bạn đã chiến thắng!'
                        : room.winnerId === null
                          ? 'Trận đấu hòa!'
                          : 'Bạn đã thua trận này'}
                    </h3>
                    {isRoomAvg && myAo5Summary && oppAo5Summary && (
                      <p className="text-base font-mono font-extrabold tab-nums" style={{ color: 'var(--rt-accent)' }}>
                        {avgLabel}: {formatAo5Value(myAo5FinishedMs ?? myAo5Summary.ao5Ms, myAo5Summary.isDnf)} vs{' '}
                        {formatAo5Value(oppAo5FinishedMs ?? oppAo5Summary.ao5Ms, oppAo5Summary.isDnf)}
                      </p>
                    )}
                  </div>

                  {/* Rematch Controls */}
                  <div
                    className="w-full max-w-md p-4 rounded-xl space-y-3"
                    style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
                  >
                    {opponentLeftRoom ? (
                      <div className="text-xs font-bold text-rose-600">
                        {opponentInRoom?.displayName ?? 'Đối thủ'} đã rời phòng — không thể đấu lại.
                      </div>
                    ) : (
                      <>
                        {oppRematchVoted && !myRematchVoted && (
                          <div
                            className="px-3 py-1.5 rounded-lg text-xs font-extrabold"
                            style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                          >
                            {opponentInRoom?.displayName} muốn đấu lại ngay!
                          </div>
                        )}

                        <div className="flex items-center justify-center gap-1.5">
                          {(['FIRST_TO_5', 'BO5', 'AO5', 'AO12'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={myRematchVoted}
                              onClick={() => setRematchFormat(opt)}
                              className="neo-btn px-3 py-1 text-[11px]"
                              style={
                                rematchFormat === opt
                                  ? { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }
                                  : { background: 'var(--rt-surface)', color: 'var(--rt-text-muted)' }
                              }
                            >
                              {opt === 'FIRST_TO_5' ? 'FT5' : opt}
                            </button>
                          ))}
                        </div>

                        {myRematchVoted ? (
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <span className="text-xs font-bold text-emerald-600">
                              ✓ Đã sẵn sàng (1/2) — Đang chờ {opponentInRoom?.displayName}...
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCancelRematch()}
                              className="neo-btn px-3 py-1 text-[11px]"
                              style={{ background: 'var(--rt-surface)', color: 'var(--rt-text)' }}
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={rematchBusy}
                            onClick={() => void handleRequestRematch()}
                            className="neo-btn w-full py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5"
                            style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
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

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {opponentInRoom && !opponentIsFriend && !opponentHasPendingReq && (
                      <button
                        type="button"
                        disabled={addingOppFriend}
                        onClick={() => void handleAddOpponentAsFriend()}
                        className="neo-btn px-4 py-2 text-xs inline-flex items-center gap-1.5"
                        style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Kết bạn với {opponentInRoom.displayName}
                      </button>
                    )}
                    <button
                      onClick={handleLeaveRoom}
                      className="neo-btn px-4 py-2 text-xs"
                      style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text)' }}
                    >
                      Quay lại sảnh Solo
                    </button>
                  </div>
                </div>
              ) : (
                /* Active Live Timer Stage */
                <div className="neo-card p-4 sm:p-6 flex-1 flex flex-col items-center justify-between gap-4">
                  {/* Scramble Pill */}
                  <div
                    className="w-full px-4 py-2.5 rounded-xl text-center font-mono font-bold text-sm sm:text-base"
                    style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text)' }}
                  >
                    {isRoomAvg && !myAllDone && (
                      <span className="inline-block mr-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-extrabold align-middle">
                        #{Math.min(myCompletedCount + 1, avgTargetCount)}/{avgTargetCount}
                      </span>
                    )}
                    {activeScramble}
                  </div>

                  {/* Huge Clean Timer Area */}
                  <div
                    onPointerDown={myAllDone ? undefined : handlePressDown}
                    onPointerUp={myAllDone ? undefined : handlePressUp}
                    className={`w-full py-6 md:py-10 text-center select-none touch-none flex-1 flex flex-col items-center justify-center ${
                      myAllDone ? '' : 'cursor-pointer'
                    }`}
                  >
                    <div
                      className={`text-7xl md:text-8xl font-mono font-extrabold tracking-tight tab-nums transition-colors ${
                        phase === 'HOLDING'
                          ? 'text-rose-500'
                          : phase === 'READY'
                            ? 'text-emerald-500'
                            : phase === 'INSPECTING'
                              ? 'text-amber-500'
                              : phase === 'IDLE' && currentSubmittedSolve
                                ? currentSubmittedSolve.penalty === 'DNF'
                                  ? 'text-rose-600'
                                  : currentSubmittedSolve.penalty === 'PLUS2'
                                    ? 'text-amber-600'
                                    : 'text-slate-900'
                                : 'text-slate-900'
                      }`}
                    >
                      {phase === 'INSPECTING'
                        ? `${Math.max(0, inspectionLeft)}`
                        : phase === 'HOLDING' || phase === 'READY'
                          ? formatMs(0)
                          : phase === 'RUNNING'
                            ? formatMs(elapsedMs)
                            : currentSubmittedSolve
                              ? formatSolveDisplay(currentSubmittedSolve.effectiveMs, currentSubmittedSolve.penalty)
                              : myAllDone
                                ? 'DONE'
                                : formatMs(elapsedMs)}
                    </div>

                    {phase === 'IDLE' && currentSubmittedSolve && (
                      <div
                        className="mt-3 flex flex-wrap items-center justify-center gap-2"
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] font-bold text-slate-400">
                          Ván #{currentSubmittedSolve.roundNumber}:
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUpdateSolvePenalty('OK');
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                            currentSubmittedSolve.penalty === 'OK'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUpdateSolvePenalty(
                              currentSubmittedSolve.penalty === 'PLUS2' ? 'OK' : 'PLUS2'
                            );
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                            currentSubmittedSolve.penalty === 'PLUS2'
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50'
                          }`}
                        >
                          +2
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUpdateSolvePenalty(
                              currentSubmittedSolve.penalty === 'DNF' ? 'OK' : 'DNF'
                            );
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                            currentSubmittedSolve.penalty === 'DNF'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-rose-600 border-rose-300 hover:bg-rose-50'
                          }`}
                        >
                          DNF
                        </button>
                      </div>
                    )}

                    <p className="text-xs font-medium text-slate-500 mt-3">
                      {myAllDone
                        ? isRoomAvg
                          ? `Đã hoàn thành ${avgTargetCount}/${avgTargetCount} · Đang chờ đối thủ hoàn thành...`
                          : 'Đã ghi kết quả · Đang chờ đối thủ hoàn thành...'
                        : 'Nhấn Space / Chạm giữ 0.3s để bắt đầu Inspection 15s & bấm giờ'}
                    </p>
                    {canTimerRun && phase === 'IDLE' && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          void submitOnlineSolve(1, 'DNF');
                        }}
                        className="mt-2.5 px-3 py-1 rounded-lg text-[11px] font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                      >
                        Bỏ lượt (DNF)
                      </button>
                    )}
                  </div>

                  {/* Compact Ao5 / Ao12 Strip when format === AO5 | AO12 */}
                  {isRoomAvg && myAo5Summary && oppAo5Summary && (
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/70 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-800">
                          <span>BẠN</span>
                          {myAo5Summary.count === avgTargetCount - 1 && (
                            <span className="font-mono">
                              BPA {formatAo5Value(myAo5Summary.bpaMs, myAo5Summary.bpaDnf)} · WPA {formatAo5Value(myAo5Summary.wpaMs, myAo5Summary.wpaDnf)}
                            </span>
                          )}
                        </div>
                        <div className={`grid gap-1 ${avgTargetCount === 12 ? 'grid-cols-6' : 'grid-cols-5'}`}>
                          {Array.from({ length: avgTargetCount }, (_, idx) => idx).map((idx) => {
                            const r = room.rounds[idx];
                            const local = activeAvgSolvesMap[idx + 1];
                            const eff = r
                              ? amIPlayer1
                                ? r.p1EffectiveMs
                                : r.p2EffectiveMs
                              : local?.effectiveMs;
                            const pen = r
                              ? amIPlayer1
                                ? r.p1Penalty
                                : r.p2Penalty
                              : local?.penalty ?? 'OK';
                            const hasValue = Boolean(r) || Boolean(local);
                            const isCurrentSlot = !hasValue && idx === myCompletedCount && !myAllDone;
                            const dropped =
                              myAo5Summary.count === avgTargetCount &&
                              (myAo5Summary.bestIndex === idx || myAo5Summary.worstIndex === idx);
                            const txt = hasValue ? formatSolveDisplay(eff ?? null, pen) : `#${idx + 1}`;
                            return (
                              <div
                                key={idx}
                                className={`px-1 py-0.5 rounded-lg font-mono text-[10px] font-bold text-center truncate ${
                                  !hasValue
                                    ? isCurrentSlot
                                      ? 'bg-emerald-100/90 text-emerald-700 ring-1 ring-emerald-400'
                                      : 'bg-white/60 text-slate-400'
                                    : dropped
                                      ? 'bg-slate-200/80 text-slate-500 line-through'
                                      : 'bg-white text-slate-800 shadow-2xs'
                                }`}
                              >
                                {dropped ? `(${txt})` : txt}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-extrabold text-indigo-800">
                          <span>ĐỐI THỦ</span>
                          {oppAo5Summary.count === avgTargetCount - 1 && (
                            <span className="font-mono">
                              BPA {formatAo5Value(oppAo5Summary.bpaMs, oppAo5Summary.bpaDnf)} · WPA {formatAo5Value(oppAo5Summary.wpaMs, oppAo5Summary.wpaDnf)}
                            </span>
                          )}
                        </div>
                        <div className={`grid gap-1 ${avgTargetCount === 12 ? 'grid-cols-6' : 'grid-cols-5'}`}>
                          {Array.from({ length: avgTargetCount }, (_, idx) => idx).map((idx) => {
                            const r = room.rounds[idx];
                            const oppDoneHidden = !r && idx < oppCompletedCount;
                            const eff = r ? (amIPlayer1 ? r.p2EffectiveMs : r.p1EffectiveMs) : undefined;
                            const pen = r ? (amIPlayer1 ? r.p2Penalty : r.p1Penalty) : 'OK';
                            const dropped =
                              oppAo5Summary.count === avgTargetCount &&
                              (oppAo5Summary.bestIndex === idx || oppAo5Summary.worstIndex === idx);
                            const txt = r
                              ? formatSolveDisplay(eff ?? null, pen)
                              : oppDoneHidden
                                ? '✓'
                                : `#${idx + 1}`;
                            return (
                              <div
                                key={idx}
                                className={`px-1 py-0.5 rounded-lg font-mono text-[10px] font-bold text-center truncate ${
                                  !r
                                    ? oppDoneHidden
                                      ? 'bg-indigo-100 text-indigo-600'
                                      : 'bg-white/60 text-slate-400'
                                    : dropped
                                      ? 'bg-slate-200/80 text-slate-500 line-through'
                                      : 'bg-white text-slate-800 shadow-2xs'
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

                  {/* Compact CubeNet 2D Preview */}
                  <div className={`transition-opacity duration-200 ${isSolvingFocus ? 'opacity-20' : 'opacity-100'}`}>
                    <CubeNet2D scramble={activeScramble} stickerSize={10} />
                  </div>
                </div>
              )}

              {/* Media & Quick Sticker Dock */}
              <div
                className={`neo-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 transition-opacity duration-200 ${
                  isSolvingFocus ? 'opacity-20 pointer-events-none' : 'opacity-100'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void soloMedia.toggleMic()}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      soloMedia.micEnabled
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                    }`}
                  >
                    {soloMedia.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-rose-500" />}
                    {soloMedia.micEnabled ? 'Mic ON' : 'Mic'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void soloMedia.toggleCam()}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      soloMedia.camEnabled
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                    }`}
                  >
                    {soloMedia.camEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-rose-500" />}
                    {soloMedia.camEnabled ? 'Cam ON' : 'Cam'}
                  </button>

                  <button
                    type="button"
                    onClick={soloMedia.toggleSpeaker}
                    className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    title={soloMedia.speakerMuted ? 'Bật tiếng đối thủ' : 'Tắt tiếng đối thủ'}
                  >
                    {soloMedia.speakerMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                    )}
                    {soloMedia.speakerMuted ? 'Tắt loa' : 'Loa'}
                  </button>

                  {soloMedia.hasMultipleCameras && soloMedia.camEnabled && (
                    <button
                      type="button"
                      onClick={() => void soloMedia.switchCamera()}
                      className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <SwitchCamera className="w-3.5 h-3.5" /> Đổi cam
                    </button>
                  )}
                </div>

                {/* Quick Stickers */}
                <div className="flex flex-wrap items-center gap-1">
                  {QUICK_STICKERS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSendChatMessage(item.label, 'sticker')}
                      className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-amber-100 active:scale-95 border border-slate-200/80 text-[11px] font-bold text-slate-700 cursor-pointer transition-all"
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
                    className={`lg:hidden px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      chatOpen ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Chat
                    {unreadChat > 0 && !chatOpen && (
                      <span className="px-1.5 rounded-full bg-rose-500 text-white text-[9.5px]">
                        {unreadChat}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Right 4/12: Stacked Cams + Integrated Chat Sidebar (Auto-Dim Focus!) */}
            <div
              className={`lg:col-span-4 flex flex-col gap-3 transition-opacity duration-200 ${
                isSolvingFocus ? 'opacity-20 pointer-events-none' : 'opacity-100'
              }`}
            >
              {/* Side-by-Side Compact Cams */}
              <div className="grid grid-cols-2 gap-2.5">
                <SoloBroadcastCamCard
                  compact
                  name={meInRoom?.displayName ?? user.displayName}
                  isMe={true}
                  stream={soloMedia.localStream}
                  camEnabled={soloMedia.camEnabled}
                  micEnabled={soloMedia.micEnabled}
                  speaking={soloMedia.localSpeaking}
                  statusLabel={
                    room.status === 'WAITING'
                      ? myReady
                        ? '✓ Sẵn sàng'
                        : 'Chờ Ready'
                      : STATUS_LABELS[meInRoom?.status ?? 'SCRAMBLING']
                  }
                  reaction={myReaction}
                />
                <SoloBroadcastCamCard
                  compact
                  name={opponentInRoom?.displayName ?? 'Đối thủ'}
                  isMe={false}
                  stream={soloMedia.remoteStream}
                  camEnabled={soloMedia.remoteCamEnabled}
                  micEnabled={soloMedia.remoteMicEnabled}
                  speaking={soloMedia.remoteSpeaking}
                  statusLabel={
                    opponentInRoom
                      ? room.status === 'WAITING'
                        ? oppReady
                          ? '✓ Sẵn sàng'
                          : 'Chờ Ready'
                        : STATUS_LABELS[opponentInRoom.status]
                      : 'Đang chờ...'
                  }
                  reaction={oppReaction}
                  waitingText={opponentInRoom ? undefined : 'Chờ vào...'}
                />
              </div>

              {/* Integrated Chat & Icon Panel */}
              {chatOpen && (
                <SoloChatPanel
                  compact
                  messages={chatMessages}
                  currentUserId={user.id}
                  onSendMessage={handleSendChatMessage}
                />
              )}
            </div>
          </div>

          {/* Compact Rounds Log */}
          {room.rounds.length > 0 && (
            <div
              className={`neo-card p-3.5 transition-opacity duration-200 ${
                isSolvingFocus ? 'opacity-20' : 'opacity-100'
              }`}
            >
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                Diễn biến các ván ({room.rounds.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-xs font-mono">
                {room.rounds.map((r) => (
                  <div
                    key={r.roundNumber}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/85 border border-white/90 text-[11px]"
                  >
                    <span className="font-bold text-slate-400">#{r.roundNumber}</span>
                    <span className="font-bold text-slate-800 truncate">
                      {formatSolveDisplay(r.p1EffectiveMs, r.p1Penalty)} vs{' '}
                      {formatSolveDisplay(r.p2EffectiveMs, r.p2Penalty)}
                    </span>
                    <span
                      className={`font-sans font-bold text-[10px] px-1.5 py-0.5 rounded-full ${
                        r.winnerId === null
                          ? 'bg-slate-100 text-slate-500'
                          : r.winnerId === user.id
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {r.winnerId === null ? 'Hòa' : r.winnerId === user.id ? 'Thắng' : 'Thua'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
