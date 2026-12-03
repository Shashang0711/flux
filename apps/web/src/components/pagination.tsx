import Link from 'next/link';
import type { PageMeta } from '@flux/shared';

/** Previous/next links that keep the current filters in the URL. */
export function Pagination({
  meta,
  basePath,
  params,
}: {
  meta: PageMeta;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  if (meta.totalPages <= 1) {
    return (
      <div className="pager">
        <p>{meta.total === 1 ? '1 result' : `${meta.total} results`}</p>
      </div>
    );
  }
  const href = (page: number) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && query.set(key, value));
    query.set('page', String(page));
    return `${basePath}?${query.toString()}`;
  };
  return (
    <nav className="pager" aria-label="Pagination">
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.total} results
      </span>
      <span className="row">
        {meta.page > 1 ? (
          <Link className="btn btn-sm" href={href(meta.page - 1)}>
            Previous
          </Link>
        ) : (
          <span className="btn btn-sm" aria-disabled="true">
            Previous
          </span>
        )}
        {meta.page < meta.totalPages ? (
          <Link className="btn btn-sm" href={href(meta.page + 1)}>
            Next
          </Link>
        ) : (
          <span className="btn btn-sm" aria-disabled="true">
            Next
          </span>
        )}
      </span>
    </nav>
  );
}

/** Reads page/q/status-style string params from Next's searchParams. */
export function readParams<K extends string>(
  raw: Record<string, string | string[] | undefined>,
  keys: readonly K[],
): Record<K, string | undefined> {
  const out = {} as Record<K, string | undefined>;
  for (const key of keys) {
    const value = raw[key];
    out[key] = (Array.isArray(value) ? value[0] : value) || undefined;
  }
  return out;
}
