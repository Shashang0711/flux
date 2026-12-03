import Link from 'next/link';
import type { MasterTypeDto } from '@flux/shared';
import styles from './masters.module.css';

/**
 * Every master type as a tab (vertical list beside the values), so all master data sits on one
 * page: Vessel types, Classification societies, Status, Priority, ...
 */
export function MasterTypeTabs({
  types,
  current,
  basePath,
}: {
  types: Pick<MasterTypeDto, 'key' | 'name' | 'isActive'>[];
  current: string;
  basePath: string;
}) {
  return (
    <nav className={styles.tabs} aria-label="Master types">
      {types.map((t) => {
        const active = t.key === current;
        return (
          <Link
            key={t.key}
            href={`${basePath}?type=${encodeURIComponent(t.key)}`}
            className={`${styles.tab} ${active ? styles.tabActive : ''} ${t.isActive ? '' : styles.tabInactive}`}
            aria-current={active ? 'page' : undefined}
            scroll={false}
          >
            {t.name}
            {!t.isActive && <span className={styles.tabNote}>inactive</span>}
          </Link>
        );
      })}
    </nav>
  );
}
