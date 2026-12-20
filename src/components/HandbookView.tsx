import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CFOP_CATEGORIES,
  CFOP_HANDBOOK,
  type CfopCase,
  type CfopCategoryKey,
} from '../data/cfopHandbook';
import { Cube3DPreview } from './Cube3DPreview';

const LEARNED_STORAGE_KEY = 'rubik_trainer_cfop_learned_v1';

function loadLearnedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function HandbookView() {
  const idPrefix = useId();
  const [activeCat, setActiveCat] = useState<CfopCategoryKey>('oll');
  const [search, setSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlearned' | 'learned'>('all');
  const [learnedIds, setLearnedIds] = useState<Set<string>>(() => loadLearnedIds());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [detailCase, setDetailCase] = useState<{ item: CfopCase; groupTitle: string } | null>(null);
  const [previewMode, setPreviewMode] = useState<'3d' | '2d'>('3d');

  const tabRefs = useRef<Record<CfopCategoryKey, HTMLButtonElement | null>>({
    f2l: null,
    oll: null,
    pll: null,
  });
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify([...learnedIds]));
    } catch {
      // ignore storage quota errors
    }
  }, [learnedIds]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (detailCase) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [detailCase]);

  const activeMeta = useMemo(
    () => CFOP_CATEGORIES.find((c) => c.key === activeCat) ?? CFOP_CATEGORIES[1],
    [activeCat]
  );

  const groups = CFOP_HANDBOOK[activeCat];

  const learnedCounts = useMemo(() => {
    const counts: Record<CfopCategoryKey, number> = { f2l: 0, oll: 0, pll: 0 };
    for (const cat of CFOP_CATEGORIES) {
      let c = 0;
      for (const g of CFOP_HANDBOOK[cat.key]) {
        for (const item of g.cases) {
          if (learnedIds.has(item.id)) c++;
        }
      }
      counts[cat.key] = c;
    }
    return counts;
  }, [learnedIds]);

  const totalCasesAll = useMemo(
    () => CFOP_CATEGORIES.reduce((sum, c) => sum + c.totalCases, 0),
    []
  );
  const totalLearnedAll = learnedCounts.f2l + learnedCounts.oll + learnedCounts.pll;

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups
      .filter((g) => selectedGroupId === 'all' || g.id === selectedGroupId)
      .map((g) => {
        const cases = g.cases.filter((item) => {
          const isLearned = learnedIds.has(item.id);
          if (statusFilter === 'learned' && !isLearned) return false;
          if (statusFilter === 'unlearned' && isLearned) return false;
          if (!q) return true;
          return (
            item.code.toLowerCase().includes(q) ||
            item.label.toLowerCase().includes(q) ||
            item.algorithm.toLowerCase().includes(q) ||
            g.title.toLowerCase().includes(q)
          );
        });
        return { ...g, cases };
      })
      .filter((g) => g.cases.length > 0);
  }, [groups, selectedGroupId, statusFilter, search, learnedIds]);

  const visibleCount = useMemo(
    () => filteredGroups.reduce((acc, g) => acc + g.cases.length, 0),
    [filteredGroups]
  );

  function handleSelectCategory(key: CfopCategoryKey) {
    setActiveCat(key);
    setSelectedGroupId('all');
    setSearch('');
    tabRefs.current[key]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const order: CfopCategoryKey[] = ['f2l', 'oll', 'pll'];
    const idx = order.indexOf(activeCat);
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % order.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + order.length) % order.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = order.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextKey = order[nextIdx];
      handleSelectCategory(nextKey);
      tabRefs.current[nextKey]?.focus();
    }
  }

  function toggleLearned(caseId: string) {
    setLearnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(caseId)) next.delete(caseId);
      else next.add(caseId);
      return next;
    });
  }

  async function handleCopy(item: CfopCase) {
    try {
      await navigator.clipboard.writeText(item.algorithm);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === item.id ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleResetCategoryProgress() {
    setLearnedIds((prev) => {
      const next = new Set(prev);
      for (const g of CFOP_HANDBOOK[activeCat]) {
        for (const c of g.cases) next.delete(c.id);
      }
      return next;
    });
  }

  const activeLearned = learnedCounts[activeCat];
  const activePct = Math.round((activeLearned / activeMeta.totalCases) * 100);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="neo-card p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#22c55e] border-2 border-zinc-900">
              <BookOpen className="w-5 h-5 text-zinc-900" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">Cẩm Nang CFOP 3x3x3 (Fridrich)</h2>
              <p className="text-xs font-bold text-zinc-600">
                Tổng hợp đầy đủ 119 công thức F2L • OLL • PLL tham khảo từ{' '}
                <a
                  href={activeMeta.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-2 underline-offset-2 text-zinc-900 hover:text-[#2563eb]"
                >
                  CubingCompass
                </a>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-[#fef08a] border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Tổng tiến độ: {totalLearnedAll}/{totalCasesAll}
              </span>
            </div>
          </div>
        </div>

        {/* Sub-tabs: F2L | OLL | PLL (single row, accessible tablist) */}
        <div
          role="tablist"
          aria-label="Phân mục cẩm nang CFOP"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {CFOP_CATEGORIES.map((cat) => {
            const isSelected = activeCat === cat.key;
            const learned = learnedCounts[cat.key];
            return (
              <button
                key={cat.key}
                ref={(el) => {
                  tabRefs.current[cat.key] = el;
                }}
                type="button"
                role="tab"
                id={`${idPrefix}-tab-${cat.key}`}
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => handleSelectCategory(cat.key)}
                className={`relative flex-none neo-btn px-4 py-2 text-xs md:text-sm flex items-center gap-2 ${
                  isSelected ? `${cat.accentBg} ${cat.accentText}` : 'bg-white text-zinc-900'
                }`}
              >
                <span className="font-black tracking-tight">{cat.shortLabel}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md border border-zinc-900 text-[11px] font-black tab-nums ${
                    isSelected ? 'bg-white text-zinc-900' : cat.badgeBg + ' text-zinc-900'
                  }`}
                >
                  {learned}/{cat.totalCases}
                </span>
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 -bottom-[3px] border-b-[3px] border-zinc-900 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Panel */}
      <div
        role="tabpanel"
        id={`${idPrefix}-panel-${activeCat}`}
        aria-labelledby={`${idPrefix}-tab-${activeCat}`}
        className="space-y-4"
      >
        {/* Category Info + Progress + Search/Filter */}
        <div className="neo-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black tracking-tight">{activeMeta.title}</h3>
              <p className="text-xs font-bold text-zinc-600">{activeMeta.subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={activeMeta.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1 text-zinc-900"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Nguồn gốc
              </a>
              {activeLearned > 0 && (
                <button
                  type="button"
                  onClick={handleResetCategoryProgress}
                  className="neo-btn bg-white px-2.5 py-1.5 text-xs flex items-center gap-1 text-zinc-700"
                  title={`Đặt lại tiến độ ${activeMeta.shortLabel}`}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
                </button>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-black text-zinc-700">
              <span>
                Đã thuộc {activeMeta.shortLabel}: {activeLearned}/{activeMeta.totalCases} trường hợp
              </span>
              <span className="tab-nums">{activePct}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-zinc-100 border-2 border-zinc-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${activeMeta.accentBg}`}
                style={{ width: `${activePct}%` }}
              />
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-col md:flex-row gap-2 pt-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Tìm mã, công thức hoặc nhóm ${activeMeta.shortLabel} (vd: R U R' U', Con cá, T1)...`}
                className="neo-input w-full pl-9 pr-3 py-2 text-xs md:text-sm"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(
                [
                  { key: 'all', label: 'Tất cả' },
                  { key: 'unlearned', label: 'Chưa thuộc' },
                  { key: 'learned', label: 'Đã thuộc' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`neo-btn px-2.5 py-2 text-xs ${
                    statusFilter === opt.key ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Group Filter Chips */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setSelectedGroupId('all')}
              className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black transition-colors cursor-pointer ${
                selectedGroupId === 'all'
                  ? `${activeMeta.accentBg} ${activeMeta.accentText}`
                  : 'bg-white text-zinc-800 hover:bg-zinc-100'
              }`}
            >
              Tất cả nhóm ({activeMeta.totalCases})
            </button>
            {groups.map((g) => {
              const shortTitle = g.subsection ? g.subsection : g.title;
              const isSelected = selectedGroupId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`px-2.5 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black transition-colors cursor-pointer ${
                    isSelected
                      ? `${activeMeta.accentBg} ${activeMeta.accentText}`
                      : 'bg-white text-zinc-800 hover:bg-zinc-100'
                  }`}
                >
                  {shortTitle} ({g.cases.length})
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty state */}
        {visibleCount === 0 ? (
          <div className="neo-card p-8 text-center space-y-2">
            <p className="text-sm font-black text-zinc-800">Không tìm thấy công thức phù hợp</p>
            <p className="text-xs font-bold text-zinc-500">
              Thử đổi từ khóa tìm kiếm hoặc chọn lại bộ lọc nhóm / trạng thái.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedGroupId('all');
                setStatusFilter('all');
              }}
              className="neo-btn bg-[#facc15] text-zinc-900 px-3.5 py-1.5 text-xs mt-2"
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredGroups.map((group) => (
              <section key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border-2 border-zinc-900 text-xs font-black ${activeMeta.badgeBg} text-zinc-900`}
                    >
                      {group.cases.length} trường hợp
                    </span>
                    <h4 className="text-sm md:text-base font-black tracking-tight text-zinc-900">
                      {group.title}
                    </h4>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {group.cases.map((item) => {
                    const isLearned = learnedIds.has(item.id);
                    const isCopied = copiedId === item.id;
                    return (
                      <article
                        key={item.id}
                        className={`neo-card-sm p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                          isLearned ? 'bg-[#f0fdf4]' : 'bg-white'
                        }`}
                      >
                        {/* Top bar: code badge + learned toggle */}
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailCase({ item, groupTitle: group.title })}
                            className="px-2 py-0.5 rounded-md border-2 border-zinc-900 bg-[#fef08a] text-xs font-black text-zinc-900 hover:bg-[#fde047] cursor-pointer"
                            title="Xem chi tiết"
                          >
                            {item.label}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleLearned(item.id)}
                            aria-pressed={isLearned}
                            className={`px-2 py-0.5 rounded-md border-2 border-zinc-900 text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
                              isLearned
                                ? 'bg-[#22c55e] text-zinc-900'
                                : 'bg-white text-zinc-600 hover:bg-zinc-100'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isLearned ? 'Đã thuộc' : 'Đánh dấu'}
                          </button>
                        </div>

                        {/* Diagram Image */}
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewMode('3d');
                            setDetailCase({ item, groupTitle: group.title });
                          }}
                          className="group relative mx-auto p-1.5 rounded-xl hover:bg-zinc-50 transition-colors cursor-pointer"
                          title={`Xem mô phỏng 3D cho ${item.label}`}
                        >
                          <img
                            src={item.image}
                            alt={`${activeMeta.shortLabel} ${item.label}`}
                            loading="lazy"
                            width={104}
                            height={104}
                            className="w-24 h-24 md:w-28 md:h-28 object-contain select-none"
                          />
                          <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-900 bg-white group-hover:bg-[#dbeafe] text-[10px] font-black text-zinc-800 transition-colors">
                            <Box className="w-3 h-3" /> Xem 3D
                          </span>
                        </button>

                        {/* Algorithm Box + Copy */}
                        <div className="space-y-1.5">
                          <div className="px-2.5 py-2 rounded-lg bg-zinc-50 border-2 border-zinc-900 font-mono text-xs md:text-[13px] font-bold text-zinc-900 leading-snug break-words text-center">
                            {item.algorithm}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(item)}
                            className={`w-full py-1.5 rounded-lg border-2 border-zinc-900 text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                              isCopied
                                ? 'bg-[#22c55e] text-zinc-900'
                                : 'bg-white text-zinc-800 hover:bg-zinc-100'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> Đã copy công thức
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copy công thức
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Native <dialog> for 3D & 2D case preview */}
      <dialog
        ref={dialogRef}
        onClose={() => setDetailCase(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setDetailCase(null);
        }}
        className="m-auto p-0 bg-transparent backdrop:bg-black/50 max-w-lg w-[calc(100%-1.5rem)]"
      >
        {detailCase && (
          <div className="neo-card p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-lg border-2 border-zinc-900 bg-[#fef08a] text-xs font-black">
                    {activeMeta.shortLabel} • {detailCase.item.label}
                  </span>
                  <div className="inline-flex rounded-lg border-2 border-zinc-900 overflow-hidden text-[11px] font-black">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('3d')}
                      className={`px-2 py-0.5 flex items-center gap-1 cursor-pointer ${
                        previewMode === '3d' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                      }`}
                    >
                      <Box className="w-3 h-3" /> 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('2d')}
                      className={`px-2 py-0.5 flex items-center gap-1 border-l-2 border-zinc-900 cursor-pointer ${
                        previewMode === '2d' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                      }`}
                    >
                      <ImageIcon className="w-3 h-3" /> 2D
                    </button>
                  </div>
                </div>
                <p className="text-xs font-bold text-zinc-600 mt-1">{detailCase.groupTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCase(null)}
                aria-label="Đóng"
                className="neo-btn bg-white p-1.5 text-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewMode === '3d' ? (
              <Cube3DPreview algorithm={detailCase.item.algorithm} category={activeCat} />
            ) : (
              <div className="flex justify-center py-4 bg-zinc-50 rounded-xl border-2 border-zinc-900">
                <img
                  src={detailCase.item.image}
                  alt={`${activeMeta.shortLabel} ${detailCase.item.label}`}
                  className="w-48 h-48 object-contain select-none"
                />
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#fef9c3] border-2 border-zinc-900 font-mono text-sm md:text-base font-black text-zinc-900 text-center break-words">
              {detailCase.item.algorithm}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(detailCase.item)}
                className={`neo-btn py-2 text-xs flex items-center justify-center gap-1.5 ${
                  copiedId === detailCase.item.id
                    ? 'bg-[#22c55e] text-zinc-900'
                    : 'bg-white text-zinc-900'
                }`}
              >
                {copiedId === detailCase.item.id ? (
                  <>
                    <Check className="w-4 h-4" /> Đã copy
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" /> Copy
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleLearned(detailCase.item.id)}
                className={`neo-btn py-2 text-xs flex items-center justify-center gap-1.5 ${
                  learnedIds.has(detailCase.item.id)
                    ? 'bg-[#22c55e] text-zinc-900'
                    : 'bg-[#fef08a] text-zinc-900'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {learnedIds.has(detailCase.item.id) ? 'Đã thuộc' : 'Đánh dấu thuộc'}
              </button>
            </div>

            <a
              href={detailCase.item.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="block text-center text-xs font-bold text-zinc-600 hover:text-[#2563eb] underline underline-offset-2"
            >
              Xem mô phỏng 3D trên CubingCompass ↗
            </a>
          </div>
        )}
      </dialog>
    </div>
  );
}
