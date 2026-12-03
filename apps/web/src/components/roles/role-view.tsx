import Link from 'next/link';
import type { ReactNode } from 'react';
import type { RoleDto, RoleUserDto } from '@flux/shared';
import { ActiveBadge, Badge } from '@/components/badges';
import { PageHeader } from '@/components/page-header';
import type { AccessCatalogue } from './catalogue';
import {
  AssignedUsers,
  GeneralForm,
  ModulesForm,
  PermissionsForm,
  PortalsForm,
} from './role-forms';
import styles from './tabs.module.css';

export const ROLE_TABS = [
  { key: 'general', label: 'General' },
  { key: 'portals', label: 'Portal Access' },
  { key: 'modules', label: 'Module Access' },
  { key: 'permissions', label: 'Role Permissions' },
  { key: 'users', label: 'Assigned Users' },
] as const;
export type RoleTabKey = (typeof ROLE_TABS)[number]['key'];

/** The tab to show: the requested one if offered, else General. */
export function pickRoleTab(
  tabs: readonly { key: RoleTabKey }[],
  requested: string | undefined,
): RoleTabKey {
  return tabs.some((t) => t.key === requested) ? (requested as RoleTabKey) : 'general';
}

/** A tenant's role with its tabs, for the platform administrator (/platform/tenants/:id/roles/:roleId). */
export function RoleView({
  role,
  catalogue,
  tabs,
  tab,
  pageBase,
  apiBase,
  back,
  editable,
  notice,
  actions,
  assigned = [],
}: {
  role: RoleDto;
  catalogue: AccessCatalogue;
  tabs: readonly { key: RoleTabKey; label: string }[];
  tab: RoleTabKey;
  /** Page path of the roles list (tab links go to `${pageBase}/<id>?tab=`). */
  pageBase: string;
  /** API path of the roles collection, used by the edit forms. */
  apiBase: string;
  back: { href: string; label: string };
  editable: boolean;
  notice?: ReactNode;
  actions?: ReactNode;
  assigned?: RoleUserDto[];
}) {
  const disabled = !editable || role.isSystem;
  return (
    <>
      <PageHeader
        title={role.name}
        description={
          <span className="row">
            {role.isSystem && <Badge tone="brand">Built-in</Badge>}
            <ActiveBadge active={role.isActive} />
            <span>
              {role.userCount} {role.userCount === 1 ? 'user' : 'users'}
            </span>
          </span>
        }
        back={back}
        actions={actions}
      />
      {notice && (
        <p className="alert" style={{ marginBottom: 16 }}>
          {notice}
        </p>
      )}
      <nav className={styles.tabs} aria-label="Role sections">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`${pageBase}/${role.id}?tab=${t.key}`}
            className={`${styles.tab} ${t.key === tab ? styles.tabActive : ''}`}
            aria-current={t.key === tab ? 'page' : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <section className="card">
        {tab === 'general' && <GeneralForm role={role} disabled={disabled} apiBase={apiBase} />}
        {tab === 'portals' && (
          <PortalsForm role={role} catalogue={catalogue} disabled={disabled} apiBase={apiBase} />
        )}
        {tab === 'modules' && (
          <ModulesForm role={role} catalogue={catalogue} disabled={disabled} apiBase={apiBase} />
        )}
        {tab === 'permissions' && (
          <PermissionsForm
            role={role}
            catalogue={catalogue}
            disabled={disabled}
            apiBase={apiBase}
          />
        )}
        {tab === 'users' && <AssignedUsers assigned={assigned} />}
      </section>
    </>
  );
}
