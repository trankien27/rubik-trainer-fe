import { useCallback, useEffect, useState } from 'react';
import {
  Shield,
  Users,
  Timer,
  Swords,
  Search,
  KeyRound,
  Trophy,
  Copy,
  Check,
  X,
  Trash2,
  RefreshCw,
  Palette,
  Sparkles,
  Terminal,
  Play,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMs, formatSolveDisplay } from '../lib/cubeEngine';
import { UI_THEMES, type UiThemeId } from '../lib/themes';
import {
  USER_ROLE,
  type AdminDashboardDto,
  type AdminResetPasswordResponse,
  type AdminSqlResponse,
  type AdminUserAchievementsDto,
  type AdminUserDto,
  type UserDto,
} from '../types/api';

const SQL_PRESETS = [
  {
    label: 'Xóa user mẫu (@demo)',
    sql: `DELETE FROM "Users"\nWHERE "Email" LIKE '%@demo.rubiktrainer.local';`,
  },
  {
    label: 'Đếm số dòng các bảng',
    sql: `SELECT\n  (SELECT COUNT(*) FROM "Users") AS users,\n  (SELECT COUNT(*) FROM "Solves") AS solves,\n  (SELECT COUNT(*) FROM "Matches") AS matches,\n  (SELECT COUNT(*) FROM "DailyChallengeEntries") AS daily_entries;`,
  },
  {
    label: 'Top 20 BXH Ao5',
    sql: `SELECT u."DisplayName", u."Username", ROUND(r."BestAo5Ms" / 1000.0, 2) AS best_ao5_s, r."TotalSolves"\nFROM "UserRecords" r\nJOIN "Users" u ON u."Id" = r."UserId"\nWHERE r."BestAo5Ms" IS NOT NULL\nORDER BY r."BestAo5Ms" ASC\nLIMIT 20;`,
  },
  {
    label: '20 User mới nhất',
    sql: `SELECT "Username", "DisplayName", "Email", "Role", "CreatedAt"\nFROM "Users"\nORDER BY "CreatedAt" DESC\nLIMIT 20;`,
  },
];

interface AdminDashboardViewProps {
  currentUser: UserDto;
  activeTheme: UiThemeId;
  onChangeTheme: (theme: UiThemeId) => Promise<void>;
}

