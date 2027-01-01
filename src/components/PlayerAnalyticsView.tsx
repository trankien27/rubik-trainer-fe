import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Flame,
  Layers,
  LogIn,
  RefreshCw,
  Sparkles,
  Swords,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, clearApiCache } from '../lib/api';
import { analyzeCfopSplits, type CfopSplitSolve } from '../lib/cfopSplitUtils';
import { formatMs } from '../lib/cubeEngine';
import { ROUTES } from '../lib/router';
import type { PlayerAnalyticsResponse, UserDto } from '../types/api';

type RangeKey = '7d' | '30d' | '90d' | 'all';
type TabKey = 'overview' | 'cfop' | 'habits' | 'battle';

const CFOP_SPLITS_STORAGE_KEY = 'rubik_trainer_cfop_splits_v1';

const EVENT_LABELS: Record<string, string> = {
  '333': '3x3x3 Cube',
  '222': '2x2x2 Cube',
  '444': '4x4x4 Cube',
  '333oh': '3x3x3 One-Handed',
  pyram: 'Pyraminx',
  skewb: 'Skewb',
};

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: '7d', label: '7 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: '90d', label: '90 ngày' },
  { key: 'all', label: 'Tất cả' },
];

const TAB_OPTIONS: Array<{ key: TabKey; label: string; icon: typeof Activity }> = [
  { key: 'overview', label: '1. Tổng quan & Inspection', icon: Activity },
  { key: 'cfop', label: '2. CFOP & Case yếu', icon: Layers },
  { key: 'habits', label: '3. Thói quen & Nhịp độ', icon: Clock },
  { key: 'battle', label: '4. Tâm lý đấu 1v1', icon: Swords },
];

function fmtSec(ms: number | null | undefined, digits = 2): string {
  if (ms === null || ms === undefined) return '—';
  return `${(ms / 1000).toFixed(digits)}s`;
}

function fmtSignedSec(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  const sign = ms > 0 ? '+' : '';
  return `${sign}${(ms / 1000).toFixed(2)}s`;
}

function loadLocalCfopSplits(): CfopSplitSolve[] {
  try {
    const raw = localStorage.getItem(CFOP_SPLITS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CfopSplitSolve[]) : [];
  } catch {
    return [];
  }
}

interface PlayerAnalyticsViewProps {
  user: UserDto | null;
  onRequireLogin: () => void;
  onNavigate: (path: string) => void;
}

