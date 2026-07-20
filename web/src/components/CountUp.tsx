// requestAnimationFrame-driven count-up. Animates from the previously rendered
// value to the new one with a smooth ease-out. Cheap — one rAF loop per
// instance and only writes to a ref'd text node so React isn't re-rendering
// 60 times a second.

import { useEffect, useRef } from 'react';

interface Props {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  // Disable the animation (respects the user's animations preference).
  static?: boolean;
}

// Matches the curve our Tailwind butter easing uses, so count-ups feel like
// they're part of the same animation family.
function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

export default function CountUp({
  value,
  duration = 700,
  decimals = 0,
  prefix = '',
  suffix = '',
  className,
  static: isStatic,
}: Props) {
  const ref = useRef<HTMLSpanElement | null>(null);
  // Track the value we last finished animating to so a re-mount or a stable
  // payload doesn't replay the animation from zero.
  const prev = useRef<number>(value);

  useEffect(() => {
    const start = prev.current;
    const end = value;
    if (!ref.current) return;

    if (isStatic || start === end) {
      ref.current.textContent = `${prefix}${end.toFixed(decimals)}${suffix}`;
      prev.current = end;
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = easeOut(t);
      const v = start + (end - start) * eased;
      if (ref.current) {
        ref.current.textContent = `${prefix}${v.toFixed(decimals)}${suffix}`;
      }
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prev.current = end;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, decimals, prefix, suffix, isStatic]);

  return <span ref={ref} className={className}>{`${prefix}${value.toFixed(decimals)}${suffix}`}</span>;
}
