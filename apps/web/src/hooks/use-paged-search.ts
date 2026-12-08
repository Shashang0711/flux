'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { errorMessage } from '@/lib/form-errors';

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 250;

interface Loaded<T> {
  /** The list and search these items belong to. */
  key: string;
  items: T[];
  total: number;
  page: number;
  hasMore: boolean;
}

/**
 * Searches a paginated API list as the user types and loads further pages on demand, so a picker
 * reaches every record without loading them all. The previous results stay until new ones arrive.
 */
export function usePagedSearch<T extends { id: string }>(
  path: string,
  /** Fixed filters, e.g. "status=ACTIVE". */
  filters: string,
  search: string,
  /** Nothing is loaded while false (e.g. a closed dropdown). */
  enabled = true,
) {
  const q = search.trim();
  const key = `${path}?${filters}&pageSize=${PAGE_SIZE}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The search on screen; answers to earlier ones are dropped. */
  const current = useRef('');
  const loadingMore = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    current.current = key;
    loadingMore.current = false;
    let cancelled = false;
    const timer = setTimeout(
      () => {
        apiFetch<T[]>(`${key}&page=1`)
          .then(({ data, meta }) => {
            if (cancelled) return;
            setError(null);
            setLoaded({
              key,
              items: data,
              total: meta?.total ?? data.length,
              page: 1,
              hasMore: (meta?.totalPages ?? 1) > 1,
            });
          })
          .catch((err: unknown) => !cancelled && setError(errorMessage(err)));
      },
      q ? DEBOUNCE_MS : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      current.current = '';
    };
  }, [key, q, enabled, attempt]);

  const loadMore = useCallback(() => {
    if (!loaded?.hasMore || loaded.key !== current.current || loadingMore.current) return;
    loadingMore.current = true;
    const page = loaded.page + 1;
    apiFetch<T[]>(`${loaded.key}&page=${page}`)
      .then(({ data, meta }) => {
        if (loaded.key !== current.current) return;
        loadingMore.current = false;
        setError(null);
        // Pages shift when records change meanwhile: never list one twice.
        const known = new Set(loaded.items.map((i) => i.id));
        setLoaded({
          key: loaded.key,
          items: [...loaded.items, ...data.filter((i) => !known.has(i.id))],
          total: meta?.total ?? loaded.total,
          page,
          hasMore: page < (meta?.totalPages ?? page),
        });
      })
      .catch((err: unknown) => {
        if (loaded.key !== current.current) return;
        loadingMore.current = false;
        setError(errorMessage(err));
      });
  }, [loaded]);

  const settled = loaded?.key === key;
  const retry = useCallback(() => {
    setError(null);
    if (settled) loadMore();
    else setAttempt((n) => n + 1);
  }, [settled, loadMore]);

  return {
    /** null until the first answer. */
    items: loaded?.items ?? null,
    total: loaded?.total ?? 0,
    /** False while `items` still belong to the previous search. */
    settled,
    hasMore: settled && loaded.hasMore,
    loadMore,
    error,
    retry,
  };
}
