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
  compact?: boolean;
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
  compact = false,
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
      className={`relative rounded-2xl overflow-hidden bg-slate-900 text-white transition-all border ${
        compact ? 'h-[132px] sm:h-[144px]' : 'h-[190px] sm:h-[220px]'
      } ${
        speaking
          ? isMe
            ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-[0_8px_24px_rgba(16,185,129,0.28)]'
            : 'border-indigo-400 ring-2 ring-indigo-400/70 shadow-[0_8px_24px_rgba(99,102,241,0.28)]'
          : 'border-white/40 shadow-[0_8px_24px_rgba(15,23,42,0.16)]'
      }`}
    >
      {/* Soft dark gradient when camera is off */}
      <div
        className={`absolute inset-0 ${
          isMe
            ? 'bg-gradient-to-br from-slate-800 via-slate-900 to-emerald-950/90'
            : 'bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950/90'
        }`}
      />

      {/* Video element */}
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
        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center select-none">
          <div
            className={`${
              compact ? 'w-10 h-10 text-base' : 'w-14 h-14 text-xl'
            } rounded-full border-2 border-white/75 flex items-center justify-center font-black mb-1 shadow-md ${
              isMe ? 'bg-emerald-500' : 'bg-indigo-500'
            }`}
          >
            {initial}
          </div>
          <div className="text-[10px] font-semibold text-slate-300 truncate max-w-full px-1">
            {waitingText ?? (isMe ? 'Cam tắt' : 'Tắt cam')}
          </div>
        </div>
      )}

      {/* Top-left name & mic indicator */}
      <div className="absolute top-2 left-2 right-2 z-10 flex items-center justify-between gap-1 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] font-bold max-w-full">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isLive ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          <span className="truncate">{name}</span>
          {speaking && (
            <span className="inline-flex items-end gap-[2px] h-2.5 shrink-0" aria-label="Đang nói">
              <span className="w-[2px] h-1.5 bg-emerald-400 rounded-full animate-pulse" />
              <span className="w-[2px] h-2.5 bg-emerald-400 rounded-full animate-bounce" />
              <span className="w-[2px] h-1 bg-emerald-400 rounded-full animate-pulse" />
            </span>
          )}
          {!micEnabled && <MicOff className="w-2.5 h-2.5 text-rose-400 shrink-0" />}
        </div>
      </div>

      {/* Live floating sticker / reaction popup */}
      {reaction && (
        <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 z-20 flex justify-center pointer-events-none">
          <div className="px-3 py-1 rounded-full bg-amber-300/95 text-slate-950 border border-white font-black text-xs shadow-lg animate-bounce">
            {reaction}
          </div>
        </div>
      )}

      {/* Bottom status pill */}
      <div className="absolute bottom-2 left-2 right-2 z-10">
        <div className="w-full px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-md text-slate-900 text-[10px] font-bold text-center truncate shadow-sm">
          {statusLabel}
        </div>
      </div>
    </div>
  );
}
