import { useEffect, useMemo, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import { ALL_OLL_CASES, ALL_PLL_CASES, OLL_BY_ID, PLL_BY_ID } from '../lib/llComboUtils';
import { formatSolveDisplay } from '../lib/cubeEngine';
import type { SolveDto } from '../types/api';

interface OllPllTagModalProps {
  solve: SolveDto;
  onClose: () => void;
  onSave: (ollCaseId: string, pllCaseId: string) => Promise<void> | void;
}

export function OllPllTagModal({ solve, onClose, onSave }: OllPllTagModalProps) {
  const [step, setStep] = useState<'oll' | 'pll'>(solve.ollCaseId ? 'pll' : 'oll');
  const [selectedOll, setSelectedOll] = useState<string>(solve.ollCaseId ?? '');
  const [selectedPll, setSelectedPll] = useState<string>(solve.pllCaseId ?? '');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const list = useMemo(() => {
    const src = step === 'oll' ? ALL_OLL_CASES : ALL_PLL_CASES;
    const q = query.trim().toLowerCase();
    if (!q) return src;
    return src.filter(
      (c) =>
        c.item.label.toLowerCase().includes(q) ||
        c.item.code.toLowerCase().includes(q) ||
        c.groupTitle.toLowerCase().includes(q)
    );
  }, [query, step]);

  async function handleConfirm() {
    if (!selectedOll || !selectedPll || saving) return;
    setSaving(true);
    try {
      await onSave(selectedOll, selectedPll);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const ollMeta = selectedOll ? OLL_BY_ID[selectedOll]?.item : null;
  const pllMeta = selectedPll ? PLL_BY_ID[selectedPll]?.item : null;

  return (
    <div
      className="rt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gắn nhanh OLL và PLL"
        className="rt-modal-enter neo-card w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-zinc-200/70 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-black flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Gắn nhanh OLL + PLL cho lượt giải{' '}
              <span className="font-mono text-indigo-600">
                {formatSolveDisplay(solve.effectiveMs, solve.penalty)}
              </span>
            </h3>
            <p className="text-[11px] font-mono text-zinc-500 mt-0.5 truncate max-w-lg">
              Scramble: {solve.scramble}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="neo-btn bg-white p-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Switcher + Search */}
        <div className="px-4 py-2.5 border-b border-zinc-200/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setStep('oll'); setQuery(''); }}
              className={`neo-btn px-3 py-1.5 text-xs ${
                step === 'oll' ? 'bg-amber-400 text-zinc-900' : 'bg-white'
              }`}
            >
              1. Chọn OLL {ollMeta ? `(${ollMeta.label})` : ''}
            </button>
            <button
              type="button"
              onClick={() => { setStep('pll'); setQuery(''); }}
              className={`neo-btn px-3 py-1.5 text-xs ${
                step === 'pll' ? 'bg-blue-600 text-white' : 'bg-white'
              }`}
            >
              2. Chọn PLL {pllMeta ? `(${pllMeta.label})` : ''}
            </button>
          </div>

          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Tìm nhanh ${step.toUpperCase()}...`}
              aria-label={`Tìm nhanh ${step.toUpperCase()}`}
              className="neo-input w-full text-xs pl-9 py-1.5"
            />
          </div>
        </div>

        {/* Visual Case Grid */}
        <div className="p-3 overflow-y-auto grid grid-cols-3 sm:grid-cols-5 gap-2 flex-1">
          {list.map(({ item }) => {
            const isSelected =
              step === 'oll' ? selectedOll === item.id : selectedPll === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (step === 'oll') {
                    setSelectedOll(item.id);
                    setStep('pll');
                    setQuery('');
                  } else {
                    setSelectedPll(item.id);
                  }
                }}
                className={`neo-card-sm p-2 flex flex-col items-center gap-1 text-center cursor-pointer transition-all ${
                  isSelected ? 'ring-2 ring-indigo-600 bg-indigo-50/70' : 'hover:-translate-y-0.5'
                }`}
              >
                <img
                  src={item.image}
                  alt={item.label}
                  loading="lazy"
                  className="w-12 h-12 object-contain"
                />
                <span className="text-[11px] font-black leading-tight truncate w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-zinc-200/70 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-zinc-600">
            {ollMeta && pllMeta ? (
              <span>
                Đã chọn: <strong className="text-amber-600">{ollMeta.label}</strong> +{' '}
                <strong className="text-blue-600">{pllMeta.label}</strong>
              </span>
            ) : (
              <span>Chọn đủ cả OLL và PLL để đưa vào bảng phân tích điểm yếu</span>
            )}
          </div>
          <button
            type="button"
            disabled={!selectedOll || !selectedPll || saving}
            onClick={() => void handleConfirm()}
            className="neo-btn px-4 py-2 text-xs flex items-center gap-1.5"
            style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu vào phân tích OLL+PLL'}
          </button>
        </div>
      </div>
    </div>
  );
}