export function PlayerAnalyticsView({
  user,
  onRequireLogin,
  onNavigate,
}: PlayerAnalyticsViewProps) {
  const [eventType, setEventType] = useState('333');
  const [range, setRange] = useState<RangeKey>('30d');
  const [sessionId, setSessionId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [caseFilter, setCaseFilter] = useState<'all' | 'oll' | 'pll'>('all');
  const [hoveredDay, setHoveredDay] = useState<string>('Di chuột vào ô để xem chi tiết từng ngày');

  const [data, setData] = useState<PlayerAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localCfopSummary = useMemo(() => analyzeCfopSplits(loadLocalCfopSplits()), []);

  const fetchAnalytics = useCallback(
    async (bypassCache = false) => {
      if (!user) return;
      setLoading(true);
      setError(null);
      try {
        if (bypassCache) clearApiCache('analytics:');
        const res = await api.getPlayerAnalytics(eventType, range, sessionId || null);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tải được dữ liệu phân tích.');
      } finally {
        setLoading(false);
      }
    },
    [user, eventType, range, sessionId]
  );

  useEffect(() => {
    void fetchAnalytics(false);
  }, [fetchAnalytics]);

  // Derived chart series
  const trendChartData = useMemo(() => {
    if (!data) return [];
    return data.trend.map((p, idx) => ({
      idx: idx + 1,
      label: p.label,
      ao5: p.ao5Ms ? Number((p.ao5Ms / 1000).toFixed(2)) : null,
      ao12: p.ao12Ms ? Number((p.ao12Ms / 1000).toFixed(2)) : null,
      ao50: p.ao50Ms ? Number((p.ao50Ms / 1000).toFixed(2)) : null,
      single: p.singleMs ? Number((p.singleMs / 1000).toFixed(2)) : null,
      isPbAo5: p.isPbAo5,
      isPbSingle: p.isPbSingle,
    }));
  }, [data]);

  const fatigueChartData = useMemo(() => {
    if (!data) return [];
    return data.habits.fatigueCurve
      .filter((p) => p.avgMs !== null)
      .map((p) => ({
        bucket: p.bucket,
        avg: Number(((p.avgMs ?? 0) / 1000).toFixed(2)),
        count: p.count,
      }));
  }, [data]);

  const filteredWeakCases = useMemo(() => {
    if (!data) return [];
    return data.cfop.weakCases.filter(
      (c) => caseFilter === 'all' || c.category.toLowerCase() === caseFilter
    );
  }, [data, caseFilter]);

  // 16 weeks x 7 days grid from 112-day array
  const heatmapGrid = useMemo(() => {
    if (!data || data.habits.heatmap.length === 0) return [];
    const days = data.habits.heatmap;
    const cols = Math.ceil(days.length / 7);
    const rows: Array<Array<{ dateKey: string; count: number } | null>> = Array.from(
      { length: 7 },
      () => Array(cols).fill(null)
    );
    days.forEach((d, i) => {
      const col = Math.floor(i / 7);
      const row = i % 7;
      rows[row][col] = d;
    });
    return rows;
  }, [data]);

  const maxHistCount = useMemo(() => {
    if (!data || data.histogram.length === 0) return 0;
    return Math.max(...data.histogram.map((b) => b.count));
  }, [data]);

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-4">
        <div className="neo-card p-6 sm:p-8 text-center space-y-4">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
          >
            <BarChart3 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black tracking-tight">Phân tích người chơi</h1>
            <p className="text-sm text-zinc-600 max-w-md mx-auto">
              Đăng nhập để xem biểu đồ độ ổn định, tương quan Inspection, Top case OLL/PLL yếu nhất,
              heatmap luyện tập và chỉ số tâm lý đấu Solo 1v1 từ toàn bộ lịch sử của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireLogin}
            className="neo-btn px-5 py-2.5 text-sm inline-flex items-center gap-2"
            style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
          >
            <LogIn className="w-4 h-4" /> Đăng nhập để mở khóa phân tích
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[
            {
              title: 'Xu hướng Ao5 / Ao12 / Ao50',
              desc: 'Theo dõi đường cong tiến bộ theo thời gian, đánh dấu tự động các mốc PB mới và độ ổn định từng phiên.',
            },
            {
              title: 'Phân tích điểm yếu OLL & PLL',
              desc: 'Tự động phát hiện các case xoay chậm, nhận diện lâu và gợi ý bài Smart Drill bám sát lịch sử giải thật.',
            },
            {
              title: 'Heatmap & Đường cong mệt mỏi',
              desc: 'Xem chuỗi ngày luyện tập trong 16 tuần gần nhất và phát hiện thời điểm tốc độ bắt đầu giảm trong phiên.',
            },
            {
              title: 'Chỉ số tâm lý Solo 1v1',
              desc: 'Đo tỷ lệ thắng, phong độ khi đấu áp lực trực tiếp và so sánh thời gian thi đấu với thời gian luyện tập.',
            },
          ].map((card) => (
            <div key={card.title} className="neo-card-sm p-4 space-y-1.5 opacity-90">
              <div className="text-xs font-black text-zinc-900">{card.title}</div>
              <p className="text-xs text-zinc-500 leading-relaxed">{card.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const kpi = data?.kpi;
  const okPct = kpi && kpi.totalSolves > 0 ? (kpi.okCount / kpi.totalSolves) * 100 : 0;
  const plus2Pct = kpi && kpi.totalSolves > 0 ? (kpi.plus2Count / kpi.totalSolves) * 100 : 0;
  const dnfPct = kpi && kpi.totalSolves > 0 ? (kpi.dnfCount / kpi.totalSolves) * 100 : 0;
  const ao50Delta =
    kpi && kpi.currentAo50Ms !== null && kpi.previousAo50Ms !== null
      ? kpi.currentAo50Ms - kpi.previousAo50Ms
      : null;

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="neo-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold"
                style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
              >
                <Sparkles className="w-3 h-3" /> PLAYER ANALYTICS
              </span>
              <span className="text-xs text-zinc-500 font-medium">
                {user.displayName} • Dữ liệu thực tế từ tài khoản
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-1">
              Phân tích người chơi
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setSessionId('');
              }}
              aria-label="Chọn bộ môn"
              className="neo-input text-xs py-1.5 px-2.5"
            >
              {(data?.availableEvents ?? ['333']).map((ev) => (
                <option key={ev} value={ev}>
                  {EVENT_LABELS[ev] ?? ev.toUpperCase()}
                </option>
              ))}
            </select>

            <select
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              aria-label="Chọn session"
              className="neo-input text-xs py-1.5 px-2.5 max-w-[180px]"
            >
              <option value="">Tất cả session</option>
              {(data?.availableSessions ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.solveCount})
                </option>
              ))}
            </select>

            <div
              className="inline-flex rounded-lg p-0.5 border border-zinc-200"
              style={{ backgroundColor: 'var(--rt-surface-soft)' }}
            >
              {RANGE_OPTIONS.map((opt) => {
                const active = range === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRange(opt.key)}
                    className="px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                        : undefined
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void fetchAnalytics(true)}
              disabled={loading}
              className="neo-btn bg-white p-2"
              title="Làm mới số liệu"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Actionable Insights Banner */}
        {data && data.insights.length > 0 && (
          <div className="pt-3 border-t border-zinc-200/70 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" style={{ color: 'var(--rt-accent)' }} />
                Nhận định nhanh &amp; Gợi ý luyện tập
              </span>
              <span className="text-zinc-500">
                Tổng hợp từ {kpi?.totalSolves ?? 0} lượt giải trong kỳ
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {data.insights.map((ins, i) => {
                const badgeColor =
                  ins.tone === 'danger'
                    ? 'text-rose-600'
                    : ins.tone === 'warning'
                      ? 'text-amber-600'
                      : ins.tone === 'success'
                        ? 'text-emerald-600'
                        : 'text-sky-600';
                return (
                  <div
                    key={i}
                    className="p-3 rounded-xl border border-zinc-200/80 flex flex-col justify-between gap-2"
                    style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                  >
                    <div className="space-y-1">
                      <span className={`text-xs font-extrabold ${badgeColor}`}>{ins.badge}</span>
                      <p className="text-xs leading-relaxed text-zinc-700">{ins.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab((ins.targetTab as TabKey) || 'overview')}
                      className="self-start inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
                      style={{ color: 'var(--rt-accent)' }}
                    >
                      Xem chi tiết <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="neo-card-sm p-4 border-rose-300 text-rose-600 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {loading && !data ? (
        <div className="neo-card p-10 text-center text-sm font-bold text-zinc-500">
          Đang tổng hợp dữ liệu phân tích...
        </div>
      ) : data && kpi ? (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="neo-card-sm p-3.5 space-y-1">
              <div className="text-xs font-semibold text-zinc-500">
                {kpi.totalSolves >= 50 ? 'Ao50 hiện tại' : 'Ao12 hiện tại'}
              </div>
              <div className="text-xl font-black font-mono tabular-nums">
                {fmtSec(kpi.currentAo50Ms)}
              </div>
              <div className="text-xs text-zinc-500 flex items-center gap-1">
                {ao50Delta !== null ? (
                  <>
                    {ao50Delta <= 0 ? (
                      <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span
                      className={`font-mono font-bold ${
                        ao50Delta <= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {fmtSignedSec(ao50Delta)}
                    </span>
                    <span>vs kỳ trước</span>
                  </>
                ) : (
                  <span>Mean: {fmtSec(kpi.meanMs)}</span>
                )}
              </div>
            </div>

            <div className="neo-card-sm p-3.5 space-y-1">
              <div className="text-xs font-semibold text-zinc-500">Best Single / Ao5</div>
              <div className="text-xl font-black font-mono tabular-nums">
                {fmtSec(kpi.bestSingleMs)}
              </div>
              <div className="text-xs text-zinc-500">
                Best Ao5: <span className="font-mono font-bold">{fmtSec(kpi.bestAo5Ms)}</span>
              </div>
            </div>

            <div className="neo-card-sm p-3.5 space-y-1">
              <div className="text-xs font-semibold text-zinc-500">Độ ổn định (σ)</div>
              <div className="text-xl font-black font-mono tabular-nums">
                {kpi.stdDevMs !== null ? `±${fmtSec(kpi.stdDevMs)}` : '—'}
              </div>
              <div className="text-xs text-zinc-500">
                CV:{' '}
                <span className="font-mono font-bold">
                  {kpi.cvPct !== null ? `${kpi.cvPct.toFixed(1)}%` : '—'}
                </span>
              </div>
            </div>

            <div className="neo-card-sm p-3.5 space-y-1">
              <div className="text-xs font-semibold text-zinc-500">Tỷ lệ giải sạch</div>
              <div className="text-xl font-black font-mono tabular-nums">
                {kpi.totalSolves > 0 ? `${okPct.toFixed(1)}%` : '—'}
              </div>
              <div className="text-xs text-zinc-500 font-mono">
                +2: {plus2Pct.toFixed(1)}% • DNF: {dnfPct.toFixed(1)}%
              </div>
            </div>

            <div className="neo-card-sm p-3.5 space-y-1 col-span-2 sm:col-span-1">
              <div className="text-xs font-semibold text-zinc-500">Tổng lượt / Streak</div>
              <div className="text-xl font-black font-mono tabular-nums">{kpi.totalSolves}</div>
              <div className="text-xs text-zinc-500 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  Chuỗi <strong className="font-mono text-emerald-600">{kpi.currentStreakDays}</strong>{' '}
                  ngày (Max {kpi.longestStreakDays})
                </span>
              </div>
            </div>
          </div>

          {/* 4-Tab Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {TAB_OPTIONS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className="neo-btn px-3.5 py-2 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                      : { backgroundColor: 'var(--rt-surface)' }
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW & INSPECTION */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Trend Chart */}
                <div className="lg:col-span-2 neo-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black">Xu hướng phong độ &amp; Mốc phá PB</h2>
                      <p className="text-xs text-zinc-500">
                        Theo dõi Ao5, Ao12 và Ao50 (chấm nổi bật là các mốc phá PB mới)
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Ao5
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Ao12
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Ao50
                      </span>
                    </div>
                  </div>
                  {trendChartData.length >= 2 ? (
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={trendChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} width={40} unit="s" domain={['auto', 'auto']} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'var(--rt-surface-strong)',
                              border: '1px solid rgba(148,163,184,0.35)',
                              borderRadius: '10px',
                              fontSize: '12px',
                              color: 'var(--rt-text)',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="ao50"
                            name="Ao50 (s)"
                            stroke="#f59e0b"
                            strokeWidth={2.5}
                            dot={false}
                            connectNulls
                          />
                          <Line
                            type="monotone"
                            dataKey="ao12"
                            name="Ao12 (s)"
                            stroke="#10b981"
                            strokeWidth={2.2}
                            dot={false}
                            connectNulls
                          />
                          <Line
                            type="monotone"
                            dataKey="ao5"
                            name="Ao5 (s)"
                            stroke="#3b82f6"
                            strokeWidth={2.2}
                            dot={(props) => {
                              const { cx, cy, payload } = props;
                              if (!cx || !cy) return <g key={props.key} />;
                              if (payload?.isPbAo5) {
                                return (
                                  <circle
                                    key={props.key}
                                    cx={cx}
                                    cy={cy}
                                    r={5}
                                    fill="#3b82f6"
                                    stroke="#ffffff"
                                    strokeWidth={2}
                                  />
                                );
                              }
                              return <g key={props.key} />;
                            }}
                            connectNulls
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-44 flex items-center justify-center text-xs text-zinc-500">
                      Cần ít nhất 5 lượt giải trong khoảng thời gian này để vẽ biểu đồ xu hướng.
                    </div>
                  )}
                </div>

                {/* Penalty Breakdown */}
                <div className="neo-card p-4 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-sm font-black">Tỷ lệ lỗi (Penalty Breakdown)</h2>
                      <p className="text-xs text-zinc-500">
                        Theo dõi tỷ lệ +2 và DNF để kiểm soát AUF &amp; thả tay
                      </p>
                    </div>
                    {[
                      { label: 'OK (Hợp lệ)', count: kpi.okCount, pct: okPct, color: '#10b981' },
                      { label: '+2 giây', count: kpi.plus2Count, pct: plus2Pct, color: '#f59e0b' },
                      { label: 'DNF', count: kpi.dnfCount, pct: dnfPct, color: '#ef4444' },
                    ].map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold">{row.label}</span>
                          <span className="font-mono font-bold">
                            {row.pct.toFixed(1)}% ({row.count})
                          </span>
                        </div>
                        <div
                          className="h-2.5 rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-3 border-t border-zinc-200/70 text-xs text-zinc-500">
                    {kpi.totalSolves === 0
                      ? 'Chưa có lượt giải nào trong khoảng thời gian này.'
                      : plus2Pct >= 5
                        ? `Tỷ lệ +2 (${plus2Pct.toFixed(1)}%) đang cao hơn mức lý tưởng (< 4%). Kiểm tra lại góc U cuối trước khi dừng timer.`
                        : `Tỷ lệ lỗi đang ở ngưỡng rất tốt (${plus2Pct.toFixed(1)}% +2, ${dnfPct.toFixed(1)}% DNF).`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Histogram */}
                <div className="neo-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black">Phân bố thời gian giải (Histogram)</h2>
                      <p className="text-xs text-zinc-500">
                        Nhìn dải tốc độ chủ đạo và mức độ tập trung
                      </p>
                    </div>
                    <span className="text-xs font-mono text-zinc-500">
                      Mean {fmtSec(kpi.meanMs)} • σ {fmtSec(kpi.stdDevMs)}
                    </span>
                  </div>
                  {data.histogram.length > 0 ? (
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.histogram}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} width={32} allowDecimals={false} />
                          <Tooltip
                            formatter={(val) => [`${val} lượt`, 'Số lượng']}
                            contentStyle={{
                              backgroundColor: 'var(--rt-surface-strong)',
                              border: '1px solid rgba(148,163,184,0.35)',
                              borderRadius: '10px',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                            {data.histogram.map((entry, idx) => (
                              <Cell
                                key={idx}
                                fill={entry.count === maxHistCount ? '#2563eb' : '#60a5fa'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-44 flex items-center justify-center text-xs text-zinc-500">
                      Chưa có dữ liệu lượt giải hợp lệ để dựng biểu đồ phân bố.
                    </div>
                  )}
                </div>

                {/* Inspection */}
                <div className="neo-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black">Inspection vs Thời gian giải</h2>
                      <p className="text-xs text-zinc-500">
                        Đánh giá hiệu quả quan sát 15s WCA Inspection
                      </p>
                    </div>
                    {data.inspection.avgInspectionMs !== null && (
                      <span
                        className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg"
                        style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                      >
                        TB {fmtSec(data.inspection.avgInspectionMs, 1)}
                      </span>
                    )}
                  </div>
                  {data.inspection.sampleCount > 0 ? (
                    <div className="space-y-2.5">
                      {data.inspection.buckets.map((b) => {
                        const color =
                          b.tone === 'success'
                            ? '#10b981'
                            : b.tone === 'warning'
                              ? '#f59e0b'
                              : b.tone === 'danger'
                                ? '#ef4444'
                                : '#3b82f6';
                        return (
                          <div
                            key={b.label}
                            className="p-2.5 rounded-xl border border-zinc-200/70 space-y-1.5"
                            style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold">{b.label}</span>
                              <span className="font-mono font-black" style={{ color }}>
                                TB {fmtSec(b.avgSolveMs)}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-zinc-200/60 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${b.pct}%`, backgroundColor: color }}
                              />
                            </div>
                            <div className="flex justify-between text-[11px] text-zinc-500">
                              <span>{b.count} lượt giải</span>
                              <span>{b.pct.toFixed(1)}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="h-44 flex flex-col items-center justify-center text-center gap-2 text-xs text-zinc-500 px-4">
                      <p>Chưa có lượt giải nào ghi nhận thời gian Inspection.</p>
                      <p>Hãy bật chế độ <strong>15s WCA Inspection</strong> ở màn WCA Timer để đo mục này.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CFOP & WEAKEST CASES */}
          {activeTab === 'cfop' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 4-Phase CFOP Splits (from local CfopSplitTimer) */}
                <div className="neo-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black">Cân bằng 4 giai đoạn CFOP</h2>
                      <p className="text-xs text-zinc-500">
                        Thực tế so với tỷ lệ chuẩn (12% / 50% / 16.5% / 21.5%)
                      </p>
                    </div>
                    {localCfopSummary?.bottleneck && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600">
                        Nghẽn: {localCfopSummary.bottleneck.meta.label} (+
                        {localCfopSummary.bottleneck.diffPct.toFixed(1)}%)
                      </span>
                    )}
                  </div>

                  {localCfopSummary ? (
                    <div className="space-y-3">
                      {localCfopSummary.phases.map((p) => {
                        const isBottle = p.diffPct > 2;
                        return (
                          <div key={p.meta.key} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold">
                                {p.meta.label}{' '}
                                <span className="font-mono font-normal text-zinc-500">
                                  ({formatMs(p.avgMs)}s)
                                </span>
                              </span>
                              <span className="font-mono">
                                <strong>{p.actualPct.toFixed(1)}%</strong>{' '}
                                <span className="text-zinc-500">/ chuẩn {p.meta.idealPct}%</span>{' '}
                                <span
                                  className={`font-bold ${
                                    isBottle ? 'text-rose-600' : 'text-zinc-500'
                                  }`}
                                >
                                  ({p.diffPct >= 0 ? '+' : ''}
                                  {p.diffPct.toFixed(1)}%)
                                </span>
                              </span>
                            </div>
                            <div
                              className="relative h-2.5 rounded-full overflow-hidden"
                              style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, p.actualPct * 1.6)}%`,
                                  backgroundColor: p.meta.color,
                                }}
                              />
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-zinc-900"
                                style={{ left: `${Math.min(98, p.meta.idealPct * 1.6)}%` }}
                                title={`Chuẩn ${p.meta.idealPct}%`}
                              />
                            </div>
                          </div>
                        );
                      })}
                      <div className="pt-2 flex items-center justify-between text-xs text-zinc-500 border-t border-zinc-200/70">
                        <span>
                          Dựa trên {localCfopSummary.count} lượt đo split trên thiết bị này • PB tiềm
                          năng: <strong className="font-mono">{formatMs(localCfopSummary.potentialPbMs)}s</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate(ROUTES.cfopSplits)}
                          className="font-bold hover:underline cursor-pointer"
                          style={{ color: 'var(--rt-accent)' }}
                        >
                          Đo thêm →
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 text-center space-y-2.5 text-xs text-zinc-500">
                      <p>Chưa có dữ liệu đo 4 pha Cross → F2L → OLL → PLL trên trình duyệt này.</p>
                      <button
                        type="button"
                        onClick={() => onNavigate(ROUTES.cfopSplits)}
                        className="neo-btn px-3.5 py-1.5 text-xs font-bold"
                        style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                      >
                        Mở màn Đo 4 pha CFOP
                      </button>
                    </div>
                  )}
                </div>

                {/* Alg Mastery & LL Combo */}
                <div className="neo-card p-4 space-y-4">
                  <div>
                    <h2 className="text-sm font-black">Độ phủ thuật toán &amp; Chuyển tiếp LL</h2>
                    <p className="text-xs text-zinc-500">
                      Tiến độ thuộc bài trong Cẩm nang CFOP &amp; độ trễ nhận diện Combo OLL → PLL
                    </p>
                  </div>

                  <div className="space-y-3">
                    {data.cfop.mastery.map((m) => {
                      const pct = m.totalCount > 0 ? Math.round((m.learnedCount / m.totalCount) * 100) : 0;
                      const barColor =
                        m.category === 'f2l'
                          ? '#10b981'
                          : m.category === 'oll'
                            ? '#f59e0b'
                            : '#ef4444';
                      return (
                        <div key={m.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-bold">{m.label}</span>
                            <span className="font-mono">
                              <strong>
                                {m.learnedCount}/{m.totalCount}
                              </strong>{' '}
                              ({pct}%)
                              {m.slowCount > 0 && (
                                <span className="text-amber-600 font-bold">
                                  {' '}
                                  • {m.slowCount} case còn chậm
                                </span>
                              )}
                            </span>
                          </div>
                          <div
                            className="h-2.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className="p-3 rounded-xl border border-zinc-200/70 space-y-1.5"
                    style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>Chuyển tiếp OLL → PLL (LL Combo)</span>
                      <span className="font-mono text-amber-600">
                        {data.cfop.llCombo.transitionOverheadMs !== null
                          ? `${fmtSignedSec(data.cfop.llCombo.transitionOverheadMs)} nhận diện`
                          : `${data.cfop.llCombo.comboCount} lượt combo`}
                      </span>
                    </div>
                    {data.cfop.llCombo.comboCount > 0 ? (
                      <p className="text-xs text-zinc-600">
                        Trung bình Combo:{' '}
                        <strong className="font-mono">{fmtSec(data.cfop.llCombo.avgComboMs)}</strong>
                        {data.cfop.llCombo.avgSeparateSumMs !== null && (
                          <>
                            {' '}
                            • Tổng OLL + PLL xoay rời:{' '}
                            <strong className="font-mono">
                              {fmtSec(data.cfop.llCombo.avgSeparateSumMs)}
                            </strong>
                          </>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        Luyện thêm ở mục <strong>Combo OLL + PLL</strong> để đo độ trễ nhận diện
                        chuyển pha.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Weakest Cases Table */}
              <div className="neo-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black">Top Case OLL / PLL cần ưu tiên luyện</h2>
                    <p className="text-xs text-zinc-500">
                      Xếp hạng theo mức chậm hơn trung bình nhóm và tỷ lệ +2/DNF
                    </p>
                  </div>
                  <div
                    className="inline-flex rounded-lg p-0.5 border border-zinc-200 text-xs"
                    style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                  >
                    {(['all', 'pll', 'oll'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCaseFilter(cat)}
                        className="px-2.5 py-1 rounded-md font-bold uppercase cursor-pointer"
                        style={
                          caseFilter === cat
                            ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                            : undefined
                        }
                      >
                        {cat === 'all' ? 'Tất cả' : cat}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredWeakCases.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 text-zinc-500">
                          <th className="py-2 pr-3 font-bold">Case</th>
                          <th className="py-2 px-3 font-bold">Nhóm</th>
                          <th className="py-2 px-3 font-bold">Trung bình</th>
                          <th className="py-2 px-3 font-bold">Chênh lệch</th>
                          <th className="py-2 px-3 font-bold">Số lần</th>
                          <th className="py-2 px-3 font-bold">+2 / DNF</th>
                          <th className="py-2 px-3 font-bold">Trạng thái</th>
                          <th className="py-2 pl-3 font-bold text-right">Hành động</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/60">
                        {filteredWeakCases.map((c) => (
                          <tr key={`${c.category}-${c.caseId}`}>
                            <td className="py-2.5 pr-3 font-mono font-black">{c.caseId}</td>
                            <td className="py-2.5 px-3 uppercase font-bold">{c.category}</td>
                            <td className="py-2.5 px-3 font-mono">{fmtSec(c.avgMs)}</td>
                            <td
                              className={`py-2.5 px-3 font-mono font-bold ${
                                c.diffMs > 0 ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {fmtSignedSec(c.diffMs)}
                            </td>
                            <td className="py-2.5 px-3 font-mono">{c.count}</td>
                            <td className="py-2.5 px-3 font-mono">{c.penaltyRatePct.toFixed(1)}%</td>
                            <td className="py-2.5 px-3">
                              <span
                                className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                                style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                              >
                                {c.tag}
                              </span>
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate(
                                    ROUTES.cfopCategory(c.category === 'pll' ? 'pll' : 'oll')
                                  )
                                }
                                className="neo-btn px-2.5 py-1 text-[11px] font-bold"
                                style={{
                                  backgroundColor: 'var(--rt-accent)',
                                  color: 'var(--rt-accent-fg)',
                                }}
                              >
                                Luyện ngay
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-zinc-500">
                    Chưa có dữ liệu luyện case OLL/PLL. Hãy bấm luyện trong{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate(ROUTES.cfop)}
                      className="font-bold underline cursor-pointer"
                      style={{ color: 'var(--rt-accent)' }}
                    >
                      Cẩm nang CFOP
                    </button>{' '}
                    hoặc gắn tag OLL/PLL sau lượt giải.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: HABITS & FATIGUE */}
          {activeTab === 'habits' && (
            <div className="space-y-4">
              {/* 16-week Heatmap */}
              <div className="neo-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black">Bản đồ nhiệt luyện tập (16 tuần gần nhất)</h2>
                    <p className="text-xs text-zinc-500">
                      Gộp lượt giải Timer, Alg Practice, LL Combo &amp; Daily Ao5
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span>
                      Streak hiện tại:{' '}
                      <strong className="font-mono text-emerald-600">
                        {kpi.currentStreakDays} ngày
                      </strong>
                    </span>
                    <span>
                      Kỷ lục: <strong className="font-mono">{kpi.longestStreakDays} ngày</strong>
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div className="inline-flex flex-col gap-1.5 min-w-max">
                    {heatmapGrid.map((row, rIdx) => (
                      <div key={rIdx} className="flex items-center gap-1.5">
                        <span className="w-6 text-[11px] font-semibold text-zinc-500">
                          {['T2', '', 'T4', '', 'T6', '', 'CN'][rIdx]}
                        </span>
                        {row.map((cell, cIdx) => {
                          if (!cell) return <span key={cIdx} className="w-4 h-4" />;
                          const intensity =
                            cell.count === 0
                              ? 0
                              : cell.count < 10
                                ? 0.28
                                : cell.count < 25
                                  ? 0.55
                                  : cell.count < 50
                                    ? 0.8
                                    : 1;
                          return (
                            <button
                              key={cell.dateKey}
                              type="button"
                              onMouseEnter={() =>
                                setHoveredDay(`${cell.dateKey}: ${cell.count} lượt luyện tập`)
                              }
                              className="w-4 h-4 rounded-[4px] border border-zinc-300/60 transition-transform hover:scale-125 cursor-pointer"
                              style={{
                                backgroundColor:
                                  intensity === 0 ? 'var(--rt-surface-soft)' : 'var(--rt-accent)',
                                opacity: intensity === 0 ? 1 : intensity,
                              }}
                              title={`${cell.dateKey}: ${cell.count} lượt`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="font-medium">{hoveredDay}</span>
                  <div className="flex items-center gap-1.5">
                    <span>Ít</span>
                    {[0, 0.28, 0.55, 0.8, 1].map((op, i) => (
                      <span
                        key={i}
                        className="w-3 h-3 rounded-[3px] border border-zinc-300/60"
                        style={{
                          backgroundColor: op === 0 ? 'var(--rt-surface-soft)' : 'var(--rt-accent)',
                          opacity: op === 0 ? 1 : op,
                        }}
                      />
                    ))}
                    <span>Nhiều</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Time of Day */}
                <div className="neo-card p-4 space-y-3">
                  <div>
                    <h2 className="text-sm font-black">Phong độ theo khung giờ (UTC+7)</h2>
                    <p className="text-xs text-zinc-500">
                      Tìm khung giờ vàng đạt tốc độ tốt nhất và ít DNF nhất
                    </p>
                  </div>
                  <div className="space-y-3">
                    {data.habits.timeOfDay.map((slot) => {
                      const validAvgs = data.habits.timeOfDay
                        .map((x) => x.avgMs)
                        .filter((x): x is number => x !== null);
                      const minA = validAvgs.length ? Math.min(...validAvgs) : 0;
                      const maxA = validAvgs.length ? Math.max(...validAvgs) : 1;
                      const barPct =
                        slot.avgMs === null
                          ? 0
                          : maxA === minA
                            ? 75
                            : Math.max(
                                25,
                                Math.round(100 - ((slot.avgMs - minA) / (maxA - minA)) * 65)
                              );
                      const color = slot.isBest
                        ? '#10b981'
                        : slot.isWorst
                          ? '#ef4444'
                          : '#3b82f6';
                      return (
                        <div key={slot.slot} className="space-y-1">
                          <div className="flex justify-between text-xs gap-2">
                            <span className="font-bold">
                              {slot.slot}
                              {slot.isBest && (
                                <span className="ml-1.5 text-emerald-600">• Giờ vàng</span>
                              )}
                            </span>
                            <span className="font-mono text-zinc-600">
                              TB <strong>{fmtSec(slot.avgMs)}</strong> • {slot.count} lượt • DNF{' '}
                              {slot.dnfPct.toFixed(1)}%
                            </span>
                          </div>
                          <div
                            className="h-2.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${barPct}%`, backgroundColor: color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Warm-up vs Fatigue Curve */}
                <div className="neo-card p-4 space-y-3">
                  <div>
                    <h2 className="text-sm font-black">Đường cong Khởi động &amp; Mệt mỏi</h2>
                    <p className="text-xs text-zinc-500">
                      Trung bình theo thứ tự lượt giải trong cùng một phiên ngồi tập (nghỉ &gt; 30p
                      tính phiên mới)
                    </p>
                  </div>
                  {fatigueChartData.length >= 2 ? (
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={fatigueChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                          <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} width={40} unit="s" domain={['auto', 'auto']} />
                          <Tooltip
                            formatter={(val) => [`${val}s`, 'Trung bình']}
                            contentStyle={{
                              backgroundColor: 'var(--rt-surface-strong)',
                              border: '1px solid rgba(148,163,184,0.35)',
                              borderRadius: '10px',
                              fontSize: '12px',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="avg"
                            stroke="#10b981"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#10b981' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-44 flex items-center justify-center text-xs text-zinc-500">
                      Cần nhiều phiên luyện dài hơn (&gt; 10 lượt liên tục) để vẽ đường cong khởi
                      động &amp; mệt mỏi.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: 1v1 SOLO BATTLE PSYCHOLOGY */}
          {activeTab === 'battle' && (
            <div className="space-y-4">
              {data.battle.totalMatches > 0 ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="neo-card p-4 space-y-2">
                      <div className="text-xs font-semibold text-zinc-500">
                        Chỉ số áp lực (Pressure Index)
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`text-2xl font-black font-mono ${
                            (data.battle.pressureDeltaMs ?? 0) <= 0
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {fmtSignedSec(data.battle.pressureDeltaMs)}
                        </span>
                        <span className="text-xs text-zinc-500">so với luyện tập</span>
                      </div>
                      <p className="text-xs text-zinc-500">
                        TB tập: <strong className="font-mono">{fmtSec(data.battle.practiceAvgMs)}</strong>{' '}
                        • TB 1v1: <strong className="font-mono">{fmtSec(data.battle.battleAvgMs)}</strong>.
                        Tỷ lệ lỗi: {data.battle.practicePenaltyPct.toFixed(1)}% →{' '}
                        {data.battle.battlePenaltyPct.toFixed(1)}%.
                      </p>
                    </div>

                    <div className="neo-card p-4 space-y-2">
                      <div className="text-xs font-semibold text-zinc-500">Tỷ lệ thắng tổng</div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black font-mono text-emerald-600">
                          {data.battle.winratePct.toFixed(1)}%
                        </span>
                        <span className="text-xs text-zinc-500">
                          {data.battle.wins}W • {data.battle.losses}L ({data.battle.totalMatches} trận)
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {data.battle.formatStats.map((f) => (
                          <span
                            key={f.format}
                            className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold"
                            style={{ backgroundColor: 'var(--rt-surface-soft)' }}
                          >
                            {f.format}: {f.winratePct.toFixed(0)}% ({f.played})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="neo-card p-4 space-y-2">
                      <div className="text-xs font-semibold text-zinc-500">
                        Bản lĩnh ván quyết định (Clutch)
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span
                          className="text-2xl font-black font-mono"
                          style={{ color: 'var(--rt-accent)' }}
                        >
                          {data.battle.clutchPlayed > 0
                            ? `${data.battle.clutchRatePct.toFixed(1)}%`
                            : '—'}
                        </span>
                        <span className="text-xs text-zinc-500">
                          {data.battle.clutchWins}/{data.battle.clutchPlayed} trận sát nút
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">
                        Tính trên các trận có cách biệt tỷ số ≤ 1 ở round cuối cùng.
                      </p>
                    </div>
                  </div>

                  {/* Head to Head */}
                  <div className="neo-card p-4 space-y-3">
                    <div>
                      <h2 className="text-sm font-black">Lịch sử đối đầu (Head-to-Head)</h2>
                      <p className="text-xs text-zinc-500">
                        Thống kê thành tích với các đối thủ bạn hay gặp trong Solo 1v1
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 text-zinc-500">
                            <th className="py-2 pr-3 font-bold">Đối thủ</th>
                            <th className="py-2 px-3 font-bold">Số trận</th>
                            <th className="py-2 px-3 font-bold">Thắng - Thua</th>
                            <th className="py-2 px-3 font-bold">Winrate</th>
                            <th className="py-2 px-3 font-bold">TB của bạn</th>
                            <th className="py-2 pl-3 font-bold text-right">TB đối thủ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200/60">
                          {data.battle.headToHead.map((h) => (
                            <tr key={h.opponentName}>
                              <td className="py-2.5 pr-3 font-bold">{h.opponentName}</td>
                              <td className="py-2.5 px-3 font-mono">{h.matches}</td>
                              <td className="py-2.5 px-3 font-mono">
                                {h.wins}W - {h.losses}L
                              </td>
                              <td
                                className={`py-2.5 px-3 font-mono font-bold ${
                                  h.winratePct >= 50 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {h.winratePct.toFixed(1)}%
                              </td>
                              <td className="py-2.5 px-3 font-mono">{fmtSec(h.myAvgMs)}</td>
                              <td className="py-2.5 pl-3 font-mono text-right text-zinc-500">
                                {fmtSec(h.opponentAvgMs)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="neo-card p-8 text-center space-y-3">
                  <Swords className="w-8 h-8 mx-auto text-zinc-400" />
                  <div className="space-y-1">
                    <h2 className="text-sm font-black">Chưa có trận Solo 1v1 nào trong kỳ</h2>
                    <p className="text-xs text-zinc-500">
                      Hãy vào phòng Solo 1v1 đấu vài trận để hệ thống đo Pressure Index và Clutch
                      Rate của bạn.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(ROUTES.solo)}
                    className="neo-btn px-4 py-2 text-xs font-bold"
                    style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                  >
                    Vào đấu Solo 1v1
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
