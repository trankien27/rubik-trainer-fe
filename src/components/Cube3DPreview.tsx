import { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import type { CfopCategoryKey } from '../data/cfopHandbook';

interface Cube3DPreviewProps {
  algorithm: string;
  category: CfopCategoryKey;
}

function normalizeAlgForTwisty(raw: string): string {
  return raw
    .replace(/[()]/g, ' ')
    .replace(/\bX(['2]?)/g, 'x$1')
    .replace(/\bY(['2]?)/g, 'y$1')
    .replace(/\bZ(['2]?)/g, 'z$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const STICKERING_MAP: Record<CfopCategoryKey, 'F2L' | 'OLL' | 'PLL'> = {
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL',
};

const SPEED_OPTIONS = [
  { value: 0.6, label: '0.6x' },
  { value: 1, label: '1x' },
  { value: 1.6, label: '1.6x' },
  { value: 2.5, label: '2.5x' },
];

export function Cube3DPreview({ algorithm, category }: Cube3DPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<HTMLElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tempo, setTempo] = useState<number>(1);
  const tempoRef = useRef<number>(1);
  const [fullColor, setFullColor] = useState<boolean>(false);
  const [resetTick, setResetTick] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    const host = containerRef.current;
    if (!host) return;

    setLoading(true);
    setError(null);

    import('cubing/twisty')
      .then(({ TwistyPlayer }) => {
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = '';

        const normalized = normalizeAlgForTwisty(algorithm);
        const player = new TwistyPlayer({
          puzzle: '3x3x3',
          alg: normalized,
          experimentalSetupAnchor: 'end',
          experimentalSetupAlg: 'z2',
          experimentalStickering: fullColor ? 'full' : STICKERING_MAP[category],
          hintFacelets: category === 'f2l' ? 'none' : 'floating',
          background: 'none',
          controlPanel: 'bottom-row',
          tempoScale: tempoRef.current,
          cameraLatitude: 28,
          cameraLongitude: 30,
        });

        player.style.width = '100%';
        player.style.height = '260px';
        player.style.display = 'block';

        containerRef.current.appendChild(player);
        playerRef.current = player;
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể khởi tạo mô phỏng 3D.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (host) host.innerHTML = '';
      playerRef.current = null;
    };
  }, [algorithm, category, fullColor, resetTick]);

  // Update tempo smoothly without remounting the 3D scene
  useEffect(() => {
    tempoRef.current = tempo;
    const player = playerRef.current as (HTMLElement & { tempoScale?: number }) | null;
    if (player && 'tempoScale' in player) {
      player.tempoScale = tempo;
    }
  }, [tempo]);

  return (
    <div className="space-y-2.5">
      {/* 3D Viewport */}
      <div className="relative rounded-xl bg-[#fffdf5] border-2 border-zinc-900 overflow-hidden min-h-[264px] flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#fffdf5]/90 text-xs font-black text-zinc-700">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Đang tải mô phỏng 3D...</span>
          </div>
        )}

        {error ? (
          <div className="p-4 text-center text-xs font-bold text-red-700">{error}</div>
        ) : (
          <div ref={containerRef} className="w-full" />
        )}
      </div>

      {/* Controls: Speed + Stickering + Reset angle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-black">
        <div className="flex items-center gap-1">
          <span className="text-zinc-600 mr-0.5">Tốc độ:</span>
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTempo(opt.value)}
              className={`px-2 py-1 rounded-md border-2 border-zinc-900 cursor-pointer transition-colors ${
                tempo === opt.value ? 'bg-[#facc15] text-zinc-900' : 'bg-white text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFullColor((v) => !v)}
            className={`px-2 py-1 rounded-md border-2 border-zinc-900 cursor-pointer transition-colors ${
              fullColor ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-800 hover:bg-zinc-100'
            }`}
            title="Chuyển giữa chế độ tô màu theo nhóm CFOP và đầy đủ 6 mặt"
          >
            {fullColor ? 'Full 6 mặt' : `Màu ${category.toUpperCase()}`}
          </button>

          <button
            type="button"
            onClick={() => setResetTick((t) => t + 1)}
            className="px-2 py-1 rounded-md border-2 border-zinc-900 bg-white text-zinc-800 hover:bg-zinc-100 flex items-center gap-1 cursor-pointer"
            title="Đặt lại góc nhìn 3D"
          >
            <RotateCcw className="w-3 h-3" /> Góc nhìn
          </button>
        </div>
      </div>

      <p className="text-[11px] font-bold text-zinc-500 text-center">
        Kéo chuột/ngón tay lên khối Rubik để xoay 360° • Bấm Play để xem từng bước giải
      </p>
    </div>
  );
}
