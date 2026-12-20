import { useCallback, useEffect, useRef, useState } from 'react';
import { playBeep } from '../lib/sound';
import type { SolvePenalty } from '../types/api';

export type DualPlayerPhase = 'IDLE' | 'INSPECTING' | 'HOLDING' | 'READY' | 'RUNNING' | 'DONE';

export interface DualPlayerTimerState {
  phase: DualPlayerPhase;
  elapsedMs: number;
  inspectionLeft: number;
  inspectionPenalty: SolvePenalty;
  rawMs: number | null;
  penalty: SolvePenalty;
}

interface InternalPlayerRefs {
  phase: DualPlayerPhase;
  startTime: number;
  lastStopTime: number;
  holdTimer: number | null;
  raf: number | null;
  inspectInterval: number | null;
  inspectStart: number;
  inspectionPenalty: SolvePenalty;
  beep8: boolean;
  beep12: boolean;
}

const HOLD_DELAY_MS = 300;
const POST_STOP_LOCK_MS = 350;

function createInitialState(): DualPlayerTimerState {
  return {
    phase: 'IDLE',
    elapsedMs: 0,
    inspectionLeft: 15,
    inspectionPenalty: 'OK',
    rawMs: null,
    penalty: 'OK',
  };
}

function createInitialRefs(): InternalPlayerRefs {
  return {
    phase: 'IDLE',
    startTime: 0,
    lastStopTime: 0,
    holdTimer: null,
    raf: null,
    inspectInterval: null,
    inspectStart: 0,
    inspectionPenalty: 'OK',
    beep8: false,
    beep12: false,
  };
}

interface UseDualWcaTimerOptions {
  enabled: boolean;
  turnBased?: boolean;
  p1KeyCode: string;
  p2KeyCode: string;
  inspectionEnabled: boolean;
  soundEnabled: boolean;
}

