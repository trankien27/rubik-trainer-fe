import { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Check,
  X,
  Swords,
  UserMinus,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMs } from '../lib/cubeEngine';
import type { FriendItemDto, FriendsOverviewDto, UserSearchItemDto } from '../types/api';

interface SoloFriendsPanelProps {
  overview: FriendsOverviewDto;
  loading: boolean;
  connected: boolean;
  invitedUserIds: Record<string, boolean>;
  onRefresh: () => Promise<void>;
  onInviteFriend: (friend: FriendItemDto) => Promise<void>;
  inviteButtonLabel?: string;
}

export function SoloFriendsPanel({
  overview,
  loading,
  connected,
  invitedUserIds,
  onRefresh,
  onInviteFriend,
  inviteButtonLabel = 'Thách đấu',
}: SoloFriendsPanelProps) {
  const [tab, setTab] = useState<'friends' | 'requests' | 'search'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchItemDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const onlineCount = overview.friends.filter((f) => f.isOnline).length;
  const incomingCount = overview.incomingRequests.length;

  const flashMsg = (msg: string) => {
    setActionMsg(msg);
    window.setTimeout(() => setActionMsg((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    if (tab !== 'search') return;
    const q = searchQuery.trim();
    if (q.length < 1) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.searchUsers(q);
        setSearchResults(res);
      } catch (err) {
        setSearchResults([]);
        flashMsg(err instanceof Error ? err.message : 'Lỗi tìm kiếm người chơi.');
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, tab]);

  const handleSendRequest = async (u: UserSearchItemDto) => {
    setBusyId(u.userId);
    try {
      const res = await api.sendFriendRequest({ targetUserId: u.userId });
      flashMsg(res.message);
      setSearchResults((prev) =>
        prev.map((item) =>
          item.userId === u.userId
            ? { ...item, relationStatus: res.status === 'ACCEPTED' ? 'FRIEND' : 'PENDING_OUT' }
            : item
        )
      );
      await onRefresh();
    } catch (err) {
      flashMsg(err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (friendshipId: string) => {
    setBusyId(friendshipId);
    try {
      await api.acceptFriendRequest(friendshipId);
      flashMsg('Đã chấp nhận lời mời kết bạn!');
      await onRefresh();
    } catch (err) {
      flashMsg(err instanceof Error ? err.message : 'Lỗi chấp nhận lời mời.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (friendshipId: string) => {
    setBusyId(friendshipId);
    try {
      await api.declineFriendRequest(friendshipId);
      await onRefresh();
    } catch (err) {
      flashMsg(err instanceof Error ? err.message : 'Lỗi hủy lời mời.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveFriend = async (friend: FriendItemDto) => {
    if (!window.confirm(`Hủy kết bạn với ${friend.displayName}?`)) return;
    setBusyId(friend.userId);
    try {
      await api.removeFriend(friend.userId);
      flashMsg(`Đã hủy kết bạn với ${friend.displayName}.`);
      await onRefresh();
    } catch (err) {
      flashMsg(err instanceof Error ? err.message : 'Lỗi hủy kết bạn.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="neo-card p-4 flex flex-col gap-3 h-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
          >
            <Users className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold leading-tight" style={{ color: 'var(--rt-text)' }}>
              Bạn bè &amp; Online
            </h3>
            <span className="text-[11px] font-semibold text-emerald-600">
              ● {onlineCount} đang trực tuyến
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading}
          className="neo-btn p-2"
          style={{ background: 'var(--rt-surface-soft)', color: 'var(--rt-text-muted)' }}
          title="Làm mới danh sách"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div
        className="grid grid-cols-3 gap-1 p-1 rounded-xl"
        style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setTab('friends')}
          className="py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
          style={
            tab === 'friends'
              ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', boxShadow: 'var(--rt-shadow-sm)' }
              : { color: 'var(--rt-text-muted)' }
          }
        >
          Bạn bè ({overview.friends.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className="py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1"
          style={
            tab === 'requests'
              ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', boxShadow: 'var(--rt-shadow-sm)' }
              : { color: 'var(--rt-text-muted)' }
          }
        >
          Lời mời
          {incomingCount > 0 && (
            <span className="px-1.5 rounded-full bg-rose-500 text-white text-[9.5px] font-black">
              {incomingCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('search')}
          className="py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1"
          style={
            tab === 'search'
              ? { background: 'var(--rt-surface)', color: 'var(--rt-text)', boxShadow: 'var(--rt-shadow-sm)' }
              : { color: 'var(--rt-text-muted)' }
          }
        >
          <UserPlus className="w-3 h-3" /> Thêm bạn
        </button>
      </div>

      {actionMsg && (
        <div
          className="px-3 py-2 rounded-xl text-xs font-semibold"
          style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
        >
          {actionMsg}
        </div>
      )}

      {/* Tab 1: Friends List */}
      {tab === 'friends' && (
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
          {overview.friends.length === 0 ? (
            <div
              className="p-5 rounded-xl text-center space-y-2.5"
              style={{ background: 'var(--rt-surface-soft)', border: '1px dashed rgba(148,163,184,0.4)' }}
            >
              <p className="text-xs font-medium" style={{ color: 'var(--rt-text-muted)' }}>
                Chưa có bạn bè nào. Tìm tên hiển thị hoặc username để kết bạn và mời đấu 1 chạm!
              </p>
              <button
                type="button"
                onClick={() => setTab('search')}
                className="neo-btn px-4 py-2 text-xs inline-flex items-center gap-1.5"
                style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
              >
                <UserPlus className="w-3.5 h-3.5" /> Tìm &amp; Kết bạn ngay
              </button>
            </div>
          ) : (
            overview.friends.map((friend) => {
              const invited = Boolean(invitedUserIds[friend.userId]);
              return (
                <div
                  key={friend.userId}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl"
                  style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black text-white"
                        style={{ background: friend.isOnline ? 'var(--rt-accent)' : '#94a3b8' }}
                      >
                        {(friend.displayName[0] ?? '?').toUpperCase()}
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                          friend.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: 'var(--rt-text)' }}>
                        {friend.displayName}
                      </div>
                      <div className="text-[10.5px] font-medium truncate" style={{ color: 'var(--rt-text-muted)' }}>
                        {friend.isOnline
                          ? friend.inRoom
                            ? 'Đang trong phòng'
                            : 'Đang online'
                          : 'Offline'}{' '}
                        · {friend.soloWins}W-{friend.soloLosses}L
                        {friend.bestSingleMs ? ` · PB ${formatMs(friend.bestSingleMs)}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {friend.isOnline && !friend.inRoom && (
                      <button
                        type="button"
                        disabled={!connected || invited}
                        onClick={() => void onInviteFriend(friend)}
                        className="neo-btn px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1"
                        style={
                          invited
                            ? { background: 'var(--rt-surface)', color: '#16a34a' }
                            : { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }
                        }
                      >
                        {invited ? (
                          <>
                            <Check className="w-3 h-3" /> Đã mời
                          </>
                        ) : (
                          <>
                            <Swords className="w-3 h-3" /> {inviteButtonLabel}
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === friend.userId}
                      onClick={() => void handleRemoveFriend(friend)}
                      className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                      title="Hủy kết bạn"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Requests */}
      {tab === 'requests' && (
        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-0.5">
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Lời mời nhận được ({overview.incomingRequests.length})
            </div>
            {overview.incomingRequests.length === 0 ? (
              <div className="text-xs font-medium text-slate-400 px-2 py-2">
                Không có lời mời nào đang chờ.
              </div>
            ) : (
              overview.incomingRequests.map((req) => (
                <div
                  key={req.friendshipId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-amber-50/90 border border-amber-200/80"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{req.displayName}</div>
                    <div className="text-[10.5px] font-mono text-slate-500">@{req.username}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.friendshipId}
                      onClick={() => void handleAccept(req.friendshipId)}
                      className="px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" /> Đồng ý
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.friendshipId}
                      onClick={() => void handleDecline(req.friendshipId)}
                      className="p-1.5 rounded-full bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {overview.outgoingRequests.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Đã gửi ({overview.outgoingRequests.length})
              </div>
              {overview.outgoingRequests.map((req) => (
                <div
                  key={req.friendshipId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/80 border border-slate-200/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{req.displayName}</div>
                    <div className="text-[10.5px] font-mono text-slate-500">@{req.username}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === req.friendshipId}
                    onClick={() => void handleDecline(req.friendshipId)}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3 h-3" /> Hủy
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Search & Add Friends */}
      {tab === 'search' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên hiển thị (có/không dấu) hoặc username..."
              className="neo-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>

          {searching && (
            <div className="text-xs font-medium text-slate-500 px-1">Đang tìm kiếm...</div>
          )}

          {!searching && searchQuery.trim().length >= 1 && searchResults.length === 0 && (
            <div className="text-xs font-medium text-slate-500 px-1">
              Không tìm thấy người chơi nào khớp "{searchQuery.trim()}".
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
              {searchResults.map((u) => (
                <div
                  key={u.userId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/85 border border-white/90 shadow-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        u.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{u.displayName}</div>
                      <div className="text-[10.5px] font-mono text-slate-500 truncate">
                        @{u.username}
                      </div>
                    </div>
                  </div>

                  {u.relationStatus === 'FRIEND' ? (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                      ✓ Bạn bè
                    </span>
                  ) : u.relationStatus === 'PENDING_OUT' ? (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold">
                      Đã gửi
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === u.userId}
                      onClick={() => void handleSendRequest(u)}
                      className="neo-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                      style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
                    >
                      <UserPlus className="w-3 h-3" />
                      {u.relationStatus === 'PENDING_IN' ? 'Chấp nhận' : 'Kết bạn'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
