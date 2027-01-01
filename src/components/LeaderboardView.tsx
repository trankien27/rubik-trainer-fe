import { useCallback, useEffect, useState } from 'react';
import { Trophy, Medal, User as UserIcon, Globe, Swords, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { formatMs } from '../lib/cubeEngine';
import { DailyChallengeView } from './DailyChallengeView';
import type {
  GlobalLeaderboardEntryDto,
  PersonalLeaderboardDto,
  UserDto,
} from '../types/api';

interface LeaderboardViewProps {
  user: UserDto | null;
  onRequireLogin: () => void;
  scope?: 'global' | 'personal' | 'daily';
  onScopeChange?: (scope: 'global' | 'personal' | 'daily') => void;
}

export function LeaderboardView({
  user,
  onRequireLogin,
  scope: controlledScope,
  onScopeChange,
}: LeaderboardViewProps) {
  const [internalScope, setInternalScope] = useState<'global' | 'personal' | 'daily'>(
    controlledScope ?? 'daily'
  );
  const scope = controlledScope ?? internalScope;
  const setScope = (next: 'global' | 'personal' | 'daily') => {
    setInternalScope(next);
    onScopeChange?.(next);
  };
  const [metric, setMetric] = useState<'ao5' | 'ao12' | 'single'>('ao5');
  const [personalTab, setPersonalTab] = useState<'single' | 'ao5' | 'ao12'>('ao5');
  const [globalRows, setGlobalRows] = useState<GlobalLeaderboardEntryDto[]>([]);
  const [personalData, setPersonalData] = useState<PersonalLeaderboardDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const handleRetry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (scope === 'global') {
          const rows = await api.getGlobalLeaderboard(metric);
          if (!cancelled) setGlobalRows(rows);
        } else if (scope === 'personal' && user) {
          const data = await api.getPersonalLeaderboard();
          if (!cancelled) setPersonalData(data);
        }
      } catch {
        if (!cancelled) {
          setError('Không thể tải dữ liệu bảng xếp hạng từ máy chủ. Vui lòng thử lại.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [scope, metric, user, reloadKey]);

  const personalEntries =
    personalTab === 'single'
      ? personalData?.topSingles ?? []
      : personalTab === 'ao5'
        ? personalData?.topAo5 ?? []
        : personalData?.topAo12 ?? [];

  if (scope === 'daily') {
    return <DailyChallengeView user={user} onRequireLogin={onRequireLogin} />;
  }

  return (
    <div className="space-y-4">
      {/* Header Switcher (Only Community vs Personal; Daily Ao5 has its own Sidebar tab) */}
      <div className="neo-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="p-2 rounded-xl"
            style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
          >
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-tight">Bảng Xếp Hạng 3x3x3</h2>
            <p className="text-xs font-semibold text-zinc-500">
              Theo dõi kỷ lục cá nhân &amp; tranh top Ao5 / Ao12 toàn hệ thống
            </p>
          </div>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-zinc-500/8 gap-1">
          <button
            onClick={() => setScope('global')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              scope === 'global' ? 'shadow-xs' : 'text-zinc-600 hover:bg-white/60'
            }`}
            style={
              scope === 'global'
                ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                : undefined
            }
          >
            <Globe className="w-3.5 h-3.5" /> Cộng đồng
          </button>
          <button
            onClick={() => setScope('personal')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              scope === 'personal' ? 'shadow-xs' : 'text-zinc-600 hover:bg-white/60'
            }`}
            style={
              scope === 'personal'
                ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                : undefined
            }
          >
            <UserIcon className="w-3.5 h-3.5" /> Cá nhân
          </button>
        </div>
      </div>

      {error && (
        <div className="neo-card p-4 bg-[#fee2e2] text-xs font-bold text-[#991b1b] flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="neo-btn bg-white text-zinc-900 px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Thử lại
          </button>
        </div>
      )}

      {scope === 'global' ? (
        <div className="space-y-4">
          {/* Metric Filter */}
          <div className="inline-flex p-1 rounded-xl bg-zinc-500/8 gap-1">
            {(['ao5', 'ao12', 'single'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  metric === m
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-600 hover:bg-white/60'
                }`}
              >
                {m === 'ao5' ? 'Top Ao5' : m === 'ao12' ? 'Top Ao12' : 'Top Single'}
              </button>
            ))}
          </div>

          <div className="neo-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 font-semibold text-zinc-500 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3 w-16">Hạng</th>
                    <th className="px-4 py-3">Cuber</th>
                    <th className="px-4 py-3">
                      {metric === 'ao5' ? 'Best Ao5' : metric === 'ao12' ? 'Best Ao12' : 'Best Single'}
                    </th>
                    <th className="px-4 py-3">Tổng Solves</th>
                    <th className="px-4 py-3">Solo Wins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 font-semibold">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                        Đang tải bảng xếp hạng...
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                        Không thể hiển thị bảng xếp hạng lúc này. Hãy bấm <strong>Thử lại</strong> ở trên.
                      </td>
                    </tr>
                  ) : globalRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                        Chưa có kỷ lục nào được ghi nhận cho chỉ số này. Hãy là người đầu tiên!
                      </td>
                    </tr>
                  ) : (
                    globalRows.map((row) => {
                      const isMe = user?.id === row.userId;
                      return (
                        <tr
                          key={row.userId}
                          className={isMe ? 'bg-[#dcfce7]' : 'hover:bg-[#fef9c3]'}
                        >
                          <td className="px-4 py-3 font-black">
                            {row.rank <= 3 ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border-2 border-zinc-900 ${
                                  row.rank === 1
                                    ? 'bg-[#facc15]'
                                    : row.rank === 2
                                      ? 'bg-zinc-200'
                                      : 'bg-[#fdba74]'
                                }`}
                              >
                                <Medal className="w-3.5 h-3.5" /> #{row.rank}
                              </span>
                            ) : (
                              `#${row.rank}`
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-black text-sm">{row.displayName}</div>
                            <div className="text-[11px] text-zinc-500">@{row.username}</div>
                          </td>
                          <td className="px-4 py-3 font-mono font-black text-base text-[#ef4444] tab-nums">
                            {formatMs(row.timeMs)}s
                          </td>
                          <td className="px-4 py-3 font-mono">{row.totalSolves}</td>
                          <td className="px-4 py-3 font-mono text-[#2563eb]">{row.soloWins}W</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : !user ? (
        <div className="neo-card p-8 text-center space-y-3">
          <p className="text-sm font-black">Đăng nhập để xem Bảng Xếp Hạng Cá nhân &amp; đồng bộ kỷ lục PB!</p>
          <button onClick={onRequireLogin} className="neo-btn bg-[#ef4444] text-white px-5 py-2.5 text-xs">
            Đăng nhập / Đăng ký ngay
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Personal PB Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="neo-card p-4 bg-[#dcfce7]">
              <div className="text-xs font-extrabold text-zinc-700">PB Single</div>
              <div className="text-2xl font-mono font-black text-[#16a34a] mt-1 tab-nums">
                {formatMs(personalData?.bestSingleMs)}s
              </div>
            </div>
            <div className="neo-card p-4 bg-[#fee2e2]">
              <div className="text-xs font-extrabold text-zinc-700">PB Ao5</div>
              <div className="text-2xl font-mono font-black text-[#ef4444] mt-1 tab-nums">
                {formatMs(personalData?.bestAo5Ms)}s
              </div>
            </div>
            <div className="neo-card p-4 bg-[#dbeafe]">
              <div className="text-xs font-extrabold text-zinc-700">PB Ao12</div>
              <div className="text-2xl font-mono font-black text-[#2563eb] mt-1 tab-nums">
                {formatMs(personalData?.bestAo12Ms)}s
              </div>
            </div>
            <div className="neo-card p-4 bg-[#fef08a]">
              <div className="text-xs font-extrabold text-zinc-700 flex items-center gap-1">
                <Swords className="w-3.5 h-3.5" /> Solo 1v1
              </div>
              <div className="text-2xl font-mono font-black mt-1">
                {personalData?.soloWins ?? 0}W - {personalData?.soloLosses ?? 0}L
              </div>
            </div>
          </div>

          {/* Personal Top 10 Tabs */}
          <div className="flex gap-2">
            {(['ao5', 'ao12', 'single'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setPersonalTab(t)}
                className={`neo-btn px-3.5 py-1.5 text-xs ${
                  personalTab === t ? 'bg-[#f97316] text-white' : 'bg-white'
                }`}
              >
                Top 10 {t.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="neo-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fef08a] border-b-2 border-zinc-900 font-black uppercase">
                  <tr>
                    <th className="px-4 py-2.5 w-14">#</th>
                    <th className="px-4 py-2.5">Thành tích</th>
                    <th className="px-4 py-2.5">Session</th>
                    <th className="px-4 py-2.5">Scramble</th>
                    <th className="px-4 py-2.5">Ngày</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 font-bold">
                  {personalEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                        Chưa có dữ liệu cho mục này.
                      </td>
                    </tr>
                  ) : (
                    personalEntries.map((item, idx) => (
                      <tr key={`${item.solveId}-${idx}`} className="hover:bg-[#fef9c3]">
                        <td className="px-4 py-2.5 font-black">#{idx + 1}</td>
                        <td className="px-4 py-2.5 font-mono font-black text-sm text-[#ef4444] tab-nums">
                          {formatMs(item.timeMs)}s
                        </td>
                        <td className="px-4 py-2.5">{item.sessionName}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-600 max-w-xs truncate">
                          {item.scramble}
                        </td>
                        <td className="px-4 py-2.5 text-zinc-500">
                          {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
