import type { Metadata } from 'next';
import type { RoleDto, RoleUserDto, TenantDto } from '@flux/shared';
import { Forbidden } from '@/components/forbidden';
import { readParams } from '@/components/pagination';
import type { AccessCatalogue } from '@/components/roles/catalogue';
import { CloneRoleButton } from '@/components/roles/role-forms';
import { ROLE_TABS, RoleView, pickRoleTab } from '@/components/roles/role-view';
import { loadOrNotFound, requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Role · FLUX' };

export default async function TenantRolePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; roleId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;
  const { id, roleId } = await params;
  const tab = pickRoleTab(ROLE_TABS, readParams(await searchParams, ['tab'] as const).tab);
  const base = `/platform/tenants/${id}`;
  const rolesBase = `${base}/roles`;

  const { data: tenant } = await loadOrNotFound<TenantDto>(base);
  const { data: role } = await loadOrNotFound<RoleDto>(`${rolesBase}/${roleId}`);
  const { data: catalogue } = await loadOrNotFound<AccessCatalogue>(`${base}/access/catalogue`);
  const assigned =
    tab === 'users'
      ? (await loadOrNotFound<RoleUserDto[]>(`${rolesBase}/${roleId}/users`)).data
      : [];

  return (
    <RoleView
      role={role}
      catalogue={catalogue}
      tabs={ROLE_TABS}
      tab={tab}
      pageBase={rolesBase}
      apiBase={rolesBase}
      back={{ href: rolesBase, label: `Roles · ${tenant.name}` }}
      editable
      notice={
        role.isSystem
          ? `The Administrator role always has full access to every module ${tenant.name} is licensed for. It cannot be changed, but you can clone it to make an editable copy.`
          : tab === 'users'
            ? `${tenant.name}’s administrators assign roles to their users.`
            : undefined
      }
      actions={<CloneRoleButton role={role} apiBase={rolesBase} pageBase={rolesBase} />}
      assigned={assigned}
    />
  );
}
