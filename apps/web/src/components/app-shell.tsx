import Link from 'next/link';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import type { SessionInfo } from '@flux/shared';
import { NAV_COLLAPSED_COOKIE, parseCollapsedGroups } from '@/lib/nav-state';
import { visibleNavigation } from '@/lib/navigation';
import { LogoutButton } from './logout-button';
import { NavLink } from './nav-link';
import { NavSection } from './nav-section';
import { ShellFrame } from './shell-frame';
import { TimeZoneCookie } from './time-zone-cookie';
import { Toaster } from './toaster';
import styles from './app-shell.module.css';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')
  ).toUpperCase();
}

/** The FLUX wordmark with its mark. */
export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className={styles.brand} aria-label="FLUX home">
      <span className={styles.brandMark} aria-hidden="true">
        F
      </span>
      <span>FLUX</span>
    </Link>
  );
}

/** Signed-in layout: permission-aware navigation, organisation and user menu. */
export async function AppShell({
  session,
  children,
}: {
  session: SessionInfo;
  children: ReactNode;
}) {
  const groups = visibleNavigation(session);
  const collapsed = parseCollapsedGroups((await cookies()).get(NAV_COLLAPSED_COOKIE)?.value);
  // Client users see their own company.
  const orgName = session.client?.name ?? session.tenant?.name ?? 'Platform administration';
  const home = session.client ? '/client' : '/';
  return (
    <ShellFrame
      brand={<Brand href={home} />}
      orgName={orgName}
      sidebar={
        <div className={styles.sidebarInner}>
          <div className={styles.sidebarHead}>
            <Brand href={home} />
            <p className={styles.org}>{orgName}</p>
          </div>
          <nav aria-label="Main" className={styles.nav}>
            {groups.map((group) => {
              const links = group.items.map((item) => (
                <NavLink
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  exact={item.exact}
                />
              ));
              return group.hideLabel ? (
                <div key={group.label} className={styles.navGroup}>
                  {links}
                </div>
              ) : (
                <NavSection
                  key={group.label}
                  label={group.label}
                  items={group.items.map(({ href, exact }) => ({ href, exact }))}
                  initiallyCollapsed={collapsed.includes(group.label)}
                >
                  {links}
                </NavSection>
              );
            })}
          </nav>
          <div className={styles.user}>
            <Link
              className={styles.userLink}
              href={session.client ? '/client/account' : '/account'}
              title="Your account"
            >
              <span className={styles.avatar} aria-hidden="true">
                {initials(session.user.name)}
              </span>
              <span className={styles.userText}>
                <span className={styles.userName}>{session.user.name}</span>
                <span className={styles.userEmail}>{session.user.email}</span>
              </span>
            </Link>
            <LogoutButton className={styles.iconButton} compact />
          </div>
        </div>
      }
    >
      {children}
      <TimeZoneCookie />
      <Toaster />
    </ShellFrame>
  );
}
