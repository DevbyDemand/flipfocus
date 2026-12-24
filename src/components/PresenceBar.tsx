import type { PresenceStatus } from '../hooks/usePresence';

interface PresenceBarProps {
  status: PresenceStatus;
  connected: number;
  activePomodoros: number;
  userName: string | null;
}

export function PresenceBar({
  status,
  connected,
  activePomodoros,
  userName,
}: PresenceBarProps) {
  const dotClass =
    status === 'connected'
      ? 'online'
      : status === 'connecting'
        ? 'connecting'
        : 'offline';

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-dot" aria-hidden="true" />
        <span>FlipFocus</span>
      </div>

      <div className="presence-strip" aria-live="polite">
        <span className={`status-dot ${dotClass}`} aria-hidden="true" />
        {status === 'connected' ? (
          <>
            <span>
              <strong>{connected}</strong> online
            </span>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <span>
              <strong>{activePomodoros}</strong> focusing
            </span>
            {userName && (
              <>
                <span className="sep" aria-hidden="true">
                  ·
                </span>
                <span className="presence-name" title="Your session name">
                  {userName}
                </span>
              </>
            )}
          </>
        ) : status === 'connecting' ? (
          <span>connecting…</span>
        ) : status === 'full' ? (
          <span>room full</span>
        ) : (
          <span>solo mode</span>
        )}
      </div>
    </header>
  );
}
