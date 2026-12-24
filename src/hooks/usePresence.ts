import { useCallback, useEffect, useRef, useState } from 'react';

export type PresenceStatus =
  | 'connecting'
  | 'connected'
  | 'full'
  | 'unavailable';

interface ServerMessage {
  type: 'welcome' | 'presence' | 'error';
  name?: string;
  connected?: number;
  activePomodoros?: number;
  visits?: number;
  code?: string;
  message?: string;
}

const WS_URL = (import.meta.env.VITE_PRESENCE_WS_URL as string | undefined)?.trim();
const VISIT_STORAGE_KEY = 'flipfocus-visited';

function buildSocketUrl(baseUrl: string, countVisit: boolean): string {
  if (!countVisit) return baseUrl;
  try {
    const parsed = new URL(baseUrl);
    parsed.searchParams.set('visit', '1');
    return parsed.toString();
  } catch {
    return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}visit=1`;
  }
}

function isVisitRecorded(): boolean {
  try {
    return window.sessionStorage.getItem(VISIT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markVisitRecorded(): void {
  try {
    window.sessionStorage.setItem(VISIT_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Connects to the Cloudflare Worker + Durable Object WebSocket presence room.
 * Gracefully degrades to offline/local mode with a clear "try again later" state
 * whenever the room is full or unreachable.
 */
export function usePresence(isPomodoroActive: boolean) {
  const [status, setStatus] = useState<PresenceStatus>(() =>
    WS_URL ? 'connecting' : 'unavailable'
  );
  const [connected, setConnected] = useState(0);
  const [activePomodoros, setActivePomodoros] = useState(0);
  const [visits, setVisits] = useState<number | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    WS_URL
      ? null
      : 'Live presence is not configured yet — timer and music work fully offline.'
  );

  const wsRef = useRef<WebSocket | null>(null);
  const activeRef = useRef(isPomodoroActive);
  activeRef.current = isPomodoroActive;

  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const manualCloseRef = useRef(false);
  const visitClaimedRef = useRef(false);

  const clearReconnect = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const connect = useCallback(() => {
    if (!WS_URL) {
      setStatus('unavailable');
      setErrorMessage(
        'Live presence is not configured yet — timer and music work fully offline.'
      );
      return;
    }

    clearReconnect();
    manualCloseRef.current = false;

    if (wsRef.current) {
      const prev = wsRef.current;
      wsRef.current = null;
      prev.onopen = null;
      prev.onmessage = null;
      prev.onerror = null;
      prev.onclose = null;
      try {
        prev.close();
      } catch {
        // Ignore close errors
      }
    }

    setStatus('connecting');
    setErrorMessage(null);

    const countVisit = !isVisitRecorded() && !visitClaimedRef.current;
    if (countVisit) {
      visitClaimedRef.current = true;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(buildSocketUrl(WS_URL, countVisit));
    } catch {
      if (countVisit) visitClaimedRef.current = false;
      setStatus('unavailable');
      setErrorMessage('Could not join live room right now. Please try again later.');
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      ws.send(
        JSON.stringify({
          type: 'state',
          active: activeRef.current,
        })
      );
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      try {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        if (msg.type === 'welcome') {
          attemptRef.current = 0;
          markVisitRecorded();
          setStatus('connected');
          setErrorMessage(null);
          if (msg.name) setUserName(msg.name);
          if (typeof msg.connected === 'number') setConnected(msg.connected);
          if (typeof msg.activePomodoros === 'number') {
            setActivePomodoros(msg.activePomodoros);
          }
          if (typeof msg.visits === 'number') setVisits(msg.visits);
        } else if (msg.type === 'presence') {
          if (typeof msg.connected === 'number') setConnected(msg.connected);
          if (typeof msg.activePomodoros === 'number') {
            setActivePomodoros(msg.activePomodoros);
          }
          if (typeof msg.visits === 'number') setVisits(msg.visits);
        } else if (msg.type === 'error') {
          if (msg.code === 'room_full') {
            manualCloseRef.current = true;
            setStatus('full');
            setErrorMessage(
              msg.message || 'Live room is full right now. Please try again later.'
            );
          } else {
            setStatus('unavailable');
            setErrorMessage(
              msg.message || 'Unable to join right now. Please try again later.'
            );
          }
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onerror = () => {
      // onclose handles fallback messaging & reconnect
    };

    ws.onclose = (event) => {
      // Ignore close events from superseded or cleaned-up sockets (e.g. StrictMode remount)
      if (wsRef.current !== ws) return;
      wsRef.current = null;

      if (manualCloseRef.current) return;

      if (!isVisitRecorded()) {
        visitClaimedRef.current = false;
      }

      // Custom close code 4001 = room full
      if (event.code === 4001) {
        setStatus('full');
        setErrorMessage('Live room is full right now. Please try again later.');
        return;
      }

      setStatus('unavailable');
      setErrorMessage(
        'Cannot reach the live room right now. Please try again later — your timer still works.'
      );

      // Gentle bounded exponential backoff (up to 30s, max 5 tries)
      if (attemptRef.current < 5) {
        const delay = Math.min(30_000, 1500 * 2 ** attemptRef.current);
        attemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          connect();
        }, delay);
      }
    };
  }, []);

  useEffect(() => {
    connect();

    const handlePageExit = () => {
      manualCloseRef.current = true;
      clearReconnect();
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Page exit');
        } catch {
          // Ignore close errors
        }
        wsRef.current = null;
      }
    };

    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    return () => {
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      manualCloseRef.current = true;
      clearReconnect();
      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          ws.close(1000, 'Unmount');
        } catch {
          // Ignore close errors
        }
      }
    };
  }, [connect]);

  // Keep server informed whenever Pomodoro active state changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'state', active: isPomodoroActive }));
    }
  }, [isPomodoroActive]);

  const retry = useCallback(() => {
    attemptRef.current = 0;
    connect();
  }, [connect]);

  return {
    status,
    connected,
    activePomodoros,
    visits,
    userName,
    errorMessage,
    retry,
  };
}
