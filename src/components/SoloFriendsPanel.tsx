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
  inviteButtonLabel = 'Mời đấu',
}: SoloFriendsPanelProps) {
  const [tab, setTab] = useState<'friends' | 'requests' | 'search'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchItemDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const onlineCount = overview.friends.filter((f) => f.isOnline).length;
  const incomingCount = overview.incomingRequests.length;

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

  const flashMsg = (msg: string) => {
    setActionMsg(msg);
    window.setTimeout(() => setActionMsg((cur) => (cur === msg ? null : cur)), 3200);
  };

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
    <div className="neo-card p-4 space-y-3">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black flex items-center gap-1.5">
          <Users className="w-4 h-4 text-[#3b82f6]" />
          Bạn bè &amp; Mời đấu Online
          <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] border border-zinc-900 text-[10px] font-black text-emerald-800">
            {onlineCount} online
          </span>
        </h3>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black cursor-pointer ${
              tab === 'friends' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-900'
            }`}
          >
            Bạn bè ({overview.friends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black cursor-pointer inline-flex items-center gap-1 ${
              tab === 'requests' ? 'bg-[#facc15] text-zinc-950' : 'bg-white text-zinc-900'
            }`}
          >
            Lời mời
            {incomingCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#ef4444] text-white text-[10px]">
                {incomingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black cursor-pointer inline-flex items-center gap-1 ${
              tab === 'search' ? 'bg-[#22c55e] text-zinc-950' : 'bg-white text-zinc-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" /> Thêm bạn
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="p-1.5 rounded-lg border-2 border-zinc-900 bg-white hover:bg-zinc-100 cursor-pointer"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="px-3 py-1.5 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 text-xs font-bold text-zinc-900">
          {actionMsg}
        </div>
      )}

      {/* Tab 1: Friends List */}
      {tab === 'friends' && (
        <div className="space-y-2">
          {overview.friends.length === 0 ? (
            <div className="p-5 rounded-xl bg-zinc-50 border-2 border-dashed border-zinc-300 text-center space-y-2">
              <p className="text-xs font-bold text-zinc-500">
                Bạn chưa có bạn bè nào. Tìm username để kết bạn và mời đấu Solo 1v1 nhanh!
              </p>
              <button
                type="button"
                onClick={() => setTab('search')}
                className="neo-btn bg-[#22c55e] text-zinc-950 px-3 py-1.5 text-xs inline-flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" /> Tìm &amp; Kết bạn ngay
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {overview.friends.map((friend) => {
                const invited = Boolean(invitedUserIds[friend.userId]);
                return (
                  <div
                    key={friend.userId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 border-2 border-zinc-900"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full border border-zinc-900 shrink-0 ${
                            friend.isOnline ? 'bg-[#22c55e]' : 'bg-zinc-300'
                          }`}
                        />
                        <span className="text-xs font-black truncate">{friend.displayName}</span>
                        <span className="text-[10px] font-mono text-zinc-500 truncate">
                          @{friend.username}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] font-bold text-zinc-600">
                        <span>
                          {friend.isOnline
                            ? friend.inRoom
                              ? '⚔️ Đang trong phòng'
                              : '● Đang online'
                            : '○ Offline'}
                        </span>
                        <span>•</span>
                        <span>
                          {friend.soloWins}W-{friend.soloLosses}L
                        </span>
                        {friend.bestSingleMs && (
                          <>
                            <span>•</span>
                            <span className="font-mono">PB {formatMs(friend.bestSingleMs)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {friend.isOnline && !friend.inRoom && (
                        <button
                          type="button"
                          disabled={!connected || invited}
                          onClick={() => void onInviteFriend(friend)}
                          className={`px-2.5 py-1.5 rounded-lg border-2 border-zinc-900 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${
                            invited
                              ? 'bg-[#dcfce7] text-emerald-800'
                              : 'bg-[#ef4444] text-white hover:brightness-105'
                          }`}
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
                        className="p-1.5 rounded-lg border-2 border-zinc-900 bg-white hover:bg-[#fee2e2] text-zinc-600 hover:text-red-700 cursor-pointer"
                        title="Hủy kết bạn"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Incoming & Outgoing Requests */}
      {tab === 'requests' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-black uppercase text-zinc-500">
              Lời mời nhận được ({overview.incomingRequests.length})
            </div>
            {overview.incomingRequests.length === 0 ? (
              <div className="text-xs font-bold text-zinc-400 px-2 py-2">
                Không có lời mời kết bạn nào đang chờ.
              </div>
            ) : (
              overview.incomingRequests.map((req) => (
                <div
                  key={req.friendshipId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#fef9c3] border-2 border-zinc-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate">{req.displayName}</div>
                    <div className="text-[10px] font-mono text-zinc-600">@{req.username}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.friendshipId}
                      onClick={() => void handleAccept(req.friendshipId)}
                      className="px-2.5 py-1 rounded-lg bg-[#22c55e] text-zinc-950 border-2 border-zinc-900 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Đồng ý
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.friendshipId}
                      onClick={() => void handleDecline(req.friendshipId)}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-[#fee2e2] text-zinc-900 border-2 border-zinc-900 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Từ chối
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {overview.outgoingRequests.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase text-zinc-500">
                Đã gửi lời mời ({overview.outgoingRequests.length})
              </div>
              {overview.outgoingRequests.map((req) => (
                <div
                  key={req.friendshipId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 border-2 border-zinc-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate">{req.displayName}</div>
                    <div className="text-[10px] font-mono text-zinc-500">@{req.username}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === req.friendshipId}
                    onClick={() => void handleDecline(req.friendshipId)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-200 border-2 border-zinc-900 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3 h-3" /> Hủy lời mời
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
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nhập tên hiển thị (có/không dấu) hoặc username..."
              className="neo-input w-full pl-9 text-xs py-2"
            />
          </div>

          {searching && (
            <div className="text-xs font-bold text-zinc-500 px-1">Đang tìm kiếm...</div>
          )}

          {!searching && searchQuery.trim().length >= 1 && searchResults.length === 0 && (
            <div className="text-xs font-bold text-zinc-500 px-1">
              Không tìm thấy người chơi nào khớp "{searchQuery.trim()}".
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-1.5">
              {searchResults.map((u) => (
                <div
                  key={u.userId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 border-2 border-zinc-900"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full border border-zinc-900 shrink-0 ${
                        u.isOnline ? 'bg-[#22c55e]' : 'bg-zinc-300'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-black truncate">{u.displayName}</div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate">
                        @{u.username}
                      </div>
                    </div>
                  </div>

                  {u.relationStatus === 'FRIEND' ? (
                    <span className="px-2 py-1 rounded-lg bg-[#dcfce7] border border-zinc-900 text-[11px] font-black text-emerald-800">
                      ✓ Bạn bè
                    </span>
                  ) : u.relationStatus === 'PENDING_OUT' ? (
                    <span className="px-2 py-1 rounded-lg bg-zinc-200 border border-zinc-900 text-[11px] font-black text-zinc-700">
                      Đã gửi
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === u.userId}
                      onClick={() => void handleSendRequest(u)}
                      className="px-2.5 py-1 rounded-lg bg-[#22c55e] text-zinc-950 border-2 border-zinc-900 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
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
