import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as signalR from '@microsoft/signalr';
import { api, ensureFreshAccessToken } from '../lib/api';
import { playBeep } from '../lib/sound';
import type { FriendsOverviewDto, SoloRoomInvite } from '../types/api';

export type RealtimeConnectionState = 'connected' | 'reconnecting' | 'disconnected';

const EMPTY_FRIENDS: FriendsOverviewDto = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
};

interface RealtimeContextValue {
  connection: signalR.HubConnection | null;
  connectionState: RealtimeConnectionState;
  connected: boolean;
  reconnectNow: () => Promise<void>;
  friendsOverview: FriendsOverviewDto;
  friendsLoading: boolean;
  refreshFriends: () => Promise<void>;
  incomingInvite: SoloRoomInvite | null;
  dismissInvite: () => void;
  declineInvite: () => Promise<void>;
  pendingAutoJoinCode: string | null;
  requestAutoJoin: (roomCode: string) => void;
  consumeAutoJoinCode: () => string | null;
  soloBadgeCount: number;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export function RealtimeProvider({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  const [connection, setConnection] = useState<signalR.HubConnection | null>(null);
  const [connectionState, setConnectionState] =
    useState<RealtimeConnectionState>('disconnected');
  const [friendsOverview, setFriendsOverview] = useState<FriendsOverviewDto>(EMPTY_FRIENDS);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [incomingInvite, setIncomingInvite] = useState<SoloRoomInvite | null>(null);
  const [pendingAutoJoinCode, setPendingAutoJoinCode] = useState<string | null>(null);

  const connRef = useRef<signalR.HubConnection | null>(null);
  const inviteTimerRef = useRef<number | null>(null);

  const refreshFriends = useCallback(async () => {
    if (!userId) return;
    setFriendsLoading(true);
    try {
      const data = await api.getFriends();
      setFriendsOverview(data);
    } catch {
      // ignore transient offline error
    } finally {
      setFriendsLoading(false);
    }
  }, [userId]);

  const startConnection = useCallback(async (conn: signalR.HubConnection) => {
    if (conn.state !== signalR.HubConnectionState.Disconnected) return;
    setConnectionState('reconnecting');
    try {
      await conn.start();
      setConnectionState('connected');
    } catch {
      setConnectionState('disconnected');
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setConnection(null);
      setConnectionState('disconnected');
      setFriendsOverview(EMPTY_FRIENDS);
      setIncomingInvite(null);
      setPendingAutoJoinCode(null);
      return;
    }

    void refreshFriends();

    const apiBase = import.meta.env.VITE_API_URL || '';
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(`${apiBase}/hubs/solo`, {
        accessTokenFactory: () => ensureFreshAccessToken(),
        transport: signalR.HttpTransportType.WebSockets,
        skipNegotiation: true,
      })
      .withAutomaticReconnect([0, 1000, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    conn.onreconnecting(() => {
      setConnectionState('reconnecting');
    });

    conn.onreconnected(() => {
      setConnectionState('connected');
      void refreshFriends();
    });

    conn.onclose(() => {
      setConnectionState('disconnected');
    });

    conn.on('RoomInviteReceived', (invite: SoloRoomInvite) => {
      setIncomingInvite(invite);
      if (inviteTimerRef.current) window.clearTimeout(inviteTimerRef.current);
      inviteTimerRef.current = window.setTimeout(() => {
        setIncomingInvite((cur) => (cur?.roomCode === invite.roomCode ? null : cur));
      }, 60_000);
      try {
        playBeep(880, 110, 2);
      } catch {
        // ignore audio errors
      }
    });

    conn.on('FriendUpdated', () => {
      void refreshFriends();
    });

    conn.on('FriendPresenceChanged', (friendUserId: string, isOnline: boolean, inRoom: boolean) => {
      setFriendsOverview((prev) => {
        const updated = prev.friends.map((f) =>
          f.userId.toLowerCase() === friendUserId.toLowerCase()
            ? { ...f, isOnline, inRoom: isOnline && inRoom }
            : f
        );
        updated.sort((a, b) => {
          if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
          if (a.inRoom !== b.inRoom) return a.inRoom ? 1 : -1;
          return a.displayName.localeCompare(b.displayName);
        });
        return { ...prev, friends: updated };
      });
    });

    connRef.current = conn;
    setConnection(conn);
    void startConnection(conn).then(() => {
      if (conn.state === signalR.HubConnectionState.Connected) {
        void refreshFriends();
      }
    });

    // Reconnect automatically when browser tab returns online
    const onOnline = () => {
      if (connRef.current && connRef.current.state === signalR.HubConnectionState.Disconnected) {
        void startConnection(connRef.current);
      }
    };
    window.addEventListener('online', onOnline);

    return () => {
      window.removeEventListener('online', onOnline);
      if (inviteTimerRef.current) window.clearTimeout(inviteTimerRef.current);
      void conn.stop();
      connRef.current = null;
      setConnection(null);
      setConnectionState('disconnected');
    };
  }, [userId, refreshFriends, startConnection]);

  const reconnectNow = useCallback(async () => {
    if (!connRef.current) return;
    await startConnection(connRef.current);
    if (connRef.current.state === signalR.HubConnectionState.Connected) {
      void refreshFriends();
    }
  }, [startConnection, refreshFriends]);

  const dismissInvite = useCallback(() => {
    setIncomingInvite(null);
  }, []);

  const declineInvite = useCallback(async () => {
    const inv = incomingInvite;
    setIncomingInvite(null);
    if (!inv || !connRef.current) return;
    try {
      await connRef.current.invoke('DeclineRoomInvite', inv.roomCode, inv.fromUserId);
    } catch {
      // ignore
    }
  }, [incomingInvite]);

  const requestAutoJoin = useCallback((roomCode: string) => {
    setIncomingInvite(null);
    setPendingAutoJoinCode(roomCode);
  }, []);

  const consumeAutoJoinCode = useCallback(() => {
    const code = pendingAutoJoinCode;
    if (code) setPendingAutoJoinCode(null);
    return code;
  }, [pendingAutoJoinCode]);

  const soloBadgeCount =
    friendsOverview.incomingRequests.length + (incomingInvite ? 1 : 0);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      connection,
      connectionState,
      connected: connectionState === 'connected',
      reconnectNow,
      friendsOverview,
      friendsLoading,
      refreshFriends,
      incomingInvite,
      dismissInvite,
      declineInvite,
      pendingAutoJoinCode,
      requestAutoJoin,
      consumeAutoJoinCode,
      soloBadgeCount,
    }),
    [
      connection,
      connectionState,
      reconnectNow,
      friendsOverview,
      friendsLoading,
      refreshFriends,
      incomingInvite,
      dismissInvite,
      declineInvite,
      pendingAutoJoinCode,
      requestAutoJoin,
      consumeAutoJoinCode,
      soloBadgeCount,
    ]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) {
    throw new Error('useRealtime must be used inside <RealtimeProvider>');
  }
  return ctx;
}
