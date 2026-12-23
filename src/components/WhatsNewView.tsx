import { useMemo, useState } from 'react';
import { ArrowRight, BookOpenCheck, Sparkles } from 'lucide-react';
import {
  LATEST_WHATS_NEW_VERSION,
  WHATS_NEW_CATEGORIES,
  WHATS_NEW_ITEMS,
  type WhatsNewCategory,
} from '../data/whatsNew';

interface WhatsNewViewProps {
  onNavigate: (path: string) => void;
}

export function WhatsNewView({ onNavigate }: WhatsNewViewProps) {
  const [category, setCategory] = useState<WhatsNewCategory>('all');

  const filteredItems = useMemo(() => {
    if (category === 'all') return WHATS_NEW_ITEMS;
    return WHATS_NEW_ITEMS.filter((item) => item.category === category);
  }, [category]);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="neo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="p-2.5 rounded-2xl shrink-0"
            style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-black tracking-tight leading-tight">
                Tính năng mới &amp; Hướng dẫn sử dụng
              </h2>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
              >
                Phiên bản {LATEST_WHATS_NEW_VERSION}
              </span>
            </div>
            <p className="text-xs font-semibold text-zinc-500 mt-0.5">
              Cập nhật các công cụ luyện Rubik mới nhất và hướng dẫn thao tác nhanh từng bước
            </p>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {WHATS_NEW_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  active ? 'shadow-sm' : 'bg-white/60 text-zinc-600 hover:bg-white'
                }`}
                style={
                  active
                    ? { backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                    : undefined
                }
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feature Cards */}
      <div className="space-y-4">
        {filteredItems.map((item) => (
          <article
            key={item.id}
            className="neo-card overflow-hidden grid grid-cols-1 lg:grid-cols-12"
          >
            {item.image && (
              <div className="lg:col-span-5 bg-indigo-50/70 relative min-h-[200px] flex items-center justify-center overflow-hidden">
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <span
                  className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide shadow-sm"
                  style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                >
                  {item.badge}
                </span>
              </div>
            )}

            <div
              className={`${
                item.image ? 'lg:col-span-7' : 'lg:col-span-12'
              } p-4 sm:p-5 flex flex-col justify-between gap-3`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  {!item.image && (
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide"
                      style={{ backgroundColor: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
                    >
                      {item.badge}
                    </span>
                  )}
                  <span className="text-[11px] font-mono font-bold text-zinc-500 ml-auto">
                    {item.version} • {item.date}
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-black tracking-tight leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{item.summary}</p>

                {/* Quick Guide Steps */}
                <div className="pt-1 space-y-1.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                    <BookOpenCheck className="w-3.5 h-3.5 text-indigo-500" />
                    Hướng dẫn nhanh
                  </div>
                  <ol className="space-y-1.5">
                    {item.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-zinc-700 leading-relaxed">
                        <span className="w-4 h-4 rounded-full bg-indigo-500/15 text-indigo-700 font-mono text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {item.actionPath && item.actionLabel && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.actionPath!)}
                    className="neo-btn px-4 py-2 text-xs flex items-center gap-1.5"
                    style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                  >
                    {item.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
