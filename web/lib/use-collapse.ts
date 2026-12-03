'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@/lib/use-media-query';

const DURATION_MS = 220;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

// Animates an area's height on open and close, and keeps it mounted until the
// close ends. The height is set on the element directly, never through React
// state: an area that changes size while open (a nested collapse) re-renders
// nothing, and once open the height is auto, so the area follows its content.
//
// Usage: render nothing while !mounted; otherwise spread outerProps on a
// wrapper around the content.
export function useCollapse(open: boolean) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [mounted, setMounted] = useState(open);
  const ref = useRef<HTMLDivElement>(null);
  // Open with the animation done (height auto): a re-run of the effect (the
  // reduced-motion setting changed) must not animate it again.
  const settled = useRef(false);

  // Derived state, set during render: opening mounts at once; without motion,
  // closing unmounts at once.
  if (open && !mounted) setMounted(true);
  if (!open && mounted && reducedMotion) setMounted(false);

  // Layout effect: runs before the paint, so a new area never flashes at its
  // full height.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const clear = () => {
      el.style.height = '';
      el.style.overflow = '';
      el.style.transition = '';
    };
    if (reducedMotion) {
      // Also drops a height pinned by an animation that was cut short.
      clear();
      settled.current = open;
      return;
    }
    if (open && settled.current) return;
    settled.current = false;
    // A fresh area starts at 0. Otherwise (closing an open one, or turning
    // back mid-animation) it starts where it is now.
    const from = open && el.style.height === '' ? 0 : el.getBoundingClientRect().height;
    const to = open ? el.scrollHeight : 0;

    el.style.overflow = 'hidden';
    el.style.transition = 'none';
    el.style.height = `${from}px`;
    void el.offsetHeight; // Commits the start height before the transition.
    el.style.transition = `height ${DURATION_MS}ms ${EASING}`;
    el.style.height = `${to}px`;

    let resize: ResizeObserver | undefined;
    const finish = () => {
      // Open and settled: from here the height is auto and follows the content.
      resize?.disconnect();
      if (open) {
        clear();
        settled.current = true;
      } else {
        setMounted(false);
      }
    };
    let timer = setTimeout(finish, from === to ? 0 : DURATION_MS);

    // While opening, content that changes size (loading -> loaded) moves the
    // target: the transition carries on from where it is to the new height,
    // instead of stopping short and jumping at the end.
    if (open) {
      let target = to;
      resize = new ResizeObserver(() => {
        if (el.scrollHeight === target) return;
        target = el.scrollHeight;
        el.style.height = `${target}px`;
        clearTimeout(timer);
        timer = setTimeout(finish, DURATION_MS);
      });
      for (const child of el.children) resize.observe(child);
    }

    // A change mid-animation cancels this end; the next run starts from the
    // current height.
    return () => {
      clearTimeout(timer);
      resize?.disconnect();
    };
  }, [open, mounted, reducedMotion]);

  return {
    mounted,
    // inert: a closing area can't be tabbed into or read out.
    outerProps: { ref, inert: !open },
  };
}
