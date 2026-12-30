import { Bell, Swords, X } from 'lucide-react';
import { useRealtime } from '../contexts/RealtimeContext';

interface GlobalInviteToastProps {
  onAcceptAndNavigate: (roomCode: string) => void;
}

export function GlobalInviteToast({ onAcceptAndNavigate }: GlobalInviteToastProps) {
  const { incomingInvite, declineInvite, requestAutoJoin } = useRealtime();

  if (!incomingInvite) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,520px)]">
      <div className="neo-card p-3.5 bg-[#fef08a] shadow-[6px_6px_0px_#111827] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="p-2 rounded-xl bg-[#ef4444] text-white border-2 border-zinc-900 shrink-0 animate-bounce">
            <Bell className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-black uppercase text-zinc-900 truncate">
              {incomingInvite.fromDisplayName} mời bạn đấu Solo 1v1
            </div>
            <div className="text-[11px] font-bold text-zinc-700 font-mono">
              Phòng #{incomingInvite.roomCode} • {incomingInvite.format.replaceAll('_', ' ')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const code = incomingInvite.roomCode;
              requestAutoJoin(code);
              onAcceptAndNavigate(code);
            }}
            className="neo-btn bg-[#22c55e] text-zinc-950 px-3 py-1.5 text-xs inline-flex items-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" /> Vào phòng ngay
          </button>
          <button
            type="button"
            onClick={() => void declineInvite()}
            className="neo-btn bg-white text-zinc-900 px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
            title="Từ chối"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
