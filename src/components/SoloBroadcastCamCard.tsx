import { useEffect, useRef } from 'react';
import { MicOff } from 'lucide-react';

interface SoloBroadcastCamCardProps {
  name: string;
  isMe: boolean;
  stream: MediaStream | null;
  camEnabled: boolean;
  micEnabled: boolean;
  speaking: boolean;
  statusLabel: string;
  reaction?: string | null;
  waitingText?: string;
}

export function SoloBroadcastCamCard({
  name,
  isMe,
  stream,
  camEnabled,
  micEnabled,
  speaking,
  statusLabel,
  reaction,
  waitingText,
}: SoloBroadcastCamCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  const initial = (name.trim()[0] ?? (isMe ? 'B' : '?')).toUpperCase();
  const isLive = camEnabled || micEnabled;

  return (
    <div
      className={`relative rounded-2xl border-[2.5px] overflow-hidden bg-zinc-900 text-white h-[200px] sm:h-[230px] lg:h-full lg:min-h-[300px] shadow-[5px_5px_0px_#111827] transition-all ${
        speaking
          ? isMe
            ? 'border-[#22c55e] ring-2 ring-[#22c55e]'
            : 'border-[#facc15] ring-2 ring-[#facc15]'
          : 'border-zinc-900'
      }`}
    >
      {/* Ambient dark gradient when camera is off */}
      <div
        className={`absolute inset-0 ${
          isMe
            ? 'bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-950'
            : 'bg-gradient-to-br from-zinc-800 via-zinc-900 to-stone-950'
        }`}
      />

      {/* Video element (always muted here; opponent audio plays via dedicated <audio> in arena) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover ${isMe ? '-scale-x-100' : ''} ${
          camEnabled && stream ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Fallback avatar when cam is off */}
      {!camEnabled && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center select-none">
          <div
            className={`w-14 h-14 rounded-full border-2 border-white flex items-center justify-center text-xl font-black mb-1.5 ${
              isMe ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
            }`}
          >
            {initial}
          </div>
          <div className="text-[11px] font-extrabold text-zinc-300">
            {waitingText ?? (isMe ? 'Cam đang tắt' : 'Đối thủ tắt cam')}
          </div>
        </div>
      )}

      {/* Top-left LIVE name & voice activity badge */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-1.5 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/85 border border-white/20 text-[11px] font-black max-w-full">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isLive ? 'bg-[#ef4444]' : 'bg-zinc-500'
            }`}
          />
          <span className="truncate uppercase">{name}</span>
          {speaking && (
            <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-label="Đang nói">
              <span className="w-[2.5px] h-2 bg-[#22c55e] rounded-full animate-pulse" />
              <span className="w-[2.5px] h-3 bg-[#22c55e] rounded-full animate-bounce" />
              <span className="w-[2.5px] h-1.5 bg-[#22c55e] rounded-full animate-pulse" />
            </span>
          )}
          {!micEnabled && <MicOff className="w-3 h-3 text-red-400 shrink-0" />}
        </div>
      </div>

      {/* Live floating reaction popup */}
      {reaction && (
        <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 z-20 flex justify-center pointer-events-none">
          <div className="px-3.5 py-1.5 rounded-xl bg-[#facc15] text-zinc-950 border-2 border-zinc-900 font-black text-sm shadow-[3px_3px_0px_#111827] animate-bounce">
            {reaction}
          </div>
        </div>
      )}

      {/* Bottom status pill overlaid */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10">
        <div className="w-full px-2.5 py-1 rounded-lg bg-white/95 text-zinc-900 border-2 border-zinc-900 text-[11px] font-black text-center truncate shadow-[2px_2px_0px_#111827]">
          {statusLabel}
        </div>
      </div>
    </div>
  );
}
