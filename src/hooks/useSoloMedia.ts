import { useCallback, useEffect, useRef, useState } from 'react';
import type * as signalR from '@microsoft/signalr';

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function buildRtcConfig(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [...DEFAULT_STUN_SERVERS];

  // Option 1: Full JSON array via VITE_ICE_SERVERS_JSON (e.g. Cloudflare Calls / Metered)
  const rawJson = import.meta.env.VITE_ICE_SERVERS_JSON as string | undefined;
  if (rawJson?.trim()) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        iceServers.push(...(parsed as RTCIceServer[]));
      }
    } catch {
      // ignore invalid JSON and fall back to STUN + simple TURN vars
    }
  }

  // Option 2: Simple comma-separated TURN URLs + credentials
  const turnUrlsRaw = import.meta.env.VITE_TURN_URLS as string | undefined;
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();
  if (turnUrlsRaw?.trim()) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
  };
}

interface UseSoloMediaOptions {
  connection: signalR.HubConnection | null;
  roomCode: string | null;
  hasOpponent: boolean;
  isInitiator: boolean; // Player 1 = true (impolite), Player 2 = false (polite)
}

export interface SoloMediaState {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  camEnabled: boolean;
  micEnabled: boolean;
  remoteCamEnabled: boolean;
  remoteMicEnabled: boolean;
  speakerMuted: boolean;
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  connectionState: RTCPeerConnectionState | 'idle';
  mediaError: string | null;
  hasMultipleCameras: boolean;
  toggleCam: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleSpeaker: () => void;
  switchCamera: () => Promise<void>;
  stopAllMedia: () => void;
}

