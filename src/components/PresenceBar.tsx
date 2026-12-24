import { Maximize2, Moon, Sun } from 'lucide-react';
import type { PresenceStatus } from '../hooks/usePresence';

interface PresenceBarProps {
  status: PresenceStatus;
  connected: number;
  activePomodoros: number;
  userName: string | null;
  theme: 'dark' | 'light';
  canRetry: boolean;
  onRetry: () => void;
  onToggleTheme: () => void;
  onEnterFullscreen: () => void;
}

export function PresenceBar({
  status,
  connected,
  activePomodoros,
  userName,
  theme,
  canRetry,
  onRetry,
  onToggleTheme,
  onEnterFullscreen,
}: PresenceBarProps) {
  const dotClass =
    status === 'connected'
      ? 'online'
      : status === 'connecting'
        ? 'connecting'
        : 'offline';

  return (
    <header className="topbar">
      <div className="brand">FlipFocus</div>

      <div className="topbar-meta" aria-live="polite">
        <span className={`status-dot ${dotClass}`} aria-hidden="true" />
        {status === 'connected' ? (
          <>
            <span>
              <strong>{connected}</strong> Online
            </span>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <span>
              <strong>{activePomodoros}</strong> Focused
            </span>
          </>
        ) : status === 'connecting' ? (
          <span>Connecting…</span>
        ) : canRetry ? (
          <button
            type="button"
            className="status-retry"
            onClick={onRetry}
            title="Live room unavailable — click to retry"
          >
            {status === 'full' ? 'Room full' : 'Solo'}
          </button>
        ) : (
          <span>{status === 'full' ? 'Room full' : 'Solo'}</span>
        )}
      </div>

      <div className="topbar-controls">
        {status === 'connected' && userName && (
          <>
            <span className="presence-name" title="Your session name">
              {userName}
            </span>
            <span className="topbar-divider" aria-hidden="true" />
          </>
        )}

        <div className="topbar-actions">
          <button
            type="button"
            className="topbar-icon"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
            }
            title={theme === 'dark' ? 'Day mode' : 'Night mode'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            className="topbar-icon"
            onClick={onEnterFullscreen}
            aria-label="Enter fullscreen focus mode"
            title="Fullscreen (F)"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
