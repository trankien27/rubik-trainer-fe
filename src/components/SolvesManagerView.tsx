import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Clock,
  Copy,
  ListOrdered,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import type { SessionDto, SolveDto, SolvePenalty, UserDto } from '../types/api';

type SortKey = 'time_asc' | 'time_desc' | 'date_desc' | 'date_asc';
type PenaltyFilter = 'ALL' | SolvePenalty;

interface SolvesManagerViewProps {
  user: UserDto | null;
  sessions: SessionDto[];
  localSolves: SolveDto[];
  onMutateLocalPenalty: (solveId: string, penalty: SolvePenalty) => Promise<void>;
  onDeleteLocalSolve: (solveId: string) => Promise<void>;
  onRemoteMutated: () => Promise<void>;
}

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'time_asc', label: 'Thời gian: Nhanh nhất' },
  { key: 'time_desc', label: 'Thời gian: Chậm nhất' },
  { key: 'date_desc', label: 'Ngày giải: Mới nhất' },
  { key: 'date_asc', label: 'Ngày giải: Cũ nhất' },
];

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
  } catch {
    return '—';
  }
}

export function SolvesManagerView({
  user,
  sessions,
  localSolves,
  onMutateLocalPenalty,
  onDeleteLocalSolve,
  onRemoteMutated,
}: SolvesManagerViewProps) {
  const [allSolves, setAllSolves] = useState<SolveDto[]>(localSolves);
  const [allSessions, setAllSessions] = useState<SessionDto[]>(sessions);
  const [loading, setLoading] = useState<boolean>(Boolean(user));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('time_asc');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [penaltyFilter, setPenaltyFilter] = useState<PenaltyFilter>('ALL');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDeleteSolve, setPendingDeleteSolve] = useState<SolveDto | null>(null);

  const sessionNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of allSessions) map[s.id] = s.name;
    return map;
  }, [allSessions]);

  const loadAll = useCallback(async () => {
    if (!user) {
      setAllSessions(sessions);
      setAllSolves(localSolves);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const sessList = await api.getSessions();
      setAllSessions(sessList);
      if (sessList.length === 0) {
        setAllSolves([]);
        return;
      }
      const results = await Promise.all(
        sessList.map((s) =>
          api
            .getSessionSolves(s.id)
            .then((res) => res.solves)
            .catch(() => [] as SolveDto[])
        )
      );
      setAllSolves(results.flat());
    } catch {
      setAllSolves(localSolves);
    } finally {
      setLoading(false);
    }
  }, [localSolves, sessions, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = allSolves.filter((s) => {
      if (sessionFilter !== 'ALL' && s.sessionId !== sessionFilter) return false;
      if (penaltyFilter !== 'ALL' && s.penalty !== penaltyFilter) return false;
      if (q) {
        const sessName = (sessionNameMap[s.sessionId] || '').toLowerCase();
        const inScramble = s.scramble.toLowerCase().includes(q);
        const inComment = (s.comment || '').toLowerCase().includes(q);
        if (!inScramble && !inComment && !sessName.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'date_desc') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'date_asc') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }

      // Sort by time: DNF always placed at the bottom
      const aDnf = a.penalty === 'DNF' || a.effectiveMs === null;
      const bDnf = b.penalty === 'DNF' || b.effectiveMs === null;
      if (aDnf && bDnf) {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (aDnf) return 1;
      if (bDnf) return -1;

      const diff = (a.effectiveMs as number) - (b.effectiveMs as number);
      return sortBy === 'time_asc' ? diff : -diff;
    });
  }, [allSolves, penaltyFilter, search, sessionFilter, sessionNameMap, sortBy]);

  const summary = useMemo(() => {
    const valid = filteredAndSorted
      .map((s) => s.effectiveMs)
      .filter((x): x is number => x !== null);
    const dnfCount = filteredAndSorted.filter(
      (s) => s.penalty === 'DNF' || s.effectiveMs === null
    ).length;
    return {
      total: filteredAndSorted.length,
      best: valid.length > 0 ? Math.min(...valid) : null,
      worst: valid.length > 0 ? Math.max(...valid) : null,
      mean: valid.length > 0 ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null,
      dnfCount,
    };
  }, [filteredAndSorted]);

  const handleSetPenalty = async (solve: SolveDto, nextPenalty: SolvePenalty) => {
    if (solve.penalty === nextPenalty || busyId) return;
    setBusyId(solve.id);
    const nextEff =
      nextPenalty === 'DNF' ? null : nextPenalty === 'PLUS2' ? solve.rawMs + 2000 : solve.rawMs;
    setAllSolves((prev) =>
      prev.map((s) =>
        s.id === solve.id ? { ...s, penalty: nextPenalty, effectiveMs: nextEff } : s
      )
    );
    try {
      if (!user || solve.id.startsWith('guest-')) {
        await onMutateLocalPenalty(solve.id, nextPenalty);
      } else {
        await api.updateSolve(solve.id, { penalty: nextPenalty });
        await onRemoteMutated();
      }
    } catch {
      void loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (solve: SolveDto) => {
    if (busyId) return;
    setPendingDeleteSolve(solve);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteSolve || busyId) return;
    const solve = pendingDeleteSolve;
    setPendingDeleteSolve(null);

    setBusyId(solve.id);
    setAllSolves((prev) => prev.filter((s) => s.id !== solve.id));
    try {
      if (!user || solve.id.startsWith('guest-')) {
        await onDeleteLocalSolve(solve.id);
      } else {
        await api.deleteSolve(solve.id);
        await onRemoteMutated();
      }
    } catch {
      void loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyScramble = async (solve: SolveDto) => {
    try {
      await navigator.clipboard.writeText(solve.scramble);
      setCopiedId(solve.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === solve.id ? null : cur)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="neo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700">
            <ListOrdered className="w-3.5 h-3.5" />
            QUẢN LÝ LƯỢT GIẢI
          </div>
          <h2 className="text-xl font-black tracking-tight mt-1.5">
            Tất cả lượt giải Rubik ({summary.total})
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {user
              ? `Đang hiển thị toàn bộ lượt giải từ ${allSessions.length} phiên của ${user.displayName}.`
              : 'Đang hiển thị lượt giải lưu cục bộ (chế độ khách). Đăng nhập để đồng bộ mọi phiên.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="neo-btn bg-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="neo-card p-3 text-center">
          <div className="text-[10px] font-black uppercase text-zinc-500">Tổng lượt</div>
          <div className="font-mono text-lg font-black mt-0.5">{summary.total}</div>
        </div>
        <div className="neo-card p-3 text-center">
          <div className="text-[10px] font-black uppercase text-zinc-500">Nhanh nhất (PB)</div>
          <div className="font-mono text-lg font-black text-emerald-600 mt-0.5">
            {formatMs(summary.best)}
          </div>
        </div>
        <div className="neo-card p-3 text-center">
          <div className="text-[10px] font-black uppercase text-zinc-500">Trung bình</div>
          <div className="font-mono text-lg font-black mt-0.5">{formatMs(summary.mean)}</div>
        </div>
        <div className="neo-card p-3 text-center">
          <div className="text-[10px] font-black uppercase text-zinc-500">Chậm nhất</div>
          <div className="font-mono text-lg font-black text-orange-600 mt-0.5">
            {formatMs(summary.worst)}
          </div>
        </div>
        <div className="neo-card p-3 text-center col-span-2 sm:col-span-1">
          <div className="text-[10px] font-black uppercase text-zinc-500">DNF</div>
          <div className="font-mono text-lg font-black text-red-600 mt-0.5">{summary.dnfCount}</div>
        </div>
      </div>

      {/* Toolbar: Sort by Time / Date + Filters + Search */}
      <div className="neo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                className={`neo-btn px-3 py-1.5 text-xs font-black flex items-center gap-1.5 ${
                  active ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-700'
                }`}
              >
                {opt.key === 'time_asc' ? (
                  <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                ) : opt.key === 'time_desc' ? (
                  <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo scramble, tên phiên hoặc ghi chú..."
              aria-label="Tìm theo scramble, tên phiên hoặc ghi chú"
              className="w-full pl-9 pr-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            aria-label="Lọc theo phiên giải"
            className="px-3 py-2 text-xs font-bold rounded-xl border border-zinc-300 bg-white"
          >
            <option value="ALL">Tất cả phiên ({allSessions.length})</option>
            {allSessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200">
            {(['ALL', 'OK', 'PLUS2', 'DNF'] as PenaltyFilter[]).map((pf) => (
              <button
                key={pf}
                type="button"
                onClick={() => setPenaltyFilter(pf)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition ${
                  penaltyFilter === pf
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {pf === 'ALL' ? 'Tất cả' : pf === 'PLUS2' ? '+2' : pf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Solves Table */}
      <div className="neo-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm font-bold text-zinc-500">
            Đang tải toàn bộ lượt giải...
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            {allSolves.length === 0 ? (
              <>
                <p className="text-sm font-black text-zinc-800">Chưa có lượt giải nào được ghi nhận.</p>
                <p className="text-xs font-semibold text-zinc-500">
                  Hãy quay lại WCA Timer để bấm giờ lượt giải đầu tiên của bạn.
                </p>
                <a
                  href="/timer"
                  className="neo-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-black"
                  style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                >
                  Mở WCA Timer
                </a>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-zinc-500">
                  Chưa có lượt giải nào khớp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSessionFilter('ALL');
                    setPenaltyFilter('ALL');
                  }}
                  className="neo-btn bg-white px-3.5 py-1.5 text-xs font-black"
                >
                  Xóa bộ lọc
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-3.5 w-12">#</th>
                  <th className="py-3 px-3.5">Thời gian</th>
                  <th className="py-3 px-3.5">Phiên</th>
                  <th className="py-3 px-3.5">Scramble</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Ngày giờ</th>
                  <th className="py-3 px-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 text-xs">
                {filteredAndSorted.map((solve, idx) => {
                  const isBest = summary.best !== null && solve.effectiveMs === summary.best;
                  const isBusy = busyId === solve.id;
                  return (
                    <tr key={solve.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-2.5 px-3.5 font-mono font-bold text-zinc-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono text-sm font-black ${
                              solve.penalty === 'DNF'
                                ? 'text-red-600'
                                : isBest
                                  ? 'text-emerald-600'
                                  : 'text-zinc-900'
                            }`}
                          >
                            {formatSolveDisplay(solve.effectiveMs, solve.penalty)}
                          </span>
                          {isBest && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-black">
                              PB
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-bold">
                          {sessionNameMap[solve.sessionId] || 'Local'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 max-w-md">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11.5px] text-zinc-700 break-words">
                            {solve.scramble}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyScramble(solve)}
                            className="p-1 rounded hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700 shrink-0"
                            title="Chép scramble"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {copiedId === solve.id && (
                            <span className="text-[10px] font-bold text-emerald-600 shrink-0">
                              Đã chép
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap text-zinc-500 font-medium">
                        {formatDateTime(solve.createdAt)}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {(['OK', 'PLUS2', 'DNF'] as SolvePenalty[]).map((pen) => {
                            const active = solve.penalty === pen;
                            return (
                              <button
                                key={pen}
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSetPenalty(solve, pen)}
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-black border transition ${
                                  active
                                    ? 'bg-zinc-900 text-white border-zinc-900'
                                    : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                                }`}
                              >
                                {pen === 'PLUS2' ? '+2' : pen}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(solve)}
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 ml-1 cursor-pointer"
                            title="Xoá lượt giải"
                            aria-label="Xoá lượt giải"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pendingDeleteSolve && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setPendingDeleteSolve(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-solve-title"
            className="neo-card w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 id="delete-solve-title" className="text-base font-black text-zinc-900">
                Xác nhận xoá lượt giải?
              </h3>
              <p className="text-xs font-semibold text-zinc-600">
                Bạn sắp xoá lượt giải{' '}
                <strong className="font-mono text-zinc-900">
                  {formatSolveDisplay(pendingDeleteSolve.effectiveMs, pendingDeleteSolve.penalty)}
                </strong>{' '}
                ({formatDateTime(pendingDeleteSolve.createdAt)}). Thao tác này không thể hoàn tác.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteSolve(null)}
                className="neo-btn bg-white px-3.5 py-2 text-xs text-zinc-700"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="neo-btn bg-red-600 text-white px-3.5 py-2 text-xs"
              >
                Xoá lượt giải
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
