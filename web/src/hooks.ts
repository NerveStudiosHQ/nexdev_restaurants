// Fade plumbing — no animation library needed.
//
// Why this exists: CSS keyframe animations with `transform` in their final
// state override any `transform` class the element already had
// (animation-fill-mode: both keeps the final keyframe value applied), which
// stomped on the `-translate-y-1/2` positioning of the centered panels and
// pushed them into the bottom half of the screen. Pure-opacity transitions
// avoid that conflict entirely.

import { useEffect, useLayoutEffect, useState } from 'react';

/**
 * Flips from false to true on the frame AFTER mount. Lets a component render
 * with `opacity: 0` first and then transition to `opacity: 1` so the entry
 * fade is visible. If we set opacity: 1 on first render the transition has
 * nothing to interpolate from.
 */
export function useFadeIn(): boolean {
  const [in_, setIn] = useState(false);
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => setIn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return in_;
}

/**
 * Keeps `value` mounted for `delayMs` after it becomes null so the consumer
 * can run an exit transition before being unmounted. While `value` is
 * non-null the cache mirrors it; once it goes null the cache holds the last
 * non-null value for delayMs, then clears.
 */
export function useDelayedUnmount<T>(value: T | null | undefined, delayMs: number): T | null {
  const [cached, setCached] = useState<T | null>(value ?? null);

  useEffect(() => {
    if (value != null) {
      setCached(value);
      return;
    }
    const t = setTimeout(() => setCached(null), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);

  return cached;
}
