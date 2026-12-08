'use client';

import { useEffect, useRef } from 'react';
import styles from './load-more.module.css';

/**
 * Last row of a scrolling list: asks for the next page shortly before it scrolls into view.
 * After a failure it waits for "Try again" instead of retrying in a loop.
 */
export function LoadMore({
  hasMore,
  loadMore,
  error,
  retry,
}: {
  hasMore: boolean;
  /** Changes with every loaded page, which checks again whether the row is in view. */
  loadMore: () => void;
  error: string | null;
  retry: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const waiting = hasMore && !error;
  useEffect(() => {
    if (!waiting || !row.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && loadMore(),
      // The row's parent is the scrolling list.
      { root: row.current.parentElement, rootMargin: '0px 0px 240px 0px' },
    );
    observer.observe(row.current);
    return () => observer.disconnect();
  }, [waiting, loadMore]);

  if (error) {
    return (
      <div className={styles.row} role="alert">
        {error} {/* Keeps the focus where it is (a dropdown closes when its field loses it). */}
        <button
          type="button"
          className="btn btn-sm"
          onMouseDown={(e) => e.preventDefault()}
          onClick={retry}
        >
          Try again
        </button>
      </div>
    );
  }
  return hasMore ? (
    <div ref={row} className={styles.row}>
      Loading more…
    </div>
  ) : null;
}
