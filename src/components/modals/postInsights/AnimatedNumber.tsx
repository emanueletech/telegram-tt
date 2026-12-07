import { memo, useEffect, useState } from '../../../lib/teact/teact';

type OwnProps = {
  value: number;
  format: (value: number) => string;
  delay?: number;
  duration?: number;
};

/** Counts up from zero to the value, easing out, so a new figure reads as fresh */
const AnimatedNumber = ({
  value, format, delay = 0, duration = 900,
}: OwnProps) => {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    let frame: number;
    let start: number | undefined;
    const tick = (time: number) => {
      start ??= time + delay;
      const progress = Math.min(1, Math.max(0, (time - start) / duration));
      setCurrent(value * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, delay, duration]);

  return <span>{format(current)}</span>;
};

export default memo(AnimatedNumber);