function attachVoiceActivityDetector(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void
): () => void {
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    onSpeakingChange(false);
    return () => {};
  }

  let closed = false;
  let rafId = 0;
  let ctx: AudioContext | null = null;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    let lastSpeaking = false;
    let silenceFrames = 0;

    const tick = () => {
      if (closed) return;
      if (!audioTracks[0].enabled || audioTracks[0].readyState !== 'live') {
        if (lastSpeaking) {
          lastSpeaking = false;
          onSpeakingChange(false);
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length;

      if (avg > 16) {
        silenceFrames = 0;
        if (!lastSpeaking) {
          lastSpeaking = true;
          onSpeakingChange(true);
        }
      } else {
        silenceFrames++;
        if (lastSpeaking && silenceFrames > 14) {
          lastSpeaking = false;
          onSpeakingChange(false);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  } catch {
    onSpeakingChange(false);
  }

  return () => {
    closed = true;
    cancelAnimationFrame(rafId);
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
    onSpeakingChange(false);
  };
}

export function useSoloMedia({
  connection,
  roomCode,
  hasOpponent,
  isInitiator,
}: UseSoloMediaOptions): SoloMediaState {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [camEnabled, setCamEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [remoteCamEnabled, setRemoteCamEnabled] = useState(false);
  const [remoteMicEnabled, setRemoteMicEnabled] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [remoteSpeaking, setRemoteSpeaking] = useState(false);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState | 'idle'>('idle');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const videoDeviceIndexRef = useRef(0);
  const camEnabledRef = useRef(false);
  const micEnabledRef = useRef(false);

  camEnabledRef.current = camEnabled;
  micEnabledRef.current = micEnabled;

  const isPolite = !isInitiator;

  const sendSignal = useCallback(
    async (type: string, payload: unknown) => {
      if (!connection || !roomCode) return;
      try {
        await connection.invoke('SendWebRtcSignal', roomCode, type, JSON.stringify(payload));
      } catch {
        // ignore transient signal error
      }
    },
    [connection, roomCode]
  );

  const broadcastMediaState = useCallback(
    async (cam: boolean, mic: boolean) => {
      if (!connection || !roomCode) return;
      try {
        await connection.invoke('UpdateMediaState', roomCode, cam, mic);
      } catch {
        // ignore
      }
    },
    [connection, roomCode]
  );

  const refreshCameraCount = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setHasMultipleCameras(videoInputs.length > 1);
    } catch {
      setHasMultipleCameras(false);
    }
  }, []);

  const ensurePeerConnection = useCallback(() => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection(buildRtcConfig());
    const remote = new MediaStream();
    remoteStreamRef.current = remote;
    setRemoteStream(remote);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendSignal('ice-candidate', event.candidate.toJSON());
      }
    };

    pc.ontrack = (event) => {
      const incomingStream = event.streams[0];
      if (incomingStream) {
        incomingStream.getTracks().forEach((track) => {
          if (!remote.getTracks().some((t) => t.id === track.id)) {
            remote.addTrack(track);
          }
        });
      } else if (!remote.getTracks().some((t) => t.id === event.track.id)) {
        remote.addTrack(event.track);
      }
      // Clone reference so React video elements re-bind if needed
      setRemoteStream(new MediaStream(remote.getTracks()));
    };

    pc.onnegotiationneeded = async () => {
      if (!hasOpponent) return;
      try {
        makingOfferRef.current = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          await sendSignal('description', pc.localDescription);
        }
      } catch {
        // ignore race
      } finally {
        makingOfferRef.current = false;
      }
    };

    pc.onconnectionstatechange = () => {
      setConnectionState(pc.connectionState);
    };

    // Attach any already-acquired local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pcRef.current = pc;
    return pc;
  }, [hasOpponent, sendSignal]);

  const stopAllMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onnegotiationneeded = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setCamEnabled(false);
    setMicEnabled(false);
    setRemoteCamEnabled(false);
    setRemoteMicEnabled(false);
    setLocalSpeaking(false);
    setRemoteSpeaking(false);
    setConnectionState('idle');
    setMediaError(null);
  }, []);

  // Voice Activity Detection for local & remote streams
  useEffect(() => {
    if (!localStream || !micEnabled) {
      setLocalSpeaking(false);
      return;
    }
    return attachVoiceActivityDetector(localStream, setLocalSpeaking);
  }, [localStream, micEnabled]);

  useEffect(() => {
    if (!remoteStream || !remoteMicEnabled) {
      setRemoteSpeaking(false);
      return;
    }
    return attachVoiceActivityDetector(remoteStream, setRemoteSpeaking);
  }, [remoteStream, remoteMicEnabled]);

  // Reset media when leaving room
  useEffect(() => {
    if (!roomCode) {
      stopAllMedia();
    }
  }, [roomCode, stopAllMedia]);

  // Reset peer state when opponent leaves
  useEffect(() => {
    if (!hasOpponent && pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
      remoteStreamRef.current = null;
      pendingIceRef.current = [];
      setRemoteStream(null);
      setRemoteCamEnabled(false);
      setRemoteMicEnabled(false);
      setConnectionState('idle');
    } else if (hasOpponent && roomCode) {
      // Announce current media state to newly joined opponent and trigger negotiation if tracks exist
      void broadcastMediaState(camEnabledRef.current, micEnabledRef.current);
      if (localStreamRef.current && localStreamRef.current.getTracks().length > 0) {
        const pc = ensurePeerConnection();
        if (isInitiator && pc.signalingState === 'stable') {
          void (async () => {
            try {
              makingOfferRef.current = true;
              await pc.setLocalDescription();
              if (pc.localDescription) {
                await sendSignal('description', pc.localDescription);
              }
            } catch {
              // ignore
            } finally {
              makingOfferRef.current = false;
            }
          })();
        }
      }
    }
  }, [hasOpponent, roomCode, isInitiator, broadcastMediaState, ensurePeerConnection, sendSignal]);

  // SignalR listeners for WebRTC signaling and media state
  useEffect(() => {
    if (!connection || !roomCode) return;

    const onSignal = async (_fromUserId: string, type: string, rawPayload: string) => {
      try {
        const payload = JSON.parse(rawPayload);
        const pc = ensurePeerConnection();

        if (type === 'description') {
          const description = payload as RTCSessionDescriptionInit;
          const offerCollision =
            description.type === 'offer' &&
            (makingOfferRef.current || pc.signalingState !== 'stable');

          ignoreOfferRef.current = !isPolite && offerCollision;
          if (ignoreOfferRef.current) return;

          await pc.setRemoteDescription(description);

          // Flush queued ICE candidates
          while (pendingIceRef.current.length > 0) {
            const candidate = pendingIceRef.current.shift();
            if (candidate) {
              await pc.addIceCandidate(candidate).catch(() => {});
            }
          }

          if (description.type === 'offer') {
            await pc.setLocalDescription();
            if (pc.localDescription) {
              await sendSignal('description', pc.localDescription);
            }
          }
        } else if (type === 'ice-candidate') {
          if (ignoreOfferRef.current) return;
          const candidate = payload as RTCIceCandidateInit;
          if (pc.remoteDescription) {
            await pc.addIceCandidate(candidate).catch(() => {});
          } else {
            pendingIceRef.current.push(candidate);
          }
        }
      } catch {
        // ignore malformed or stale signal
      }
    };

    const onPeerMediaState = (_fromUserId: string, peerCam: boolean, peerMic: boolean) => {
      setRemoteCamEnabled(peerCam);
      setRemoteMicEnabled(peerMic);
    };

    connection.on('WebRtcSignal', onSignal);
    connection.on('PeerMediaStateUpdated', onPeerMediaState);

    return () => {
      connection.off('WebRtcSignal', onSignal);
      connection.off('PeerMediaStateUpdated', onPeerMediaState);
    };
  }, [connection, roomCode, isPolite, ensurePeerConnection, sendSignal]);

  // Cleanup on unmount
  useEffect(() => stopAllMedia, [stopAllMedia]);

  const syncTrackToPeer = useCallback(
    (track: MediaStreamTrack, stream: MediaStream) => {
      if (!hasOpponent) return;
      const pc = ensurePeerConnection();
      const existingSender = pc.getSenders().find((s) => s.track?.kind === track.kind);
      if (existingSender) {
        void existingSender.replaceTrack(track);
      } else {
        pc.addTrack(track, stream);
      }
    },
    [hasOpponent, ensurePeerConnection]
  );

  const toggleCam = useCallback(async () => {
    setMediaError(null);
    const existingStream = localStreamRef.current;
    const existingVideo = existingStream?.getVideoTracks()[0];

    if (camEnabled && existingVideo) {
      existingVideo.enabled = false;
      setCamEnabled(false);
      await broadcastMediaState(false, micEnabledRef.current);
      return;
    }

    if (existingVideo && existingVideo.readyState === 'live') {
      existingVideo.enabled = true;
      setCamEnabled(true);
      await broadcastMediaState(true, micEnabledRef.current);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Trình duyệt không hỗ trợ Camera (cần HTTPS hoặc localhost).');
        return;
      }
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
        audio: false,
      });
      const videoTrack = videoStream.getVideoTracks()[0];
      if (!videoTrack) return;

      const stream = existingStream ?? new MediaStream();
      stream.addTrack(videoTrack);
      localStreamRef.current = stream;
      setLocalStream(new MediaStream(stream.getTracks()));
      setCamEnabled(true);
      await refreshCameraCount();
      syncTrackToPeer(videoTrack, stream);
      await broadcastMediaState(true, micEnabledRef.current);
    } catch {
      setMediaError('Không thể bật Camera. Hãy cấp quyền truy cập Camera cho trình duyệt.');
    }
  }, [camEnabled, broadcastMediaState, refreshCameraCount, syncTrackToPeer]);

  const toggleMic = useCallback(async () => {
    setMediaError(null);
    const existingStream = localStreamRef.current;
    const existingAudio = existingStream?.getAudioTracks()[0];

    if (micEnabled && existingAudio) {
      existingAudio.enabled = false;
      setMicEnabled(false);
      await broadcastMediaState(camEnabledRef.current, false);
      return;
    }

    if (existingAudio && existingAudio.readyState === 'live') {
      existingAudio.enabled = true;
      setMicEnabled(true);
      await broadcastMediaState(camEnabledRef.current, true);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Trình duyệt không hỗ trợ Micro (cần HTTPS hoặc localhost).');
        return;
      }
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      const audioTrack = audioStream.getAudioTracks()[0];
      if (!audioTrack) return;

      const stream = existingStream ?? new MediaStream();
      stream.addTrack(audioTrack);
      localStreamRef.current = stream;
      setLocalStream(new MediaStream(stream.getTracks()));
      setMicEnabled(true);
      syncTrackToPeer(audioTrack, stream);
      await broadcastMediaState(camEnabledRef.current, true);
    } catch {
      setMediaError('Không thể bật Micro. Hãy cấp quyền truy cập Micro cho trình duyệt.');
    }
  }, [micEnabled, broadcastMediaState, syncTrackToPeer]);

  const switchCamera = useCallback(async () => {
    if (!camEnabledRef.current || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      if (videoInputs.length < 2) return;

      videoDeviceIndexRef.current = (videoDeviceIndexRef.current + 1) % videoInputs.length;
      const nextDevice = videoInputs[videoDeviceIndexRef.current];

      const newVideoStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDevice.deviceId }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      const newTrack = newVideoStream.getVideoTracks()[0];
      if (!newTrack) return;

      const stream = localStreamRef.current ?? new MediaStream();
      stream.getVideoTracks().forEach((oldTrack) => {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      });
      stream.addTrack(newTrack);
      localStreamRef.current = stream;
      setLocalStream(new MediaStream(stream.getTracks()));

      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newTrack);
        } else {
          pcRef.current.addTrack(newTrack, stream);
        }
      }
    } catch {
      setMediaError('Không thể chuyển đổi Camera.');
    }
  }, []);

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((prev) => !prev);
  }, []);

  return {
    localStream,
    remoteStream,
    camEnabled,
    micEnabled,
    remoteCamEnabled,
    remoteMicEnabled,
    speakerMuted,
    localSpeaking,
    remoteSpeaking,
    connectionState,
    mediaError,
    hasMultipleCameras,
    toggleCam,
    toggleMic,
    toggleSpeaker,
    switchCamera,
    stopAllMedia,
  };
}