export function AdminDashboardView({
  currentUser,
  activeTheme,
  onChangeTheme,
}: AdminDashboardViewProps) {
  const [data, setData] = useState<AdminDashboardDto | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [themeSaving, setThemeSaving] = useState<UiThemeId | null>(null);
  const [themeNotice, setThemeNotice] = useState<string | null>(null);

  // Admin SQL Console state
  const [sqlText, setSqlText] = useState(SQL_PRESETS[0].sql);
  const [sqlRunning, setSqlRunning] = useState(false);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [sqlResult, setSqlResult] = useState<AdminSqlResponse | null>(null);

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminUserDto | null>(null);
  const [customPassword, setCustomPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetResult, setResetResult] = useState<AdminResetPasswordResponse | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  // Achievements drawer/modal state
  const [achData, setAchData] = useState<AdminUserAchievementsDto | null>(null);
  const [achLoading, setAchLoading] = useState(false);

  const loadDashboard = useCallback(async (q?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminDashboard(q);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu Admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    void loadDashboard(search);
  }

  function openResetModal(user: AdminUserDto) {
    setResetTarget(user);
    setCustomPassword('');
    setResetResult(null);
    setCopiedPwd(false);
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetLoading(true);
    setError(null);
    try {
      const res = await api.adminResetPassword(resetTarget.id, customPassword);
      setResetResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Khôi phục mật khẩu thất bại.');
    } finally {
      setResetLoading(false);
    }
  }

  function copyTemporaryPassword() {
    if (!resetResult) return;
    void navigator.clipboard.writeText(resetResult.temporaryPassword);
    setCopiedPwd(true);
    setTimeout(() => setCopiedPwd(false), 1800);
  }

  async function handleToggleRole(u: AdminUserDto) {
    const nextRole = u.role === USER_ROLE.ADMIN ? USER_ROLE.USER : USER_ROLE.ADMIN;
    setError(null);
    try {
      const updated = await api.adminSetUserRole(u.id, nextRole);
      setData((prev) =>
        prev
          ? {
              ...prev,
              stats: {
                ...prev.stats,
                adminCount: prev.stats.adminCount + (nextRole === USER_ROLE.ADMIN ? 1 : -1),
              },
              users: prev.users.map((item) => (item.id === u.id ? updated : item)),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi quyền người dùng.');
    }
  }

  async function openAchievements(userId: string) {
    setAchLoading(true);
    setAchData(null);
    setError(null);
    try {
      const res = await api.getAdminUserAchievements(userId);
      setAchData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thành tích người chơi.');
    } finally {
      setAchLoading(false);
    }
  }

  async function handleDeleteSolve(solveId: string) {
    if (!achData) return;
    setError(null);
    try {
      await api.adminDeleteSolve(solveId);
      const refreshed = await api.getAdminUserAchievements(achData.user.id);
      setAchData(refreshed);
      void loadDashboard(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lượt giải.');
    }
  }

  async function handleSelectTheme(themeId: UiThemeId) {
    if (themeId === activeTheme || themeSaving) return;
    setThemeSaving(themeId);
    setThemeNotice(null);
    setError(null);
    try {
      await onChangeTheme(themeId);
      const meta = UI_THEMES.find((t) => t.id === themeId);
      setThemeNotice(`Đã áp dụng giao diện "${meta?.name ?? themeId}" cho toàn hệ thống.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình giao diện.');
    } finally {
      setThemeSaving(null);
    }
  }

  async function handleRunSql() {
    const trimmed = sqlText.trim();
    if (!trimmed || sqlRunning) return;

    const isDestructive = /\b(delete|drop|truncate|update|alter)\b/i.test(trimmed);
    if (
      isDestructive &&
      !window.confirm('Câu lệnh này sẽ THAY ĐỔI hoặc XÓA dữ liệu thật trong PostgreSQL. Bạn chắc chắn muốn chạy?')
    ) {
      return;
    }

    setSqlRunning(true);
    setSqlError(null);
    setSqlResult(null);
    try {
      const res = await api.adminExecuteSql(trimmed);
      setSqlResult(res);
      if (isDestructive) {
        void loadDashboard(search);
      }
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Không thể thực thi SQL.');
    } finally {
      setSqlRunning(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="neo-card p-4 flex flex-wrap items-center justify-between gap-3 bg-[#f3e8ff]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#9333ea] text-white border-2 border-zinc-900">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black leading-tight">Admin Dashboard</h2>
            <p className="text-xs font-bold text-zinc-700">
              Quản lý tài khoản (Role 1: Admin • Role 2: User), khôi phục mật khẩu &amp; kiểm tra thành tích
            </p>
          </div>
        </div>
        <button
          onClick={() => void loadDashboard(search)}
          className="neo-btn bg-white px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
        </button>
      </div>

      {error && (
        <div className="neo-card p-3 bg-[#fee2e2] text-xs font-bold text-[#991b1b]">{error}</div>
      )}

      {/* Global UI Theme Switcher (Admin Only) */}
      <div className="neo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
            >
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black leading-tight flex items-center gap-1.5">
                Mẫu giao diện hệ thống <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              </h3>
              <p className="text-xs font-semibold text-zinc-500">
                Chọn mẫu giao diện áp dụng toàn cục cho RubikTrainer (mặc định: Bento Glass)
              </p>
            </div>
          </div>
          {themeNotice && (
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              {themeNotice}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {UI_THEMES.map((t) => {
            const isSelected = activeTheme === t.id;
            const isSaving = themeSaving === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={Boolean(themeSaving)}
                onClick={() => void handleSelectTheme(t.id)}
                className={`neo-card-sm p-3 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected ? 'ring-2 ring-indigo-500' : 'hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-black leading-snug">{t.name}</div>
                    <div className="text-[11px] font-semibold text-zinc-500">{t.tagline}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    {t.swatches.map((hex, idx) => (
                      <span
                        key={idx}
                        className="w-3.5 h-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">{t.description}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {t.mode === 'dark' ? 'Dark' : 'Light'}
                  </span>
                  {isSelected ? (
                    <span
                      className="text-[11px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1"
                      style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                    >
                      <Check className="w-3 h-3" /> Đang dùng
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-zinc-500">
                      {isSaving ? 'Đang lưu...' : 'Áp dụng'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Admin SQL Console */}
      <div className="neo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-zinc-900 text-white flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black leading-tight">SQL Console (PostgreSQL • Chỉ Admin)</h3>
              <p className="text-xs font-semibold text-zinc-500">
                Chạy trực tiếp truy vấn SELECT / UPDATE / DELETE (Ctrl + Enter để chạy • tối đa 200 dòng hiển thị)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SQL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setSqlText(p.sql);
                  setSqlError(null);
                }}
                className="neo-btn bg-white px-2.5 py-1 text-[11px] text-zinc-700"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={sqlText}
          onChange={(e) => setSqlText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleRunSql();
            }
          }}
          rows={4}
          spellCheck={false}
          placeholder='SELECT * FROM "Users" LIMIT 20;'
          className="neo-input w-full font-mono text-xs leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-zinc-500">
            {sqlResult && (
              <span>
                Hoàn tất trong <strong className="font-mono">{sqlResult.elapsedMs}ms</strong>
                {sqlResult.columns.length > 0
                  ? ` • ${sqlResult.rows.length} dòng${sqlResult.truncated ? ' (đã giới hạn 200 dòng)' : ''}`
                  : ` • Ảnh hưởng ${sqlResult.affectedRows} dòng`}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={sqlRunning || !sqlText.trim()}
            onClick={() => void handleRunSql()}
            className="neo-btn px-4 py-1.5 text-xs flex items-center gap-1.5"
            style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
          >
            <Play className="w-3.5 h-3.5" />
            {sqlRunning ? 'Đang chạy...' : 'Chạy SQL'}
          </button>
        </div>

        {sqlError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-mono font-bold text-red-700 whitespace-pre-wrap">
            {sqlError}
          </div>
        )}

        {sqlResult && sqlResult.columns.length > 0 && (
          <div className="overflow-x-auto max-h-72 border border-zinc-200 rounded-xl">
            <table className="w-full text-left text-[11px] font-mono">
              <thead className="bg-zinc-100 sticky top-0 border-b border-zinc-200">
                <tr>
                  {sqlResult.columns.map((col, idx) => (
                    <th key={idx} className="px-2.5 py-1.5 font-black whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70">
                {sqlResult.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={sqlResult.columns.length}
                      className="px-3 py-4 text-center text-zinc-500"
                    >
                      Không có dòng dữ liệu nào.
                    </td>
                  </tr>
                ) : (
                  sqlResult.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-zinc-500/5">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-2.5 py-1.5 whitespace-nowrap max-w-[260px] truncate"
                          title={cell ?? 'NULL'}
                        >
                          {cell === null ? <span className="text-zinc-400 italic">NULL</span> : cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="neo-card-sm p-3.5 bg-white">
            <div className="text-xs font-bold text-zinc-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#3b82f6]" /> Tổng người chơi
            </div>
            <div className="text-2xl font-mono font-black mt-1">{data.stats.totalUsers}</div>
          </div>
          <div className="neo-card-sm p-3.5 bg-white">
            <div className="text-xs font-bold text-zinc-500 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-[#16a34a]" /> Tổng lượt giải
            </div>
            <div className="text-2xl font-mono font-black mt-1">{data.stats.totalSolves}</div>
          </div>
          <div className="neo-card-sm p-3.5 bg-white">
            <div className="text-xs font-bold text-zinc-500 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-[#ef4444]" /> Trận Solo 1v1
            </div>
            <div className="text-2xl font-mono font-black mt-1">{data.stats.totalMatches}</div>
          </div>
          <div className="neo-card-sm p-3.5 bg-[#fef08a]">
            <div className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#9333ea]" /> Quản trị viên (Role 1)
            </div>
            <div className="text-2xl font-mono font-black mt-1">{data.stats.adminCount}</div>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="neo-card p-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hiển thị, username hoặc email..."
            className="neo-input w-full pl-9 text-xs"
          />
        </div>
        <button type="submit" className="neo-btn bg-[#3b82f6] text-white px-4 py-2 text-xs">
          Tìm kiếm
        </button>
      </form>

      {/* Users List */}
      <div className="neo-card p-3 md:p-4">
        {loading && !data ? (
          <div className="py-10 text-center text-xs font-bold text-zinc-500">Đang tải danh sách người chơi...</div>
        ) : !data || data.users.length === 0 ? (
          <div className="py-10 text-center text-xs font-bold text-zinc-500">Không tìm thấy người chơi nào.</div>
        ) : (
          <div className="space-y-2.5">
            {data.users.map((u) => {
              const isAdmin = u.role === USER_ROLE.ADMIN;
              const isSelf = u.id === currentUser.id;
              return (
                <div
                  key={u.id}
                  className="p-3 rounded-xl border-2 border-zinc-900 bg-[#fffdf5] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm">{u.displayName}</span>
                      <span className="font-mono text-xs text-zinc-500">@{u.username}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md border border-zinc-900 text-[10px] font-black ${
                          isAdmin ? 'bg-[#9333ea] text-white' : 'bg-zinc-200 text-zinc-800'
                        }`}
                      >
                        {isAdmin ? 'ROLE 1 • ADMIN' : 'ROLE 2 • USER'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-zinc-600 break-all">{u.email}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono font-bold text-zinc-700 pt-0.5">
                      <span>Solves: <strong>{u.totalSolves}</strong></span>
                      <span>Best: <strong className="text-[#16a34a]">{formatMs(u.bestSingleMs)}</strong></span>
                      <span>Ao5: <strong className="text-[#ef4444]">{formatMs(u.bestAo5Ms)}</strong></span>
                      <span>Ao12: <strong className="text-[#2563eb]">{formatMs(u.bestAo12Ms)}</strong></span>
                      <span>Solo: <strong>{u.soloWins}W - {u.soloLosses}L</strong></span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => void openAchievements(u.id)}
                      className="neo-btn bg-[#facc15] text-zinc-900 px-3 py-1.5 text-xs flex items-center gap-1"
                    >
                      <Trophy className="w-3.5 h-3.5" /> Thành tích
                    </button>
                    <button
                      onClick={() => openResetModal(u)}
                      className="neo-btn bg-[#3b82f6] text-white px-3 py-1.5 text-xs flex items-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Khôi phục MK
                    </button>
                    <button
                      disabled={isSelf}
                      onClick={() => void handleToggleRole(u)}
                      className="neo-btn bg-white text-zinc-900 px-2.5 py-1.5 text-xs"
                      title={isSelf ? 'Không thể tự đổi quyền của chính mình' : 'Chuyển Role 1 / Role 2'}
                    >
                      {isAdmin ? 'Hạ User (2)' : 'Lên Admin (1)'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="neo-card p-5 w-full max-w-md space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#3b82f6]" /> Khôi phục mật khẩu
                </h3>
                <p className="text-xs font-bold text-zinc-600 mt-0.5">
                  {resetTarget.displayName} (@{resetTarget.username})
                </p>
              </div>
              <button onClick={() => setResetTarget(null)} className="neo-btn bg-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetResult ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-[#dcfce7] border-2 border-zinc-900 space-y-2">
                  <div className="text-xs font-black text-[#166534]">
                    ✓ Đã đặt lại mật khẩu thành công!
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-lg border-2 border-zinc-900">
                    <span className="font-mono font-black text-base tracking-wide">
                      {resetResult.temporaryPassword}
                    </span>
                    <button
                      onClick={copyTemporaryPassword}
                      className="neo-btn bg-[#facc15] px-2.5 py-1 text-xs flex items-center gap-1"
                    >
                      {copiedPwd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedPwd ? 'Đã chép' : 'Chép'}
                    </button>
                  </div>
                  <p className="text-[11px] font-bold text-zinc-700">
                    Gửi mật khẩu mới này cho người chơi để đăng nhập lại.
                  </p>
                </div>
                <button
                  onClick={() => setResetTarget(null)}
                  className="neo-btn w-full py-2 bg-zinc-900 text-white text-xs"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Mật khẩu mới (để trống để tự sinh ngẫu nhiên)
                  </label>
                  <input
                    type="text"
                    value={customPassword}
                    onChange={(e) => setCustomPassword(e.target.value)}
                    placeholder="VD: Rubik2026 (hoặc bỏ trống)"
                    className="neo-input w-full text-sm font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="neo-btn flex-1 py-2 bg-white text-xs"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="neo-btn flex-1 py-2 bg-[#3b82f6] text-white text-xs"
                  >
                    {resetLoading ? 'Đang xử lý...' : 'Xác nhận khôi phục'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Player Achievements Modal */}
      {(achLoading || achData) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 md:p-4"
          onClick={() => setAchData(null)}
        >
          <div
            className="neo-card p-4 md:p-5 w-full max-w-3xl max-h-[88vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 sticky top-0 bg-white pb-2 border-b-2 border-zinc-900">
              <div>
                <h3 className="text-base font-black flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-[#facc15]" />
                  Thành tích người chơi {achData ? `— ${achData.user.displayName}` : ''}
                </h3>
                {achData && (
                  <p className="text-xs font-bold text-zinc-500">
                    @{achData.user.username} • {achData.user.email}
                  </p>
                )}
              </div>
              <button onClick={() => setAchData(null)} className="neo-btn bg-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {achLoading || !achData ? (
              <div className="py-10 text-center text-xs font-bold text-zinc-500">
                Đang tải thành tích...
              </div>
            ) : (
              <>
                {/* Summary Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                  <div className="neo-card-sm p-2">
                    <div className="text-[10px] font-bold text-zinc-500">Best Single</div>
                    <div className="font-mono font-black text-sm text-[#16a34a]">
                      {formatMs(achData.user.bestSingleMs)}
                    </div>
                  </div>
                  <div className="neo-card-sm p-2">
                    <div className="text-[10px] font-bold text-zinc-500">Best Ao5</div>
                    <div className="font-mono font-black text-sm text-[#ef4444]">
                      {formatMs(achData.user.bestAo5Ms)}
                    </div>
                  </div>
                  <div className="neo-card-sm p-2">
                    <div className="text-[10px] font-bold text-zinc-500">Best Ao12</div>
                    <div className="font-mono font-black text-sm text-[#2563eb]">
                      {formatMs(achData.user.bestAo12Ms)}
                    </div>
                  </div>
                  <div className="neo-card-sm p-2">
                    <div className="text-[10px] font-bold text-zinc-500">Tổng Solves</div>
                    <div className="font-mono font-black text-sm">{achData.user.totalSolves}</div>
                  </div>
                  <div className="neo-card-sm p-2 col-span-2 sm:col-span-1 bg-[#fef08a]">
                    <div className="text-[10px] font-bold text-zinc-700">Solo 1v1</div>
                    <div className="font-mono font-black text-sm">
                      {achData.user.soloWins}W - {achData.user.soloLosses}L
                    </div>
                  </div>
                </div>

                {/* Sessions */}
                {achData.sessions.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-black uppercase text-zinc-600">
                      Sessions ({achData.sessions.length})
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {achData.sessions.map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-1 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 text-xs font-bold"
                        >
                          {s.name} ({s.solveCount})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Solves */}
                <div className="space-y-1.5">
                  <h4 className="text-xs font-black uppercase text-zinc-600">
                    30 lượt giải gần nhất (Admin có thể xóa lượt lỗi/gian lận)
                  </h4>
                  {achData.recentSolves.length === 0 ? (
                    <div className="p-4 text-center text-xs font-bold text-zinc-500 bg-zinc-50 rounded-xl border-2 border-dashed border-zinc-300">
                      Chưa có lượt giải nào.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                      {achData.recentSolves.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 border-2 border-zinc-900 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-mono">
                              <strong className={s.penalty === 'DNF' ? 'text-[#ef4444]' : 'text-zinc-900'}>
                                {formatSolveDisplay(s.effectiveMs, s.penalty)}
                              </strong>
                              <span className="text-[10px] text-zinc-500">[{s.sessionName}]</span>
                              {s.ao5Ms && <span className="text-[10px] text-[#ef4444]">Ao5: {formatMs(s.ao5Ms)}</span>}
                            </div>
                            <div className="font-mono text-[10px] text-zinc-500 truncate">{s.scramble}</div>
                          </div>
                          <button
                            onClick={() => void handleDeleteSolve(s.id)}
                            className="neo-btn bg-[#fee2e2] text-[#ef4444] p-1.5 shrink-0"
                            title="Xóa lượt giải này và tính lại BXH"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Solo Matches */}
                {achData.recentMatches.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-black uppercase text-zinc-600">
                      Lịch sử Solo 1v1 gần đây ({achData.recentMatches.length})
                    </h4>
                    <div className="space-y-1.5">
                      {achData.recentMatches.map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#fef9c3] border-2 border-zinc-900 text-xs font-bold"
                        >
                          <span className="font-mono text-zinc-600">#{m.roomCode} ({m.format})</span>
                          <span>
                            {m.player1Name}{' '}
                            <strong className="font-mono mx-1">
                              {m.player1Score} - {m.player2Score}
                            </strong>{' '}
                            {m.player2Name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border border-zinc-900 text-[10px] ${
                              m.winnerId === achData.user.id
                                ? 'bg-[#22c55e]'
                                : m.winnerId
                                  ? 'bg-[#fee2e2]'
                                  : 'bg-zinc-200'
                            }`}
                          >
                            {m.winnerId === achData.user.id ? 'THẮNG' : m.winnerId ? 'THUA' : 'HÒA'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
