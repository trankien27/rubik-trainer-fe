import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dumbbell,
  ExternalLink,
  Image as ImageIcon,
  PlayCircle,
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
import {
  formatTimestamp,
  getCfopCaseReference,
  getYouTubeEmbedUrl,
  getYouTubeWatchUrl,
} from '../data/cfopReferences';
import { api } from '../lib/api';
import type { AlgPracticeSolveDto, SolveDto, UserDto } from '../types/api';
import { AlgPracticeView, type PracticeAttempt, type PracticeStore } from './AlgPracticeView';
import { Cube3DPreview } from './Cube3DPreview';
import { LlComboTrainerView } from './LlComboTrainerView';

const LEARNED_STORAGE_KEY = 'rubik_trainer_cfop_learned_v1';
const PRACTICE_STORAGE_KEY = 'rubik_trainer_alg_practice_v1';

function loadLocalPracticeStore(): PracticeStore {
  try {
    const raw = localStorage.getItem(PRACTICE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PracticeStore) : {};
  } catch {
    return {};
  }
}

function groupSolvesByCase(solves: AlgPracticeSolveDto[]): PracticeStore {
  const map: PracticeStore = {};
  for (const s of solves) {
    const item: PracticeAttempt = {
      id: s.id,
      rawMs: s.rawMs,
      penalty: s.penalty,
      createdAt: s.createdAt,
    };
    if (!map[s.caseId]) map[s.caseId] = [];
    map[s.caseId].push(item);
  }
  return map;
}

function loadLearnedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

interface FlatCaseEntry {
  item: CfopCase;
  groupId: string;
  groupTitle: string;
}

interface HandbookViewProps {
  user: UserDto | null;
  initialCategory?: CfopCategoryKey | null;
  subview?: 'browse' | 'combo';
  timerSolves?: SolveDto[];
  onTagSolveCombo?: (solveId: string, ollCaseId: string, pllCaseId: string) => Promise<void>;
  onNavigateRoute?: (path: string) => void;
}

