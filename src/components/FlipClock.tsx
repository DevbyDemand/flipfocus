import { FlipDigit } from './FlipDigit';

interface FlipClockProps {
  mode: 'clock' | 'pomodoro';
  hours?: string;
  minutes: string;
  seconds: string;
  phase?: 'focus' | 'break';
  isRunning?: boolean;
}

export function FlipClock({
  mode,
  hours,
  minutes,
  seconds,
  phase = 'focus',
  isRunning = false,
}: FlipClockProps) {
  const showHours = mode === 'clock' && hours !== undefined;
  const accessibleTime = showHours
    ? `${hours}:${minutes}:${seconds}`
    : `${minutes}:${seconds}`;

  return (
    <div className="flip-clock-wrap">
      <div className="flip-clock" role="timer" aria-label={accessibleTime}>
        {showHours && (
          <>
            <div className="flip-pair">
              <FlipDigit value={hours[0]} />
              <FlipDigit value={hours[1]} />
            </div>
            <span className="flip-colon calm-pulse" aria-hidden="true">
              :
            </span>
          </>
        )}

        <div className="flip-pair">
          <FlipDigit value={minutes[0]} />
          <FlipDigit value={minutes[1]} />
        </div>

        <span
          className={`flip-colon${mode === 'clock' || isRunning ? ' calm-pulse' : ''}`}
          aria-hidden="true"
        >
          :
        </span>

        <div className="flip-pair">
          <FlipDigit value={seconds[0]} />
          <FlipDigit value={seconds[1]} />
        </div>
      </div>

      {mode === 'pomodoro' && (
        <div className="flip-label">
          <span className="phase-label">
            {phase === 'focus' ? 'Focus' : 'Break'}
          </span>
          {!isRunning && <span className="phase-state">· paused</span>}
        </div>
      )}
    </div>
  );
}