export function useDualWcaTimer({
  enabled,
  turnBased = false,
  p1KeyCode,
  p2KeyCode,
  inspectionEnabled,
  soundEnabled,
}: UseDualWcaTimerOptions) {
  const [p1, setP1] = useState<DualPlayerTimerState>(createInitialState);
  const [p2, setP2] = useState<DualPlayerTimerState>(createInitialState);

  const refs = useRef<{ p1: InternalPlayerRefs; p2: InternalPlayerRefs }>({
    p1: createInitialRefs(),
    p2: createInitialRefs(),
  });

  const optionsRef = useRef({ enabled, turnBased, p1KeyCode, p2KeyCode, inspectionEnabled, soundEnabled });
  optionsRef.current = { enabled, turnBased, p1KeyCode, p2KeyCode, inspectionEnabled, soundEnabled };

  const setPlayerState = useCallback(
    (who: 'p1' | 'p2', updater: (prev: DualPlayerTimerState) => DualPlayerTimerState) => {
      if (who === 'p1') setP1(updater);
      else setP2(updater);
    },
    []
  );

  const clearPlayerTimers = useCallback((who: 'p1' | 'p2') => {
    const r = refs.current[who];
    if (r.holdTimer !== null) {
      window.clearTimeout(r.holdTimer);
      r.holdTimer = null;
    }
    if (r.inspectInterval !== null) {
      window.clearInterval(r.inspectInterval);
      r.inspectInterval = null;
    }
    if (r.raf !== null) {
      cancelAnimationFrame(r.raf);
      r.raf = null;
    }
  }, []);

  const stopPlayer = useCallback(
    (who: 'p1' | 'p2') => {
      const r = refs.current[who];
      if (r.phase !== 'RUNNING') return;
      if (r.raf !== null) {
        cancelAnimationFrame(r.raf);
        r.raf = null;
      }
      const finalMs = Math.max(10, Math.round(performance.now() - r.startTime));
      const finalPenalty = r.inspectionPenalty;
      r.lastStopTime = performance.now();
      r.phase = 'DONE';
      if (optionsRef.current.soundEnabled) playBeep(520, 80, 1);
      setPlayerState(who, (prev) => ({
        ...prev,
        phase: 'DONE',
        elapsedMs: finalMs,
        rawMs: finalMs,
        penalty: finalPenalty,
      }));
    },
    [setPlayerState]
  );

  const startInspection = useCallback(
    (who: 'p1' | 'p2') => {
      const r = refs.current[who];
      if (r.inspectInterval !== null) {
        window.clearInterval(r.inspectInterval);
        r.inspectInterval = null;
      }
      r.inspectStart = performance.now();
      r.inspectionPenalty = 'OK';
      r.beep8 = false;
      r.beep12 = false;
      r.phase = 'INSPECTING';

      setPlayerState(who, (prev) => ({
        ...prev,
        phase: 'INSPECTING',
        inspectionLeft: 15,
        inspectionPenalty: 'OK',
      }));

      r.inspectInterval = window.setInterval(() => {
        const elapsedSec = (performance.now() - r.inspectStart) / 1000;
        const left = Math.ceil(15 - elapsedSec);

        if (optionsRef.current.soundEnabled && elapsedSec >= 8 && !r.beep8) {
          r.beep8 = true;
          playBeep(740, 100, 1);
        }
        if (optionsRef.current.soundEnabled && elapsedSec >= 12 && !r.beep12) {
          r.beep12 = true;
          playBeep(980, 100, 2);
        }

        if (elapsedSec > 17) {
          clearPlayerTimers(who);
          r.inspectionPenalty = 'DNF';
          r.lastStopTime = performance.now();
          r.phase = 'DONE';
          setPlayerState(who, (prev) => ({
            ...prev,
            phase: 'DONE',
            inspectionLeft: 0,
            inspectionPenalty: 'DNF',
            rawMs: 1,
            penalty: 'DNF',
          }));
        } else if (elapsedSec > 15) {
          r.inspectionPenalty = 'PLUS2';
          setPlayerState(who, (prev) => ({
            ...prev,
            inspectionLeft: left,
            inspectionPenalty: 'PLUS2',
          }));
        } else {
          setPlayerState(who, (prev) => ({
            ...prev,
            inspectionLeft: left,
          }));
        }
      }, 50);
    },
    [clearPlayerTimers, setPlayerState]
  );

  const startRunning = useCallback(
    (who: 'p1' | 'p2') => {
      const r = refs.current[who];
      if (r.inspectInterval !== null) {
        window.clearInterval(r.inspectInterval);
        r.inspectInterval = null;
      }
      r.startTime = performance.now();
      r.phase = 'RUNNING';
      setPlayerState(who, (prev) => ({
        ...prev,
        phase: 'RUNNING',
        elapsedMs: 0,
      }));

      const tick = () => {
        if (r.phase !== 'RUNNING') return;
        const ms = Math.round(performance.now() - r.startTime);
        setPlayerState(who, (prev) => ({ ...prev, elapsedMs: ms }));
        r.raf = requestAnimationFrame(tick);
      };
      r.raf = requestAnimationFrame(tick);
    },
    [setPlayerState]
  );

  const pressDown = useCallback(
    (who: 'p1' | 'p2') => {
      const opts = optionsRef.current;
      if (!opts.enabled) return;
      if (opts.turnBased && who === 'p2' && refs.current.p1.phase !== 'DONE') return;
      if (opts.turnBased && who === 'p2' && performance.now() - refs.current.p1.lastStopTime < POST_STOP_LOCK_MS) return;

      const r = refs.current[who];
      if (r.phase === 'DONE') return;

      if (r.phase === 'RUNNING') {
        stopPlayer(who);
        return;
      }

      if (performance.now() - r.lastStopTime < POST_STOP_LOCK_MS) return;

      if (r.phase === 'IDLE') {
        if (opts.inspectionEnabled) {
          startInspection(who);
          return;
        }
        r.inspectionPenalty = 'OK';
        r.phase = 'HOLDING';
        setPlayerState(who, (prev) => ({ ...prev, phase: 'HOLDING', inspectionPenalty: 'OK' }));
        if (r.holdTimer !== null) window.clearTimeout(r.holdTimer);
        r.holdTimer = window.setTimeout(() => {
          if (r.phase === 'HOLDING') {
            r.phase = 'READY';
            setPlayerState(who, (prev) => ({ ...prev, phase: 'READY' }));
          }
        }, HOLD_DELAY_MS);
      } else if (r.phase === 'INSPECTING') {
        r.phase = 'HOLDING';
        setPlayerState(who, (prev) => ({ ...prev, phase: 'HOLDING' }));
        if (r.holdTimer !== null) window.clearTimeout(r.holdTimer);
        r.holdTimer = window.setTimeout(() => {
          if (r.phase === 'HOLDING') {
            r.phase = 'READY';
            setPlayerState(who, (prev) => ({ ...prev, phase: 'READY' }));
          }
        }, HOLD_DELAY_MS);
      }
    },
    [setPlayerState, startInspection, stopPlayer]
  );

  const pressUp = useCallback(
    (who: 'p1' | 'p2') => {
      const opts = optionsRef.current;
      if (!opts.enabled) return;
      if (opts.turnBased && who === 'p2' && refs.current.p1.phase !== 'DONE') return;

      const r = refs.current[who];
      if (r.phase === 'HOLDING') {
        if (r.holdTimer !== null) {
          window.clearTimeout(r.holdTimer);
          r.holdTimer = null;
        }
        const nextPhase: DualPlayerPhase = r.inspectInterval !== null ? 'INSPECTING' : 'IDLE';
        r.phase = nextPhase;
        setPlayerState(who, (prev) => ({ ...prev, phase: nextPhase }));
      } else if (r.phase === 'READY') {
        if (r.holdTimer !== null) {
          window.clearTimeout(r.holdTimer);
          r.holdTimer = null;
        }
        startRunning(who);
      }
    },
    [setPlayerState, startRunning]
  );

  const setPlayerPenalty = useCallback(
    (who: 'p1' | 'p2', penalty: SolvePenalty) => {
      setPlayerState(who, (prev) => (prev.phase === 'DONE' ? { ...prev, penalty } : prev));
    },
    [setPlayerState]
  );

  const resetRound = useCallback(() => {
    clearPlayerTimers('p1');
    clearPlayerTimers('p2');
    refs.current.p1 = createInitialRefs();
    refs.current.p2 = createInitialRefs();
    setP1(createInitialState());
    setP2(createInitialState());
  }, [clearPlayerTimers]);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const opts = optionsRef.current;
      if (!opts.enabled || isTypingTarget(e.target)) return;

      if (opts.turnBased) {
        if (e.code === 'Space') {
          if (refs.current.p1.phase !== 'DONE') {
            e.preventDefault();
            if (!e.repeat) pressDown('p1');
          } else if (refs.current.p2.phase !== 'DONE') {
            e.preventDefault();
            if (!e.repeat) pressDown('p2');
          }
        }
        return;
      }

      if (e.code === opts.p1KeyCode) {
        e.preventDefault();
        if (!e.repeat) pressDown('p1');
      } else if (e.code === opts.p2KeyCode) {
        e.preventDefault();
        if (!e.repeat) pressDown('p2');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const opts = optionsRef.current;
      if (!opts.enabled || isTypingTarget(e.target)) return;

      if (opts.turnBased) {
        if (e.code === 'Space') {
          if (refs.current.p1.phase !== 'DONE') {
            e.preventDefault();
            pressUp('p1');
          } else if (refs.current.p2.phase !== 'DONE') {
            e.preventDefault();
            pressUp('p2');
          }
        }
        return;
      }

      if (e.code === opts.p1KeyCode) {
        e.preventDefault();
        pressUp('p1');
      } else if (e.code === opts.p2KeyCode) {
        e.preventDefault();
        pressUp('p2');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pressDown, pressUp]);

  useEffect(() => {
    return () => {
      clearPlayerTimers('p1');
      clearPlayerTimers('p2');
    };
  }, [clearPlayerTimers]);

  return {
    p1,
    p2,
    pressDown,
    pressUp,
    setPlayerPenalty,
    resetRound,
  };
}
