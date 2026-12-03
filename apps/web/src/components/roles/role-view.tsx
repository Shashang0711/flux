import Link from 'next/link';
import type { ReactNode } from 'react';
import type { RoleDto, RoleUserDto } from '@flux/shared';
import { ActiveBadge, Badge } from '@/components/badges';
import { DetailList, DetailsCard } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import { GrantList } from '@/components/grant-list';
import { PageHeader } from '@/components/page-header';
import { modulesForRole, type AccessCatalogue } from './catalogue';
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
  const modules = tab === 'modules' ? modulesForRole(catalogue, role) : [];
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
      {tab === 'general' && (
        <DetailsCard
          title="General"
          edit={
            !disabled && (
              <Drawer title={`Edit ${role.name}`} label="Edit" icon="edit">
                <GeneralForm
                  role={role}
                  portals={catalogue.portals}
                  disabled={false}
                  apiBase={apiBase}
                />
              </Drawer>
            )
          }
        >
          <DetailList
            items={[
              { label: 'Role name', value: role.name },
              {
                label: 'Default portal',
                value:
                  catalogue.portals.find((p) => p.key === role.defaultPortal)?.name ??
                  role.defaultPortal,
              },
              {
                label: 'Status',
                value: role.isActive ? 'Active' : 'Inactive (grants nothing to its users)',
              },
              { label: 'Description', value: role.description, wide: true },
            ]}
          />
        </DetailsCard>
      )}
      {tab === 'portals' && (
        <DetailsCard
          title="Portal access"
          edit={
            !disabled && (
              <Drawer title="Portal access" description={role.name} label="Edit" icon="edit">
                <PortalsForm role={role} catalogue={catalogue} disabled={false} apiBase={apiBase} />
              </Drawer>
            )
          }
        >
          <GrantList
            items={catalogue.portals.map((p) => ({
              key: p.key,
              name: p.key === role.defaultPortal ? `${p.name} (default)` : p.name,
              granted: role.portals.includes(p.key),
            }))}
          />
        </DetailsCard>
      )}
      {tab === 'modules' && (
        <DetailsCard
          title="Module access"
          edit={
            !disabled &&
            modules.length > 0 && (
              <Drawer title="Module access" description={role.name} label="Edit" icon="edit">
                <ModulesForm
                  role={role}
                  modules={modules}
                  preservedModules={catalogue.modules
                    .filter(
                      ({ key }) =>
                        role.modules.includes(key) && !modules.some((module) => module.key === key),
                    )
                    .map(({ key }) => key)}
                  disabled={false}
                  apiBase={apiBase}
                />
              </Drawer>
            )
          }
        >
          {modules.length > 0 ? (
            <GrantList
              items={modules.map((m) => ({
                key: m.key,
                name: m.name,
                description: m.description,
                granted: role.modules.includes(m.key),
              }))}
            />
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              No licensed modules are available for this role’s saved portals.
            </p>
          )}
        </DetailsCard>
      )}
      {tab === 'permissions' && (
        <section className="card">
          <PermissionsForm
            role={role}
            catalogue={catalogue}
            disabled={disabled}
            apiBase={apiBase}
          />
        </section>
      )}
      {tab === 'users' && (
        <section className="card">
          <AssignedUsers assigned={assigned} />
        </section>
      )}
    </>
  );
}
