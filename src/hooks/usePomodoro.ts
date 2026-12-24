import { useCallback, useEffect, useRef, useState } from 'react';

export type PomodoroPhase = 'focus' | 'break';

interface PersistedState {
  phase: PomodoroPhase;
  focusMinutes: number;
  breakMinutes: number;
  isRunning: boolean;
  endTimestamp: number | null;
  remainingMs: number;
  completedSessions: number;
}

const STORAGE_KEY = 'flipfocus:pomodoro:v1';

const DEFAULT_FOCUS_MIN = 25;
const DEFAULT_BREAK_MIN = 5;

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const focusMinutes = parsed.focusMinutes ?? DEFAULT_FOCUS_MIN;
      const breakMinutes = parsed.breakMinutes ?? DEFAULT_BREAK_MIN;
      const phase: PomodoroPhase = parsed.phase === 'break' ? 'break' : 'focus';
      const endTimestamp = parsed.endTimestamp ?? null;
      const remainingMs =
        typeof parsed.remainingMs === 'number'
          ? parsed.remainingMs
          : (phase === 'focus' ? focusMinutes : breakMinutes) * 60_000;

      // If timer was running across reload and hasn't expired, resume accurately
      if (parsed.isRunning && endTimestamp && endTimestamp > Date.now()) {
        return {
          phase,
          focusMinutes,
          breakMinutes,
          isRunning: true,
          endTimestamp,
          remainingMs: endTimestamp - Date.now(),
          completedSessions: parsed.completedSessions ?? 0,
        };
      }

      return {
        phase,
        focusMinutes,
        breakMinutes,
        isRunning: false,
        endTimestamp: null,
        remainingMs: Math.max(0, remainingMs),
        completedSessions: parsed.completedSessions ?? 0,
      };
    }
  } catch {
    // Ignore storage errors (private mode, quota, etc.)
  }

  return {
    phase: 'focus',
    focusMinutes: DEFAULT_FOCUS_MIN,
    breakMinutes: DEFAULT_BREAK_MIN,
    isRunning: false,
    endTimestamp: null,
    remainingMs: DEFAULT_FOCUS_MIN * 60_000,
    completedSessions: 0,
  };
}

export function usePomodoro(onComplete?: (finishedPhase: PomodoroPhase) => void) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Persist to localStorage whenever core fields change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  // Drift-free ticker based on endTimestamp
  useEffect(() => {
    if (!state.isRunning || !state.endTimestamp) return;

    const intervalId = window.setInterval(() => {
      const remaining = (state.endTimestamp ?? 0) - Date.now();
      if (remaining <= 0) {
        const finished = state.phase;
        const nextPhase: PomodoroPhase = finished === 'focus' ? 'break' : 'focus';
        const nextDurationMs =
          (nextPhase === 'focus' ? state.focusMinutes : state.breakMinutes) * 60_000;

        setState((prev) => ({
          ...prev,
          phase: nextPhase,
          isRunning: false,
          endTimestamp: null,
          remainingMs: nextDurationMs,
          completedSessions:
            finished === 'focus' ? prev.completedSessions + 1 : prev.completedSessions,
        }));

        onCompleteRef.current?.(finished);
      } else {
        setState((prev) => ({ ...prev, remainingMs: remaining }));
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [state.isRunning, state.endTimestamp, state.phase, state.focusMinutes, state.breakMinutes]);

  const start = useCallback(() => {
    setState((prev) => {
      if (prev.isRunning) return prev;
      const duration =
        prev.remainingMs > 0
          ? prev.remainingMs
          : (prev.phase === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60_000;
      return {
        ...prev,
        isRunning: true,
        remainingMs: duration,
        endTimestamp: Date.now() + duration,
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.isRunning || !prev.endTimestamp) return prev;
      return {
        ...prev,
        isRunning: false,
        endTimestamp: null,
        remainingMs: Math.max(0, prev.endTimestamp - Date.now()),
      };
    });
  }, []);

  const toggle = useCallback(() => {
    setState((prev) => {
      if (prev.isRunning && prev.endTimestamp) {
        return {
          ...prev,
          isRunning: false,
          endTimestamp: null,
          remainingMs: Math.max(0, prev.endTimestamp - Date.now()),
        };
      }
      const duration =
        prev.remainingMs > 0
          ? prev.remainingMs
          : (prev.phase === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60_000;
      return {
        ...prev,
        isRunning: true,
        remainingMs: duration,
        endTimestamp: Date.now() + duration,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isRunning: false,
      endTimestamp: null,
      remainingMs: (prev.phase === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60_000,
    }));
  }, []);

  const setPreset = useCallback((focusMinutes: number, breakMinutes: number) => {
    setState((prev) => ({
      ...prev,
      phase: 'focus',
      focusMinutes,
      breakMinutes,
      isRunning: false,
      endTimestamp: null,
      remainingMs: focusMinutes * 60_000,
    }));
  }, []);

  const switchPhase = useCallback((phase: PomodoroPhase) => {
    setState((prev) => ({
      ...prev,
      phase,
      isRunning: false,
      endTimestamp: null,
      remainingMs: (phase === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60_000,
    }));
  }, []);

  const totalSeconds = Math.ceil(state.remainingMs / 1000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return {
    phase: state.phase,
    focusMinutes: state.focusMinutes,
    breakMinutes: state.breakMinutes,
    isRunning: state.isRunning,
    minutes,
    seconds,
    completedSessions: state.completedSessions,
    start,
    pause,
    toggle,
    reset,
    setPreset,
    switchPhase,
  };
}
