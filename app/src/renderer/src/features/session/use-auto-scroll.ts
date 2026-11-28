import { useCallback, useEffect, useRef, useState } from 'react';

/** How close to the end (px) still counts as "at the end". */
const THRESHOLD = 40;

/**
 * Keeps a scroll container pinned to its end while its content grows, until the user
 * scrolls up. `resetKey` (the conversation) jumps back to the end.
 */
export function useAutoScroll(resetKey: string) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const lastTop = useRef(0);
  const [atEnd, setAtEnd] = useState(true);

  const toEnd = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    stuck.current = true;
    setAtEnd(true);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  useEffect(() => {
    toEnd();
  }, [resetKey, toEnd]);

  useEffect(() => {
    const scroll = scrollRef.current;
    const content = contentRef.current;
    if (!scroll || !content) return;
    const observer = new ResizeObserver(() => {
      if (stuck.current) scroll.scrollTop = scroll.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < THRESHOLD;
    // Content growing makes the gap larger without the user moving: only scrolling up unpins.
    const movedUp = el.scrollTop < lastTop.current;
    lastTop.current = el.scrollTop;
    if (near) {
      stuck.current = true;
      setAtEnd(true);
    } else if (movedUp) {
      stuck.current = false;
      setAtEnd(false);
    }
  }, []);

  return { scrollRef, contentRef, atEnd, onScroll, toEnd };
}
