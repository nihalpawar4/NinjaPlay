import React, { useEffect, useRef, useState } from 'react';

/**
 * Smooth eased rolling counter for Gems, Stars, and stat readouts.
 */
export const RollingCounter: React.FC<{
  value: number;
  durationMs?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}> = ({ value, durationMs = 520, className = '', prefix = '', suffix = '' }) => {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === value) return;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + (value - startVal) * eased);
      setDisplay(current);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = value;
    };
  }, [value, durationMs]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
};
