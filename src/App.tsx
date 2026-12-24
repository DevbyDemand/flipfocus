import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CatMascot } from './components/CatMascot';
import { FlipClock } from './components/FlipClock';
import { PresenceBar } from './components/PresenceBar';
import { useClock } from './hooks/useClock';
import { usePomodoro, type PomodoroPhase } from './hooks/usePomodoro';
import { usePresence } from './hooks/usePresence';
import { ambientAudio } from './lib/ambientAudio';

type DisplayMode = 'clock' | 'pomodoro';
type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'flipfocus-theme';
const RAIN_STORAGE_KEY = 'flipfocus-rain';

function getInitialRain(): boolean {
  try {
    return window.localStorage.getItem(RAIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

export default function App() {
  const [mode, setMode] = useState<DisplayMode>('clock');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [isZen, setIsZen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rainEnabled, setRainEnabled] = useState<boolean>(getInitialRain);
  const [volume, setVolume] = useState(0.45);
  const [showVolume, setShowVolume] = useState(false);
  const [isIdle, setIsIdle] = useState(false);
  const idleTimerRef = useRef<number | null>(null);

  const clock = useClock();

  const handleComplete = useCallback((finishedPhase: PomodoroPhase) => {
    ambientAudio.stop();
    ambientAudio.playChime();
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(
        finishedPhase === 'focus' ? 'Focus complete!' : 'Break is over',
        {
          body:
            finishedPhase === 'focus'
              ? 'Time for a short breather.'
              : 'Ready to jump back into focus?',
        }
      );
    }
  }, []);

  const pomodoro = usePomodoro(handleComplete);
  const isFocusingNow = pomodoro.isRunning && pomodoro.phase === 'focus';
  const presence = usePresence(isFocusingNow);

  // Apply & persist day/night theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f2efe9' : '#0b0c0f');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const enterFullscreen = useCallback(() => {
    setIsZen(true);
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {
        // Fallback CSS zen mode still activates
      });
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsZen(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {
        // Ignore exit errors
      });
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isZen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isZen, enterFullscreen, exitFullscreen]);

  // Keep zen state synced when user exits native fullscreen via Esc / browser UI
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsZen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Sync soothing ambient music with active Pomodoro state
  useEffect(() => {
    if (pomodoro.isRunning) {
      ambientAudio.start();
    } else {
      ambientAudio.stop();
    }
  }, [pomodoro.isRunning]);

  useEffect(() => {
    ambientAudio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    ambientAudio.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    ambientAudio.setRainEnabled(rainEnabled);
    try {
      window.localStorage.setItem(RAIN_STORAGE_KEY, rainEnabled ? '1' : '0');
    } catch {
      // Ignore storage access errors
    }
  }, [rainEnabled]);

  // Auto-dim chrome after brief inactivity while focusing or in zen mode
  useEffect(() => {
    const clearTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    if (!pomodoro.isRunning && !isZen) {
      clearTimer();
      setIsIdle(false);
      return;
    }

    const delay = isZen ? 2000 : 3500;
    const scheduleIdle = () => {
      setIsIdle(false);
      clearTimer();
      idleTimerRef.current = window.setTimeout(() => {
        setIsIdle(true);
      }, delay);
    };

    scheduleIdle();
    window.addEventListener('pointermove', scheduleIdle, { passive: true });
    window.addEventListener('pointerdown', scheduleIdle, { passive: true });
    window.addEventListener('keydown', scheduleIdle);

    return () => {
      clearTimer();
      window.removeEventListener('pointermove', scheduleIdle);
      window.removeEventListener('pointerdown', scheduleIdle);
      window.removeEventListener('keydown', scheduleIdle);
    };
  }, [pomodoro.isRunning, isZen]);

  // Update browser tab title dynamically
  useEffect(() => {
    if (pomodoro.isRunning) {
      const label = pomodoro.phase === 'focus' ? 'Focus' : 'Break';
      document.title = `${pomodoro.minutes}:${pomodoro.seconds} · ${label} — FlipFocus`;
    } else {
      document.title = 'FlipFocus';
    }
  }, [pomodoro.isRunning, pomodoro.phase, pomodoro.minutes, pomodoro.seconds]);

  const handlePrimaryAction = useCallback(() => {
    setMode('pomodoro');
    pomodoro.toggle();
  }, [pomodoro]);

  // Keyboard shortcuts: Space (start/pause), M (mute), C (clock/pomodoro), F (fullscreen), Esc (exit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handlePrimaryAction();
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      } else if (e.key.toLowerCase() === 'c') {
        setMode((prev) => (prev === 'clock' ? 'pomodoro' : 'clock'));
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key === 'Escape' && isZen) {
        exitFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrimaryAction, toggleFullscreen, exitFullscreen, isZen]);

  return (
    <div
      className={`app-shell${isIdle ? ' is-idle' : ''}${isZen ? ' is-zen' : ''}`}
      data-phase={pomodoro.phase}
    >
      {isZen ? (
        <button
          type="button"
          className="zen-exit"
          onClick={exitFullscreen}
          aria-label="Exit fullscreen focus mode"
          title="Exit fullscreen (Esc / F)"
        >
          <Minimize2 size={16} />
        </button>
      ) : (
        <PresenceBar
          status={presence.status}
          connected={presence.connected}
          activePomodoros={presence.activePomodoros}
          userName={presence.userName}
          theme={theme}
          canRetry={Boolean(import.meta.env.VITE_PRESENCE_WS_URL)}
          onRetry={presence.retry}
          onToggleTheme={toggleTheme}
          onEnterFullscreen={enterFullscreen}
        />
      )}

      <main className="stage">
        {!isZen && (
          <div
            className="mode-switch chrome-fade"
            role="tablist"
            aria-label="Display mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clock'}
              className={`mode-btn${mode === 'clock' ? ' active' : ''}`}
              onClick={() => setMode('clock')}
            >
              Clock
            </button>
            <span className="mode-sep" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'pomodoro'}
              className={`mode-btn${mode === 'pomodoro' ? ' active' : ''}`}
              onClick={() => setMode('pomodoro')}
            >
              Pomodoro
            </button>
          </div>
        )}

        <FlipClock
          mode={mode}
          hours={clock.hours}
          minutes={mode === 'clock' ? clock.minutes : pomodoro.minutes}
          seconds={mode === 'clock' ? clock.seconds : pomodoro.seconds}
          phase={pomodoro.phase}
          isRunning={pomodoro.isRunning}
        />

        {!isZen &&
          (mode === 'clock' ? (
            <div
              className="clock-date"
              aria-label={`${clock.weekday}, ${clock.dayMonth} ${clock.year}`}
            >
              <span className="clock-weekday">{clock.weekday}</span>
              <span className="date-sep" aria-hidden="true">
                ·
              </span>
              <span className="clock-daymonth">{clock.dayMonth}</span>
              <span className="date-sep" aria-hidden="true">
                ·
              </span>
              <span className="clock-year">{clock.year}</span>
            </div>
          ) : (
            <div className="controls chrome-fade">
              <div className="controls-primary">
                <button
                  type="button"
                  className="btn-start"
                  onClick={handlePrimaryAction}
                  aria-label={pomodoro.isRunning ? 'Pause timer' : 'Start timer'}
                >
                  {pomodoro.isRunning ? (
                    <>
                      <Pause size={16} />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play size={16} />
                      <span>{pomodoro.phase === 'focus' ? 'Focus' : 'Break'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn-icon"
                  aria-label="Reset Pomodoro"
                  title="Reset"
                  onClick={pomodoro.reset}
                >
                  <RotateCcw size={16} />
                </button>

                <button
                  type="button"
                  className={`btn-icon${rainEnabled ? ' active' : ''}`}
                  aria-label={rainEnabled ? 'Disable soft rain' : 'Enable soft rain'}
                  aria-pressed={rainEnabled}
                  title={rainEnabled ? 'Rain on' : 'Add soft rain'}
                  onClick={() => setRainEnabled((prev) => !prev)}
                >
                  <CloudRain size={16} />
                </button>

                <div
                  className="audio-control"
                  onMouseEnter={() => setShowVolume(true)}
                  onMouseLeave={() => setShowVolume(false)}
                >
                  <button
                    type="button"
                    className={`btn-icon${pomodoro.isRunning && !muted ? ' active' : ''}`}
                    aria-label={
                      muted ? 'Unmute ambient sound' : 'Mute ambient sound'
                    }
                    title={muted ? 'Unmute' : 'Mute'}
                    onClick={() => setMuted((prev) => !prev)}
                    onFocus={() => setShowVolume(true)}
                  >
                    {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>

                  <div className={`volume-reveal${showVolume ? ' open' : ''}`}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      aria-label="Ambient sound volume"
                      className="volume-slider"
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setVolume(val);
                        if (val > 0 && muted) setMuted(false);
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="preset-row" aria-label="Pomodoro presets">
                <button
                  type="button"
                  className={`preset-chip${pomodoro.focusMinutes === 25 ? ' active' : ''}`}
                  onClick={() => pomodoro.setPreset(25, 5)}
                >
                  25/5
                </button>
                <button
                  type="button"
                  className={`preset-chip${pomodoro.focusMinutes === 50 ? ' active' : ''}`}
                  onClick={() => pomodoro.setPreset(50, 10)}
                >
                  50/10
                </button>
                <span className="preset-sep" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() =>
                    pomodoro.switchPhase(
                      pomodoro.phase === 'focus' ? 'break' : 'focus'
                    )
                  }
                >
                  {pomodoro.phase === 'focus' ? 'take break' : 'back to focus'}
                </button>
              </div>
            </div>
          ))}
      </main>

      {!isZen && (
        <footer className="footer chrome-fade">
          <div className="cat-anchor">
            <CatMascot theme={theme} />
          </div>

          <div className="footer-left">
            <span
              className="footer-visits"
              title={
                presence.visits !== null
                  ? 'Lifetime visitors'
                  : presence.status === 'connecting'
                    ? 'Connecting to live counter…'
                    : 'Offline — live count unavailable'
              }
            >
              🐾 Lifetime visitors :{' '}
              <strong>
                {presence.visits !== null
                  ? presence.visits.toLocaleString()
                  : presence.status === 'connecting'
                    ? '…'
                    : 'Offline'}
              </strong>
            </span>
            {pomodoro.completedSessions > 0 && (
              <>
                <span className="sep" aria-hidden="true">
                  ·
                </span>
                <span className="footer-sessions">
                  {pomodoro.completedSessions}{' '}
                  {pomodoro.completedSessions === 1 ? 'session' : 'sessions'}
                </span>
              </>
            )}
          </div>

              <div className="colophon">
                <p className="colophon-note">
                  Built on 24 Dec, 2026 — discovered Cloudflare full-stack deployment
                  and had to ship something with it.
                </p>
                <div className="colophon-sign">
                  <span>Crafted by Aman with ❤️ from India</span>
                  <span className="sep" aria-hidden="true">
                    ·
                  </span>
                  <a
                    href="https://github.com/devbydemand"
                    target="_blank"
                    rel="noreferrer"
                  >
                    GitHub
                  </a>
                  <span className="sep" aria-hidden="true">
                    ·
                  </span>
                  <a
                    href="https://linkedin.com/in/imkraman"
                    target="_blank"
                    rel="noreferrer"
                  >
                    LinkedIn
                  </a>
                </div>
              </div>

              <div className="footer-right">
                <span className="footer-hint">Space · M · C · F</span>
              </div>
            </footer>
      )}
    </div>
  );
}
