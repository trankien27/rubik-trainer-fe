import { useCallback, useEffect, useRef, useState } from 'react';
import { playBeep } from '../lib/sound';
import type { SolvePenalty } from '../types/api';

export type TimerPhase = 'IDLE' | 'INSPECTING' | 'HOLDING' | 'READY' | 'RUNNING';

interface UseWcaTimerOptions {
  inspectionEnabled: boolean;
  soundEnabled: boolean;
  disabled?: boolean;
  onPhaseChange?: (phase: TimerPhase) => void;
  onFinish: (rawMs: number, penalty: SolvePenalty) => void;
}

const HOLD_DELAY_MS = 300;
const POST_STOP_LOCK_MS = 400;

export function useWcaTimer({
  inspectionEnabled,
  soundEnabled,
  disabled = false,
  onPhaseChange,
  onFinish,
}: UseWcaTimerOptions) {
  const [phase, setPhase] = useState<TimerPhase>('IDLE');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [inspectionLeft, setInspectionLeft] = useState<number>(15);
  const [inspectionPenalty, setInspectionPenalty] = useState<SolvePenalty>('OK');

  const phaseRef = useRef<TimerPhase>('IDLE');
  const startTimeRef = useRef<number>(0);
  const lastStopTimeRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const inspectIntervalRef = useRef<number | null>(null);
  const inspectStartRef = useRef<number>(0);
  const inspectionPenaltyRef = useRef<SolvePenalty>('OK');
  const beep8Ref = useRef(false);
  const beep12Ref = useRef(false);

  const updatePhase = useCallback(
    (next: TimerPhase) => {
      phaseRef.current = next;
      setPhase(next);
      onPhaseChange?.(next);
    },
    [onPhaseChange]
  );

  const clearInspection = useCallback(() => {
    if (inspectIntervalRef.current !== null) {
      window.clearInterval(inspectIntervalRef.current);
      inspectIntervalRef.current = null;
    }
  }, []);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const startInspection = useCallback(() => {
    clearInspection();
    inspectStartRef.current = performance.now();
    inspectionPenaltyRef.current = 'OK';
    setInspectionPenalty('OK');
    setInspectionLeft(15);
    beep8Ref.current = false;
    beep12Ref.current = false;
    updatePhase('INSPECTING');

    inspectIntervalRef.current = window.setInterval(() => {
      const elapsedSec = (performance.now() - inspectStartRef.current) / 1000;
      const left = Math.ceil(15 - elapsedSec);
      setInspectionLeft(left);

      if (soundEnabled && elapsedSec >= 8 && !beep8Ref.current) {
        beep8Ref.current = true;
        playBeep(740, 110, 1);
      }
      if (soundEnabled && elapsedSec >= 12 && !beep12Ref.current) {
        beep12Ref.current = true;
        playBeep(980, 110, 2);
      }

      if (elapsedSec > 17) {
        clearInspection();
        clearHold();
        inspectionPenaltyRef.current = 'DNF';
        setInspectionPenalty('DNF');
        lastStopTimeRef.current = performance.now();
        updatePhase('IDLE');
        onFinish(1, 'DNF');
      } else if (elapsedSec > 15) {
        inspectionPenaltyRef.current = 'PLUS2';
        setInspectionPenalty('PLUS2');
      }
    }, 50);
  }, [clearHold, clearInspection, onFinish, soundEnabled, updatePhase]);

  const stopTimer = useCallback(() => {
    if (phaseRef.current !== 'RUNNING') return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const finalMs = Math.max(10, Math.round(performance.now() - startTimeRef.current));
    setElapsedMs(finalMs);
    lastStopTimeRef.current = performance.now();
    if (soundEnabled) playBeep(520, 80, 1);
    updatePhase('IDLE');
    onFinish(finalMs, inspectionPenaltyRef.current);
    inspectionPenaltyRef.current = 'OK';
    setInspectionPenalty('OK');
  }, [onFinish, soundEnabled, updatePhase]);

  const startRunning = useCallback(() => {
    clearInspection();
    startTimeRef.current = performance.now();
    setElapsedMs(0);
    updatePhase('RUNNING');

    const tick = () => {
      if (phaseRef.current !== 'RUNNING') return;
      setElapsedMs(Math.round(performance.now() - startTimeRef.current));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [clearInspection, updatePhase]);

  const handlePressDown = useCallback(() => {
    if (disabled) return;
    const now = performance.now();

    if (phaseRef.current === 'RUNNING') {
      stopTimer();
      return;
    }

    if (now - lastStopTimeRef.current < POST_STOP_LOCK_MS) return;

    if (phaseRef.current === 'IDLE') {
      if (inspectionEnabled) {
        // First tap starts inspection; we don't start holding until next press
        startInspection();
        return;
      }
      inspectionPenaltyRef.current = 'OK';
      setInspectionPenalty('OK');
      updatePhase('HOLDING');
      clearHold();
      holdTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'HOLDING') {
          updatePhase('READY');
        }
      }, HOLD_DELAY_MS);
    } else if (phaseRef.current === 'INSPECTING') {
      updatePhase('HOLDING');
      clearHold();
      holdTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'HOLDING') {
          updatePhase('READY');
        }
      }, HOLD_DELAY_MS);
    }
  }, [clearHold, disabled, inspectionEnabled, startInspection, stopTimer, updatePhase]);

  const handlePressUp = useCallback(() => {
    if (disabled) return;

    if (phaseRef.current === 'HOLDING') {
      clearHold();
      // If inspection was running, go back to INSPECTING; otherwise IDLE
      if (inspectIntervalRef.current !== null) {
        updatePhase('INSPECTING');
      } else {
        updatePhase('IDLE');
      }
    } else if (phaseRef.current === 'READY') {
      clearHold();
      startRunning();
    }
  }, [clearHold, disabled, startRunning, updatePhase]);

  const cancelAll = useCallback(() => {
    clearHold();
    clearInspection();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    inspectionPenaltyRef.current = 'OK';
    setInspectionPenalty('OK');
    updatePhase('IDLE');
  }, [clearHold, clearInspection, updatePhase]);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled || isTypingTarget(e.target)) return;

      if (e.code === 'Escape' && phaseRef.current !== 'IDLE') {
        e.preventDefault();
        cancelAll();
        return;
      }

      if (phaseRef.current === 'RUNNING') {
        e.preventDefault();
        stopTimer();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) handlePressDown();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (disabled || isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handlePressUp();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cancelAll, disabled, handlePressDown, handlePressUp, stopTimer]);

  useEffect(() => {
    return () => {
      clearHold();
      clearInspection();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [clearHold, clearInspection]);

  return {
    phase,
    elapsedMs,
    inspectionLeft,
    inspectionPenalty,
    handlePressDown,
    handlePressUp,
    cancelAll,
    setElapsedMs,
  };
}
