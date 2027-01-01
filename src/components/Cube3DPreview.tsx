import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
} from 'lucide-react';
import type { CfopCategoryKey } from '../data/cfopHandbook';
import type { MatteRubik3DController } from '../lib/rubik3dEngine';

interface Cube3DPreviewProps {
  algorithm: string;
  category: CfopCategoryKey;
  mode?: 'alg' | 'scramble';
  setupMoves?: string;
  jumpToStepSignal?: { step: number; nonce: number } | null;
  onStepChange?: (currentStep: number, totalSteps: number) => void;
}

const SPEED_OPTIONS = [
  { value: 0.6, label: '0.6x' },
  { value: 1, label: '1x' },
  { value: 1.6, label: '1.6x' },
  { value: 2.5, label: '2.5x' },
];

export function Cube3DPreview({
  algorithm,
  category,
  mode = 'alg',
  setupMoves,
  jumpToStepSignal,
  onStepChange,
}: Cube3DPreviewProps) {
  const isScrambleMode = mode === 'scramble';
  const hasSetup = setupMoves !== undefined;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<MatteRubik3DController | null>(null);
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [tempo, setTempo] = useState<number>(1);
  const tempoRef = useRef<number>(1);
  const [fullColor, setFullColor] = useState<boolean>(
    isScrambleMode || hasSetup || category === 'zbll' || category === 'pll'
  );

  useEffect(() => {
    let cancelled = false;
    const host = containerRef.current;
    if (!host) return;

    setLoading(true);
    setError(null);
    setIsPlaying(false);
    setProgress(0);
    setCurrentStep(0);

    import('../lib/rubik3dEngine')
      .then(({ MatteRubik3DController }) => {
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = '';

        const ctrl = new MatteRubik3DController(containerRef.current, {
          algorithm,
          category,
          fullColor: isScrambleMode || hasSetup ? true : fullColor,
          startSolved: isScrambleMode,
          setupMoves,
          tempoScale: tempoRef.current,
          callbacks: {
            onStateChange: (s) => {
              if (cancelled) return;
              setIsPlaying(s.playing);
              setProgress(s.progress);
              setCurrentStep(s.currentStep);
              setTotalSteps(s.totalSteps);
              onStepChangeRef.current?.(s.currentStep, s.totalSteps);
            },
          },
        });

        ctrlRef.current = ctrl;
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
      ctrlRef.current?.dispose();
      ctrlRef.current = null;
      if (host) host.innerHTML = '';
    };
  }, [algorithm, category, fullColor, isScrambleMode, hasSetup, setupMoves]);

  useEffect(() => {
    if (!jumpToStepSignal) return;
    ctrlRef.current?.jumpToStep(jumpToStepSignal.step);
  }, [jumpToStepSignal]);

  useEffect(() => {
    tempoRef.current = tempo;
    ctrlRef.current?.setTempo(tempo);
  }, [tempo]);

  return (
    <div className="space-y-2.5">
      {/* Matte Frosted Speedcube 3D Viewport */}
      <div className="relative rounded-xl bg-[#fef9c3]/75 border-2 border-zinc-900 overflow-hidden h-[248px] flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#fef9c3]/90 text-xs font-black text-zinc-700">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Đang tải mô hình 3D...</span>
          </div>
        )}

        {error ? (
          <div className="p-4 text-center text-xs font-bold text-red-700">{error}</div>
        ) : (
          <div ref={containerRef} className="w-full h-full" />
        )}

        {!loading && !error && totalSteps > 0 && (
          <div className="pointer-events-none absolute top-2 left-2.5 px-2 py-0.5 rounded-md border border-zinc-900 bg-white/90 text-[10px] font-black text-zinc-800 tab-nums">
            Bước {currentStep}/{totalSteps}
          </div>
        )}
      </div>

      {/* Apple Monochrome Playback Bar */}
      <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5 space-y-2">
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(e) => ctrlRef.current?.scrubToRatio(Number(e.target.value) / 1000)}
          aria-label="Tiến độ mô phỏng 3D"
          className="w-full h-1.5 accent-zinc-900 cursor-pointer"
        />

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => ctrlRef.current?.jumpToStart()}
            aria-label="Về đầu"
            title="Về đầu"
            className="neo-btn bg-white px-2 py-1.5 text-zinc-900"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => ctrlRef.current?.stepBack()}
            aria-label="Lùi 1 bước"
            title="Lùi 1 bước"
            className="neo-btn bg-white px-2 py-1.5 text-zinc-900"
          >
            <StepBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => ctrlRef.current?.togglePlay()}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            title={isPlaying ? 'Tạm dừng' : 'Phát'}
            className="neo-btn bg-zinc-900 text-white px-3 py-1.5 text-xs flex items-center gap-1"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Tạm dừng' : 'Phát'}</span>
          </button>
          <button
            type="button"
            onClick={() => ctrlRef.current?.stepForward()}
            aria-label="Tiến 1 bước"
            title="Tiến 1 bước"
            className="neo-btn bg-white px-2 py-1.5 text-zinc-900"
          >
            <StepForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => ctrlRef.current?.jumpToEnd()}
            aria-label="Đến cuối"
            title="Đến cuối"
            className="neo-btn bg-white px-2 py-1.5 text-zinc-900"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Speed + Stickering + Reset angle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-zinc-500 mr-0.5 whitespace-nowrap">Tốc độ:</span>
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTempo(opt.value)}
              className={`px-2 py-1 rounded-md border cursor-pointer transition-colors ${
                tempo === opt.value
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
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
            className={`px-2 py-1 rounded-md border cursor-pointer transition-colors ${
              fullColor
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
            }`}
            title="Chuyển giữa chế độ tô màu theo nhóm CFOP và đầy đủ 6 mặt"
          >
            {fullColor ? 'Full 6 mặt' : `Màu ${category.toUpperCase()}`}
          </button>

          <button
            type="button"
            onClick={() => ctrlRef.current?.resetCamera()}
            className="px-2 py-1 rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 flex items-center gap-1 cursor-pointer"
            title="Đặt lại góc nhìn 3D"
          >
            <RotateCcw className="w-3 h-3" /> Góc nhìn
          </button>
        </div>
      </div>

      <p className="text-[11px] font-bold text-zinc-500 text-center">
        Kéo chuột/ngón tay lên khối Rubik để xoay 360° • Bấm Phát để xem từng bước giải
      </p>
    </div>
  );
}
