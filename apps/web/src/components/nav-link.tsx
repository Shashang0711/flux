'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icons';
import styles from './app-shell.module.css';

/** Whether a menu entry is the current page (or, unless exact, one of the pages below it). */
export function isActivePath(pathname: string, href: string, exact = href === '/'): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLink({
  href,
  label,
  icon,
  exact,
}: {
  href: string;
  label: string;
  icon: IconName;
  /** Active on this path only, not on the paths below it (home pages). */
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href, exact);
  return (
    <Link
      href={href}
      className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <Icon name={icon} size={17} />
      <span>{label}</span>
    </Link>
  );
}