export function HandbookView({
  user,
  initialCategory,
  subview = 'browse',
  timerSolves = [],
  onTagSolveCombo,
  onNavigateRoute,
}: HandbookViewProps) {
  const idPrefix = useId();
  const [activeCat, setActiveCat] = useState<CfopCategoryKey>(initialCategory ?? 'oll');
  const [search, setSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlearned' | 'learned'>('all');
  const [learnedIds, setLearnedIds] = useState<Set<string>>(() => loadLearnedIds());
  const [practiceStore, setPracticeStore] = useState<PracticeStore>(() => loadLocalPracticeStore());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Popup state: null when closed; opens on card click directly in 3D mode
  const [popupCaseId, setPopupCaseId] = useState<string | null>(null);
  const [popupMode, setPopupMode] = useState<'3d' | '2d' | 'video'>('3d');
  const [useSecondaryVideo, setUseSecondaryVideo] = useState(false);

  // Dedicated Practice Mode screen & Last Layer Combo Trainer
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [practiceInitialCaseId, setPracticeInitialCaseId] = useState<string | null>(null);
  const [practiceSmartWeakOnly, setPracticeSmartWeakOnly] = useState(false);
  const [comboTrainerOpen, setComboTrainerOpen] = useState(subview === 'combo');

  useEffect(() => {
    setComboTrainerOpen(subview === 'combo');
    if (subview === 'combo') {
      setPracticeOpen(false);
    }
  }, [subview]);

  useEffect(() => {
    if (initialCategory) {
      setActiveCat(initialCategory);
      setSelectedGroupId('all');
      setSearch('');
      setPracticeOpen(false);
    }
  }, [initialCategory]);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const tabRefs = useRef<Record<CfopCategoryKey, HTMLButtonElement | null>>({
    f2l: null,
    oll: null,
    pll: null,
    zbll: null,
  });

  // Sync with backend when logged in; fallback to localStorage when guest
  useEffect(() => {
    let cancelled = false;
    if (!user) {
      return;
    }
    api
      .getAlgPracticeState()
      .then((res) => {
        if (cancelled) return;
        setLearnedIds(new Set(res.learnedCaseIds));
        setPracticeStore(groupSolvesByCase(res.solves));
      })
      .catch(() => {
        // Keep local cache if backend is temporarily unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify([...learnedIds]));
    } catch {
      // ignore storage quota errors
    }
  }, [learnedIds, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(practiceStore));
    } catch {
      // ignore storage quota errors
    }
  }, [practiceStore, user]);

  const activeMeta = useMemo(
    () => CFOP_CATEGORIES.find((c) => c.key === activeCat) ?? CFOP_CATEGORIES[1],
    [activeCat]
  );

  const groups = CFOP_HANDBOOK[activeCat];

  const learnedCounts = useMemo(() => {
    const counts: Record<CfopCategoryKey, number> = { f2l: 0, oll: 0, pll: 0, zbll: 0 };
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
  const totalLearnedAll =
    learnedCounts.f2l + learnedCounts.oll + learnedCounts.pll + learnedCounts.zbll;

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

  const flatFilteredCases = useMemo<FlatCaseEntry[]>(() => {
    const list: FlatCaseEntry[] = [];
    for (const g of filteredGroups) {
      for (const item of g.cases) {
        list.push({ item, groupId: g.id, groupTitle: g.title });
      }
    }
    return list;
  }, [filteredGroups]);

  const popupEntry = useMemo<FlatCaseEntry | null>(() => {
    if (!popupCaseId) return null;
    return flatFilteredCases.find((e) => e.item.id === popupCaseId) ?? null;
  }, [flatFilteredCases, popupCaseId]);

  const popupIndex = useMemo(() => {
    if (!popupEntry) return -1;
    return flatFilteredCases.findIndex((e) => e.item.id === popupEntry.item.id);
  }, [flatFilteredCases, popupEntry]);

  const popupRef = useMemo(
    () => (popupEntry ? getCfopCaseReference(popupEntry.item.id) : null),
    [popupEntry]
  );

  const activePopupVideo = useMemo(() => {
    if (!popupRef) return null;
    if (useSecondaryVideo && popupRef.secondaryVideo) return popupRef.secondaryVideo;
    return popupRef.video;
  }, [popupRef, useSecondaryVideo]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (popupEntry) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [popupEntry]);

  function handleSelectCategory(key: CfopCategoryKey) {
    setActiveCat(key);
    setSelectedGroupId('all');
    setSearch('');
    setPopupCaseId(null);
    onNavigateRoute?.(`/cfop/${key}`);
    tabRefs.current[key]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function handleOpenPopup(caseId: string) {
    setPopupMode('3d');
    setUseSecondaryVideo(false);
    setPopupCaseId(caseId);
  }

  function handleStepPopup(delta: -1 | 1) {
    if (flatFilteredCases.length <= 1 || popupIndex < 0) return;
    const nextIdx = (popupIndex + delta + flatFilteredCases.length) % flatFilteredCases.length;
    setUseSecondaryVideo(false);
    setPopupCaseId(flatFilteredCases[nextIdx].item.id);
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
    const willBeLearned = !learnedIds.has(caseId);
    setLearnedIds((prev) => {
      const next = new Set(prev);
      if (willBeLearned) next.add(caseId);
      else next.delete(caseId);
      return next;
    });
    if (user) {
      const cat: CfopCategoryKey = caseId.startsWith('f2l-')
        ? 'f2l'
        : caseId.startsWith('pll-')
          ? 'pll'
          : 'oll';
      void api.setAlgLearned(caseId, { category: cat, learned: willBeLearned }).catch(() => {});
    }
  }

  async function handleCopyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCopy(item: CfopCase) {
    await handleCopyText(item.id, item.algorithm);
  }

  function handleResetCategoryProgress() {
    setLearnedIds((prev) => {
      const next = new Set(prev);
      for (const g of CFOP_HANDBOOK[activeCat]) {
        for (const c of g.cases) next.delete(c.id);
      }
      return next;
    });
    if (user) {
      void api.resetAlgCategoryLearned(activeCat).catch(() => {});
    }
  }

  function handleOpenPractice(caseId?: string, smartWeakOnly = false) {
    setPopupCaseId(null);
    setPracticeSmartWeakOnly(smartWeakOnly);
    setPracticeInitialCaseId(caseId ?? null);
    setPracticeOpen(true);
  }

  const allCasesInCategory = useMemo(() => {
    const list: { item: CfopCase; groupTitle: string }[] = [];
    for (const g of groups) {
      for (const item of g.cases) {
        list.push({ item, groupTitle: g.title });
      }
    }
    return list;
  }, [groups]);

  // Smart Drill: rank top 5 weakest cases (slowest average practice time / DNF / unlearned)
  const weakestCases = useMemo(() => {
    const scored = allCasesInCategory.map((entry) => {
      const attempts = practiceStore[entry.item.id] ?? [];
      const valid = attempts
        .map((a) => (a.penalty === 'DNF' ? null : a.penalty === 'PLUS2' ? a.rawMs + 2000 : a.rawMs))
        .filter((x): x is number => x !== null);
      const dnfCount = attempts.filter((a) => a.penalty === 'DNF').length;
      const meanMs = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
      const isLearned = learnedIds.has(entry.item.id);
      // Higher score = weaker / higher priority to drill
      const score =
        (meanMs !== null ? meanMs : isLearned ? 2500 : 4500) +
        dnfCount * 1500 +
        (isLearned ? 0 : 1200);
      return { entry, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 5).map((s) => s.entry);
  }, [allCasesInCategory, learnedIds, practiceStore]);

  const activeLearned = learnedCounts[activeCat];
  const activePct = Math.round((activeLearned / activeMeta.totalCases) * 100);

  if (comboTrainerOpen) {
    return (
      <LlComboTrainerView
        user={user}
        learnedIds={learnedIds}
        timerSolves={timerSolves}
        onTagSolveCombo={onTagSolveCombo}
        onBack={() => {
          setComboTrainerOpen(false);
          onNavigateRoute?.(`/cfop/${activeCat}`);
        }}
      />
    );
  }

  if (practiceOpen) {
    const practicePool = practiceSmartWeakOnly
      ? weakestCases
      : flatFilteredCases.length > 0
        ? flatFilteredCases.map((e) => ({ item: e.item, groupTitle: e.groupTitle }))
        : allCasesInCategory;
    return (
      <AlgPracticeView
        user={user}
        categoryMeta={
          practiceSmartWeakOnly
            ? {
                ...activeMeta,
                title: `Smart Drill — 5 ${activeMeta.shortLabel} yếu nhất`,
              }
            : activeMeta
        }
        cases={practicePool}
        initialCaseId={practiceInitialCaseId}
        learnedIds={learnedIds}
        practiceStore={practiceStore}
        onChangeStore={setPracticeStore}
        onToggleLearned={toggleLearned}
        onBack={() => {
          setPracticeOpen(false);
          setPracticeSmartWeakOnly(false);
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Header + Category Tabs + Progress */}
      <div className="neo-card p-3.5 md:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#22c55e] border-2 border-zinc-900">
              <BookOpen className="w-5 h-5 text-zinc-900" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-black tracking-tight leading-tight">
                Cẩm Nang CFOP 3x3x3
              </h2>
              <p className="text-xs font-bold text-zinc-600">
                119 công thức F2L • OLL • PLL — Bấm vào từng trường hợp để mở mô hình 3D
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleOpenPractice(undefined, true)}
              className="neo-btn px-3 py-1.5 text-xs flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              title="Tự động lọc 5 công thức chậm nhất / chưa thuộc để luyện liên tục"
            >
              <Sparkles className="w-4 h-4" /> Smart Drill (5 yếu nhất)
            </button>
            <button
              type="button"
              onClick={() => handleOpenPractice()}
              className="neo-btn bg-white text-zinc-800 px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <Dumbbell className="w-4 h-4" /> Luyện tất cả
            </button>
            <div className="px-2.5 py-1 rounded-xl bg-[#fef08a] border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 tab-nums">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                CFOP + ZBLL: {totalLearnedAll}/{totalCasesAll}
              </span>
            </div>
            {activeLearned > 0 && (
              <button
                type="button"
                onClick={handleResetCategoryProgress}
                className="neo-btn bg-white px-2.5 py-1 text-xs flex items-center gap-1 text-zinc-700"
                title={`Đặt lại tiến độ ${activeMeta.shortLabel}`}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
              </button>
            )}
          </div>
        </div>

        {/* Sub-tabs row + mini progress bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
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
                  className={`relative flex-none neo-btn px-3.5 py-1.5 text-xs md:text-sm flex items-center gap-2 ${
                    isSelected ? `${cat.accentBg} ${cat.accentText}` : 'bg-white text-zinc-900'
                  }`}
                >
                  <span className="font-black tracking-tight">{cat.shortLabel}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md border border-zinc-900 text-[11px] font-black tab-nums ${
                      isSelected ? 'bg-white text-zinc-900' : `${cat.badgeBg} text-zinc-900`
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

          <div className="flex items-center gap-2.5 md:w-64 shrink-0">
            <div className="flex-1 h-3 rounded-full bg-zinc-100 border-2 border-zinc-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${activeMeta.accentBg}`}
                style={{ width: `${activePct}%` }}
              />
            </div>
            <span className="text-xs font-black text-zinc-800 tab-nums shrink-0">
              {activeMeta.shortLabel} {activePct}%
            </span>
          </div>
        </div>
      </div>

      {/* Active Tab Panel */}
      <div
        role="tabpanel"
        id={`${idPrefix}-panel-${activeCat}`}
        aria-labelledby={`${idPrefix}-tab-${activeCat}`}
        className="space-y-4"
      >
        {/* Filter Toolbar (Search + Status + Group Chips) */}
        <div className="neo-card p-3.5 space-y-2.5">
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Tìm mã, công thức hoặc nhóm ${activeMeta.shortLabel}...`}
                style={{ paddingLeft: '2.25rem' }}
                className="neo-input w-full pr-3 py-2 text-xs md:text-sm"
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

          <div className="flex flex-wrap gap-1.5">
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

        {/* Grouped 2D Preview Cards — Click any card to open 3D Popup */}
        {filteredGroups.length === 0 ? (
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
                <div className="flex items-center gap-2 px-1">
                  <span
                    className={`px-2 py-0.5 rounded-md border-2 border-zinc-900 text-[11px] font-black ${activeMeta.badgeBg} text-zinc-900`}
                  >
                    {group.cases.length}
                  </span>
                  <h4 className="text-sm md:text-base font-black tracking-tight text-zinc-900">
                    {group.title}
                  </h4>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {group.cases.map((item) => {
                    const isLearned = learnedIds.has(item.id);
                    return (
                      <article
                        key={item.id}
                        className={`neo-card-sm p-2.5 flex flex-col justify-between gap-2 transition-transform hover:-translate-y-0.5 ${
                          isLearned ? 'bg-[#f0fdf4]' : 'bg-white'
                        }`}
                      >
                        {/* Top row: code + quick learned check */}
                        <div className="flex items-center justify-between gap-1">
                          <span className="px-1.5 py-0.5 rounded border-2 border-zinc-900 bg-[#fef08a] text-[11px] font-black text-zinc-900">
                            {item.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleLearned(item.id)}
                            aria-pressed={isLearned}
                            title={isLearned ? 'Bỏ đánh dấu đã thuộc' : 'Đánh dấu đã thuộc'}
                            className={`p-1 rounded-md border-2 border-zinc-900 cursor-pointer transition-colors ${
                              isLearned
                                ? 'bg-[#22c55e] text-zinc-900'
                                : 'bg-white text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* 2D Preview Image -> Click to open 3D popup */}
                        <button
                          type="button"
                          onClick={() => handleOpenPopup(item.id)}
                          className="group flex flex-col items-center gap-1.5 py-1 rounded-lg hover:bg-zinc-50 transition-colors cursor-pointer"
                          title={`Mở mô hình 3D cho ${item.label}`}
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={`${activeMeta.shortLabel} ${item.label}`}
                              loading="lazy"
                              width={88}
                              height={88}
                              className="w-20 h-20 md:w-24 md:h-24 object-contain select-none transition-transform duration-150 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-20 h-20 md:w-24 md:h-24 rounded-xl bg-gradient-to-br from-purple-100 to-indigo-100 border-2 border-zinc-900 flex flex-col items-center justify-center p-1.5 text-center select-none">
                              <span className="text-[10px] font-black uppercase text-purple-700 tracking-wider">
                                {activeMeta.shortLabel}
                              </span>
                              <span className="font-mono text-lg md:text-xl font-black text-zinc-900 leading-tight mt-0.5">
                                {item.code}
                              </span>
                            </div>
                          )}
                          <div className="w-full px-1.5 py-1 rounded-md bg-zinc-50 border border-zinc-900 font-mono text-[10px] md:text-[11px] font-bold text-zinc-900 leading-tight line-clamp-2 text-center">
                            {item.algorithm}
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Popup Dialog (opens only when clicking a case card) */}
      <dialog
        ref={dialogRef}
        onClose={() => setPopupCaseId(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setPopupCaseId(null);
        }}
        className="m-auto p-0 bg-transparent backdrop:bg-black/55 max-w-3xl w-[calc(100%-1.5rem)]"
      >
        {popupEntry && (
          <div className="neo-card p-4 md:p-5 space-y-4">
            {/* Popup Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-lg border-2 border-zinc-900 text-xs md:text-sm font-black ${activeMeta.accentBg} ${activeMeta.accentText}`}
                >
                  {activeMeta.shortLabel} • {popupEntry.item.label}
                  {popupRef?.standardCode ? ` (${popupRef.standardCode})` : ''}
                </span>
                <span className="text-xs font-black text-zinc-600">{popupEntry.groupTitle}</span>
              </div>

              <div className="flex items-center gap-1.5">
                {/* 3D / 2D / Video Switcher */}
                <div className="inline-flex rounded-lg border-2 border-zinc-900 overflow-hidden text-[11px] font-black">
                  <button
                    type="button"
                    onClick={() => setPopupMode('3d')}
                    className={`px-2 py-1 flex items-center gap-1 cursor-pointer ${
                      popupMode === '3d' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                    }`}
                  >
                    <Box className="w-3 h-3" /> 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setPopupMode('2d')}
                    className={`px-2 py-1 flex items-center gap-1 border-l-2 border-zinc-900 cursor-pointer ${
                      popupMode === '2d' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" /> 2D
                  </button>
                  {activePopupVideo && (
                    <button
                      type="button"
                      onClick={() => setPopupMode('video')}
                      className={`px-2 py-1 flex items-center gap-1 border-l-2 border-zinc-900 cursor-pointer ${
                        popupMode === 'video' ? 'bg-[#ef4444] text-white' : 'bg-white text-zinc-800'
                      }`}
                    >
                      <PlayCircle className="w-3 h-3" /> Video
                    </button>
                  )}
                </div>

                {/* Prev / Next inside popup */}
                <button
                  type="button"
                  onClick={() => handleStepPopup(-1)}
                  disabled={flatFilteredCases.length <= 1}
                  aria-label="Trường hợp trước"
                  className="neo-btn bg-white p-1.5 text-zinc-900"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepPopup(1)}
                  disabled={flatFilteredCases.length <= 1}
                  aria-label="Trường hợp tiếp theo"
                  className="neo-btn bg-white p-1.5 text-zinc-900"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setPopupCaseId(null)}
                  aria-label="Đóng"
                  className="neo-btn bg-white p-1.5 text-zinc-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Cinema 2-column body inside popup */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Left: Interactive 3D / 2D / YouTube Fingertrick */}
              <div className="md:col-span-6 space-y-2">
                {popupMode === '3d' ? (
                  <Cube3DPreview algorithm={popupEntry.item.algorithm} category={activeCat} />
                ) : popupMode === 'video' && activePopupVideo ? (
                  <div className="space-y-2">
                    <div className="w-full aspect-video rounded-xl border-2 border-zinc-900 overflow-hidden bg-black">
                      <iframe
                        key={`${activePopupVideo.videoId}-${activePopupVideo.startSec}`}
                        src={getYouTubeEmbedUrl(activePopupVideo)}
                        title={activePopupVideo.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-zinc-800">
                          {activePopupVideo.channel}
                          {activePopupVideo.startSec > 0 ? ` · ${formatTimestamp(activePopupVideo.startSec)}` : ''}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-300 text-[10px] font-bold text-zinc-600">
                          {activePopupVideo.startSec === 0
                            ? 'Clip riêng đúng case này'
                            : activePopupVideo.matchLevel === 'case'
                              ? 'Đúng giây case này'
                              : 'Đúng chapter nhóm'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {popupRef?.secondaryVideo && (
                          <button
                            type="button"
                            onClick={() => setUseSecondaryVideo((v) => !v)}
                            className="px-2 py-0.5 rounded-md border border-zinc-900 bg-white font-bold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                          >
                            Đổi sang {useSecondaryVideo ? popupRef.video.channel : popupRef.secondaryVideo.channel}
                          </button>
                        )}
                        <a
                          href={getYouTubeWatchUrl(activePopupVideo)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-red-600 hover:underline"
                        >
                          YouTube <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-center items-center py-6 bg-[#fffdf5] rounded-xl border-2 border-zinc-900 h-[244px]">
                    {popupEntry.item.image ? (
                      <img
                        src={popupEntry.item.image}
                        alt={`${activeMeta.shortLabel} ${popupEntry.item.label}`}
                        className="w-48 h-48 object-contain select-none"
                      />
                    ) : (
                      <div className="w-44 h-44 rounded-2xl bg-gradient-to-br from-purple-100 to-indigo-100 border-2 border-zinc-900 flex flex-col items-center justify-center p-4 text-center">
                        <span className="text-xs font-black uppercase text-purple-700">
                          {activeMeta.shortLabel}
                        </span>
                        <span className="font-mono text-3xl font-black text-zinc-900 mt-1">
                          {popupEntry.item.code}
                        </span>
                        <span className="text-[11px] font-bold text-zinc-600 mt-1">
                          Chuyển sang 3D để xem mô phỏng trực tiếp
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {popupMode !== 'video' && activePopupVideo && (
                  <button
                    type="button"
                    onClick={() => setPopupMode('video')}
                    className="w-full py-1.5 px-3 rounded-xl border-2 border-zinc-900 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <PlayCircle className="w-4 h-4" />
                    Xem Video Fingertrick ({activePopupVideo.channel}
                    {activePopupVideo.startSec > 0 ? ` · ${formatTimestamp(activePopupVideo.startSec)}` : ' · Clip riêng'})
                  </button>
                )}
              </div>

              {/* Right: Algorithm + Alt Fingertrick Algs + Move breakdown + Actions */}
              <div className="md:col-span-6 flex flex-col justify-between gap-3.5 h-full">
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#fef9c3] border-2 border-zinc-900 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-zinc-600">
                      <span>Công thức mặc định</span>
                      <span className="tab-nums">
                        {popupIndex + 1}/{flatFilteredCases.length}
                      </span>
                    </div>
                    <div className="font-mono text-base md:text-lg font-black text-zinc-900 leading-relaxed break-words">
                      {popupEntry.item.algorithm}
                    </div>
                  </div>

                  {popupRef && popupRef.altAlgorithms.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 border-2 border-zinc-900 p-3 space-y-2">
                      <div className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                        Công thức mở rộng (Fingertrick)
                      </div>
                      {popupRef.altAlgorithms.map((alt, idx) => {
                        const altKey = `${popupEntry.item.id}-alt-${idx}`;
                        return (
                          <div
                            key={altKey}
                            className="rounded-lg bg-white border border-zinc-300 px-2.5 py-2 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="inline-block text-[10px] font-black text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded mb-1">
                                {alt.label}
                              </span>
                              <div className="font-mono text-xs font-black text-zinc-900 break-words">
                                {alt.algorithm}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(altKey, alt.algorithm)}
                              className="shrink-0 p-1 rounded hover:bg-zinc-100 text-zinc-600 cursor-pointer"
                              title="Copy công thức này"
                            >
                              {copiedId === altKey ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {popupEntry.item.algorithm
                      .replace(/[()]/g, ' ')
                      .split(/\s+/)
                      .filter(Boolean)
                      .map((move, i) => (
                        <span
                          key={`${popupEntry.item.id}-mv-${i}`}
                          className="px-2 py-0.5 rounded-md border-2 border-zinc-900 bg-white font-mono text-xs font-black text-zinc-900"
                        >
                          {move}
                        </span>
                      ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenPractice(popupEntry.item.id)}
                    className="neo-btn w-full py-2.5 px-3 bg-[#ef4444] text-white text-xs flex items-center justify-center gap-1.5"
                  >
                    <Dumbbell className="w-4 h-4" /> Luyện tập công thức này
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(popupEntry.item)}
                      className={`neo-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5 ${
                        copiedId === popupEntry.item.id
                          ? 'bg-[#22c55e] text-zinc-900'
                          : 'bg-white text-zinc-900'
                      }`}
                    >
                      {copiedId === popupEntry.item.id ? (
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
                      onClick={() => toggleLearned(popupEntry.item.id)}
                      aria-pressed={learnedIds.has(popupEntry.item.id)}
                      className={`neo-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5 ${
                        learnedIds.has(popupEntry.item.id)
                          ? 'bg-[#22c55e] text-zinc-900'
                          : 'bg-[#fef08a] text-zinc-900'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {learnedIds.has(popupEntry.item.id) ? 'Đã thuộc' : 'Đánh dấu'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
