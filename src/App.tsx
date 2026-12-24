import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FlipClock } from './components/FlipClock';
import { PresenceBar } from './components/PresenceBar';
import { useClock } from './hooks/useClock';
import { usePomodoro, type PomodoroPhase } from './hooks/usePomodoro';
import { usePresence } from './hooks/usePresence';
import { ambientAudio } from './lib/ambientAudio';

type DisplayMode = 'clock' | 'pomodoro';

export default function App() {
  const [mode, setMode] = useState<DisplayMode>('clock');
  const [muted, setMuted] = useState(false);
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

  // Auto-dim chrome after brief inactivity while a Pomodoro is running
  useEffect(() => {
    const clearTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    if (!pomodoro.isRunning) {
      clearTimer();
      setIsIdle(false);
      return;
    }

    const scheduleIdle = () => {
      setIsIdle(false);
      clearTimer();
      idleTimerRef.current = window.setTimeout(() => {
        setIsIdle(true);
      }, 3500);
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
  }, [pomodoro.isRunning]);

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

  // Keyboard shortcuts: Space (start/pause), M (mute), C (toggle clock/pomodoro)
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrimaryAction]);

  const showNotice =
    presence.status === 'full' || presence.status === 'unavailable';

  return (
    <div
      className={`app-shell${isIdle ? ' is-idle' : ''}`}
      data-phase={pomodoro.phase}
    >
      <PresenceBar
        status={presence.status}
        connected={presence.connected}
        activePomodoros={presence.activePomodoros}
        userName={presence.userName}
      />

      <main className="stage">
        <div className="mode-switch chrome-fade" role="tablist" aria-label="Display mode">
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

        <FlipClock
          mode={mode}
          hours={clock.hours}
          minutes={mode === 'clock' ? clock.minutes : pomodoro.minutes}
          seconds={mode === 'clock' ? clock.seconds : pomodoro.seconds}
          phase={pomodoro.phase}
          isRunning={pomodoro.isRunning}
        />

        {mode === 'clock' ? (
          <div className="clock-date" aria-label={`${clock.weekday}, ${clock.dayMonth} ${clock.year}`}>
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

              <div
                className="audio-control"
                onMouseEnter={() => setShowVolume(true)}
                onMouseLeave={() => setShowVolume(false)}
              >
                <button
                  type="button"
                  className={`btn-icon${pomodoro.isRunning && !muted ? ' active' : ''}`}
                  aria-label={muted ? 'Unmute ambient sound' : 'Mute ambient sound'}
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
        )}
      </main>

      <footer className="footer chrome-fade">
        <div className="footer-meta">
          <span className="footer-sessions">
            {pomodoro.completedSessions > 0
              ? `${pomodoro.completedSessions} session${pomodoro.completedSessions === 1 ? '' : 's'}`
              : ''}
          </span>
          <span className="footer-hint">Space · M · C</span>
        </div>

        <div className="colophon">
          <p className="colophon-note">
            Built on 24 Dec, 2026 — discovered Cloudflare full-stack deployment and had to ship something with it.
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
      </footer>

      {showNotice && presence.errorMessage && (
        <div className="notice-toast chrome-fade" role="status">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{presence.errorMessage}</span>
          {Boolean(import.meta.env.VITE_PRESENCE_WS_URL) && (
            <button type="button" className="retry-btn" onClick={presence.retry}>
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
