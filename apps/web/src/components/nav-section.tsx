'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { NAV_COLLAPSED_COOKIE, parseCollapsedGroups } from '@/lib/nav-state';
import { Icon } from './icons';
import { isActivePath } from './nav-link';
import styles from './app-shell.module.css';

/** Remembers (in a cookie, for the server's next render) whether a group is collapsed. */
function saveCollapsed(label: string, collapsed: boolean) {
  const raw = document.cookie.match(new RegExp(`(?:^|; )${NAV_COLLAPSED_COOKIE}=([^;]*)`))?.[1];
  const groups = new Set(parseCollapsedGroups(raw));
  if (collapsed) groups.add(label);
  else groups.delete(label);
  document.cookie = `${NAV_COLLAPSED_COOKIE}=${encodeURIComponent([...groups].join(','))}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * A sidebar group whose heading collapses it. The group holding the current page always opens,
 * so the active entry is never hidden.
 */
export function NavSection({
  label,
  items,
  initiallyCollapsed,
  children,
}: {
  label: string;
  /** The group's entries, to know whether it holds the current page. */
  items: { href: string; exact?: boolean }[];
  initiallyCollapsed: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const holdsCurrentPage = items.some((i) => isActivePath(pathname, i.href, i.exact));
  const [open, setOpen] = useState(!initiallyCollapsed || holdsCurrentPage);
  const id = useId();

  // Navigating to a page of a collapsed group opens it.
  useEffect(() => {
    if (holdsCurrentPage) setOpen(true);
  }, [holdsCurrentPage]);

  return (
    <div className={styles.navGroup}>
      <button
        type="button"
        className={styles.navGroupLabel}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
          saveCollapsed(label, open);
        }}
      >
        <span>{label}</span>
        <Icon name="chevron" size={14} className={styles.navGroupChevron} />
      </button>
      <div
        id={id}
        className={styles.navGroupItems}
        data-collapsed={open ? undefined : ''}
        inert={open ? undefined : true}
      >
        <div className={styles.navGroupInner}>{children}</div>
      </div>
    </div>
  );
}
