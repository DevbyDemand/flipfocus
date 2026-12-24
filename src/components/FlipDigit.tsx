import { useEffect, useState } from 'react';

interface FlipDigitProps {
  value: string;
}

/**
 * Single tactile 3D split-flap card.
 * Uses GPU-accelerated CSS rotateX keyframes when `value` changes.
 */
export function FlipDigit({ value }: FlipDigitProps) {
  const [current, setCurrent] = useState(value);
  const [previous, setPrevious] = useState(value);
  const [flipKey, setFlipKey] = useState(0);

  useEffect(() => {
    if (value === current) return;

    setPrevious(current);
    setCurrent(value);
    setFlipKey((k) => k + 1);
  }, [value, current]);

  const isFlipping = flipKey > 0 && previous !== current;

  return (
    <div className="flip-unit" aria-hidden="true">
      {/* Static upper half: shows the incoming digit */}
      <div className="flip-card top">
        <span>{current}</span>
      </div>

      {/* Static lower half: shows the outgoing digit until bottom flap lands */}
      <div className="flip-card bottom">
        <span>{isFlipping ? previous : current}</span>
      </div>

      {/* Animated folding top flap (previous -> rotates down to 90deg) */}
      {isFlipping && (
        <div key={`t-${flipKey}`} className="flip-card flip-top">
          <span>{previous}</span>
        </div>
      )}

      {/* Animated unfolding bottom flap (current -> rotates from 90deg to 0deg) */}
      {isFlipping && (
        <div
          key={`b-${flipKey}`}
          className="flip-card flip-bottom"
          onAnimationEnd={() => setPrevious(current)}
        >
          <span>{current}</span>
        </div>
      )}

      <div className="flip-hinge" />
    </div>
  );
}
