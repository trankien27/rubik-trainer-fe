import { useEffect, useRef, useState } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  SwitchCamera,
  ArrowLeftRight,
} from 'lucide-react';
import type { SoloMediaState } from '../hooks/useSoloMedia';

interface SoloVideoSpotlightProps {
  media: SoloMediaState;
  myName: string;
  opponentName: string | null;
  myStatusLabel?: string;
  opponentStatusLabel?: string;
}

function StreamVideo({
  stream,
  muted,
  mirror,
  visible,
}: {
  stream: MediaStream | null;
  muted: boolean;
  mirror?: boolean;
  visible: boolean;
}) {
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

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full object-cover ${mirror ? '-scale-x-100' : ''} ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    />
  );
}

function VoiceWave({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <span className="inline-flex items-end gap-[2px] h-3" aria-label="Đang nói">
      <span className="w-[2.5px] h-2 bg-[#22c55e] rounded-full animate-pulse" />
      <span className="w-[2.5px] h-3 bg-[#22c55e] rounded-full animate-bounce" />
      <span className="w-[2.5px] h-1.5 bg-[#22c55e] rounded-full animate-pulse" />
    </span>
  );
}

export function SoloVideoSpotlight({
  media,
  myName,
  opponentName,
  myStatusLabel,
  opponentStatusLabel,
}: SoloVideoSpotlightProps) {
  const [swapped, setSwapped] = useState(false);

  const oppInitial = (opponentName?.trim()[0] ?? '?').toUpperCase();
  const myInitial = (myName.trim()[0] ?? 'B').toUpperCase();

  // Hidden audio element ensures opponent audio keeps playing even when swapped or video hidden
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    if (el.srcObject !== media.remoteStream) {
      el.srcObject = media.remoteStream;
    }
    el.muted = media.speakerMuted;
    if (media.remoteStream) {
      void el.play().catch(() => {});
    }
  }, [media.remoteStream, media.speakerMuted]);

  const spotlightIsMe = swapped;
  const spotlightName = spotlightIsMe ? `BẠN (${myName})` : opponentName ? `ĐỐI THỦ: ${opponentName}` : 'ĐANG CHỜ ĐỐI THỦ';
  const spotlightCamOn = spotlightIsMe ? media.camEnabled : media.remoteCamEnabled;
  const spotlightMicOn = spotlightIsMe ? media.micEnabled : media.remoteMicEnabled;
  const spotlightSpeaking = spotlightIsMe ? media.localSpeaking : media.remoteSpeaking;
  const spotlightStream = spotlightIsMe ? media.localStream : media.remoteStream;
  const spotlightInitial = spotlightIsMe ? myInitial : oppInitial;
  const spotlightStatus = spotlightIsMe ? myStatusLabel : opponentStatusLabel;

  const pipIsMe = !swapped;
  const pipLabel = pipIsMe ? 'Bạn' : opponentName ?? 'Đối thủ';
  const pipCamOn = pipIsMe ? media.camEnabled : media.remoteCamEnabled;
  const pipMicOn = pipIsMe ? media.micEnabled : media.remoteMicEnabled;
  const pipSpeaking = pipIsMe ? media.localSpeaking : media.remoteSpeaking;
  const pipStream = pipIsMe ? media.localStream : media.remoteStream;
  const pipInitial = pipIsMe ? myInitial : oppInitial;

  return (
    <div className="flex flex-col gap-2.5 h-full">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {media.mediaError && (
        <div className="neo-card-sm px-3 py-2 bg-[#fee2e2] text-[11px] font-bold text-[#991b1b]">
          {media.mediaError}
        </div>
      )}

      {/* Spotlight Main Video Frame */}
      <div
        className={`relative rounded-2xl border-[2.5px] overflow-hidden bg-zinc-900 text-white min-h-[260px] sm:min-h-[300px] lg:flex-1 shadow-[5px_5px_0px_#111827] transition-all ${
          spotlightSpeaking
            ? 'border-[#22c55e] ring-2 ring-[#22c55e]'
            : 'border-zinc-900'
        }`}
      >
        {/* Background gradient when cam off */}
        <div
          className={`absolute inset-0 ${
            spotlightIsMe
              ? 'bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-950'
              : 'bg-gradient-to-br from-zinc-800 via-zinc-900 to-stone-950'
          }`}
        />

        {/* Video feed */}
        <div className="absolute inset-0">
          <StreamVideo
            stream={spotlightStream}
            muted={true}
            mirror={spotlightIsMe}
            visible={spotlightCamOn && Boolean(spotlightStream)}
          />
        </div>

        {/* Fallback avatar when camera is off */}
        {!spotlightCamOn && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center select-none">
            <div
              className={`w-16 h-16 rounded-full border-2 border-white flex items-center justify-center text-2xl font-black mb-2 ${
                spotlightIsMe ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
              }`}
            >
              {spotlightInitial}
            </div>
            <div className="text-xs font-extrabold text-zinc-300">
              {!spotlightIsMe && !opponentName
                ? 'Đang chờ đối thủ vào phòng...'
                : spotlightIsMe
                  ? 'Camera của bạn đang tắt'
                  : 'Đối thủ đang tắt Camera'}
            </div>
            {!spotlightIsMe && opponentName && (
              <div className="text-[11px] font-semibold text-zinc-400 mt-0.5">
                {spotlightMicOn ? 'Micro đối thủ đang bật' : 'Micro đối thủ đang tắt'}
              </div>
            )}
          </div>
        )}

        {/* Top-left name & live badge */}
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-white/20 text-[11px] font-black max-w-[70%]">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              spotlightCamOn || spotlightMicOn ? 'bg-[#ef4444]' : 'bg-zinc-500'
            }`}
          />
          <span className="truncate">{spotlightName}</span>
          <VoiceWave active={spotlightSpeaking} />
          {!spotlightMicOn && <MicOff className="w-3 h-3 text-red-400 shrink-0" />}
        </div>

        {/* Top-right status pill */}
        {spotlightStatus && (
          <div className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md bg-white/95 text-zinc-900 border-2 border-zinc-900 text-[10px] font-black">
            {spotlightStatus}
          </div>
        )}

        {/* Self / Peer PiP in bottom-right corner */}
        <button
          type="button"
          onClick={() => setSwapped((prev) => !prev)}
          title="Nhấn để đổi khung hình lớn / nhỏ"
          className={`absolute bottom-2.5 right-2.5 z-20 w-[118px] h-[82px] sm:w-[132px] sm:h-[90px] rounded-xl border-2 overflow-hidden bg-zinc-900 text-white shadow-[3px_3px_0px_#111827] cursor-pointer transition-transform hover:scale-[1.03] ${
            pipSpeaking ? 'border-[#22c55e] ring-2 ring-[#22c55e]' : 'border-white/80'
          }`}
        >
          <StreamVideo
            stream={pipStream}
            muted={true}
            mirror={pipIsMe}
            visible={pipCamOn && Boolean(pipStream)}
          />
          {!pipCamOn && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-800">
              <div
                className={`w-8 h-8 rounded-full border border-white flex items-center justify-center text-xs font-black ${
                  pipIsMe ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                }`}
              >
                {pipInitial}
              </div>
              <span className="text-[9px] font-bold text-zinc-400 mt-0.5">Tắt cam</span>
            </div>
          )}
          <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-zinc-950/80 text-[9px] font-black flex items-center gap-1">
            <span className="truncate max-w-[68px]">{pipLabel}</span>
            {!pipMicOn && <MicOff className="w-2.5 h-2.5 text-red-400" />}
          </div>
        </button>

        {/* Bottom-left connection indicator */}
        {media.connectionState === 'connected' && (
          <div className="absolute bottom-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-zinc-950/75 text-[#4ade80] text-[10px] font-mono font-bold border border-white/15">
            ● P2P LIVE
          </div>
        )}
      </div>

      {/* Media Control Dock (Mẫu 03) */}
      <div className="rounded-xl border-[2.5px] border-zinc-900 bg-zinc-900 text-white p-2 flex flex-wrap items-center justify-center gap-2 shadow-[4px_4px_0px_#111827]">
        <button
          type="button"
          onClick={() => void media.toggleMic()}
          className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            media.micEnabled
              ? 'bg-[#22c55e] text-zinc-950'
              : 'bg-[#ef4444] text-white'
          }`}
        >
          {media.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          {media.micEnabled ? 'Mic Bật' : 'Mic Tắt'}
        </button>

        <button
          type="button"
          onClick={() => void media.toggleCam()}
          className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            media.camEnabled
              ? 'bg-[#22c55e] text-zinc-950'
              : 'bg-[#ef4444] text-white'
          }`}
        >
          {media.camEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
          {media.camEnabled ? 'Cam Bật' : 'Cam Tắt'}
        </button>

        <button
          type="button"
          onClick={media.toggleSpeaker}
          className={`px-3 py-1.5 rounded-lg border-2 border-zinc-900 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            media.speakerMuted
              ? 'bg-zinc-700 text-zinc-300'
              : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title={media.speakerMuted ? 'Bật tiếng đối thủ' : 'Tắt tiếng đối thủ'}
        >
          {media.speakerMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          {media.speakerMuted ? 'Đã tắt loa' : 'Loa'}
        </button>

        {media.hasMultipleCameras && media.camEnabled ? (
          <button
            type="button"
            onClick={() => void media.switchCamera()}
            className="px-3 py-1.5 rounded-lg border-2 border-zinc-900 bg-[#facc15] text-zinc-950 text-xs font-black flex items-center gap-1.5 cursor-pointer hover:brightness-95"
            title="Đổi camera trước / sau"
          >
            <SwitchCamera className="w-3.5 h-3.5" />
            Đổi cam
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSwapped((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg border-2 border-zinc-900 bg-[#facc15] text-zinc-950 text-xs font-black flex items-center gap-1.5 cursor-pointer hover:brightness-95"
            title="Hoán đổi khung hình lớn / nhỏ"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Đổi góc
          </button>
        )}
      </div>
    </div>
  );
}
