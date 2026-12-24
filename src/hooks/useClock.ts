import { useEffect, useState } from 'react';

export interface ClockTime {
  hours: string;
  minutes: string;
  seconds: string;
  weekday: string;
  dayMonth: string;
  year: string;
}

function formatNow(): ClockTime {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
  const day = now.getDate();
  const month = now.toLocaleDateString('en-US', { month: 'short' });
  return {
    hours: String(now.getHours()).padStart(2, '0'),
    minutes: String(now.getMinutes()).padStart(2, '0'),
    seconds: String(now.getSeconds()).padStart(2, '0'),
    weekday,
    dayMonth: `${day} ${month}`,
    year: String(now.getFullYear()),
  };
}

/**
 * Syncs cleanly to exact wall-clock second boundaries to avoid visual drift.
 */
export function useClock(): ClockTime {
  const [time, setTime] = useState<ClockTime>(() => formatNow());

  useEffect(() => {
    let timeoutId: number;

    const tick = () => {
      setTime(formatNow());
      const msToNextSecond = 1000 - (Date.now() % 1000) + 12;
      timeoutId = window.setTimeout(tick, msToNextSecond);
    };

    tick();
    return () => window.clearTimeout(timeoutId);
  }, []);

  return time;
}
