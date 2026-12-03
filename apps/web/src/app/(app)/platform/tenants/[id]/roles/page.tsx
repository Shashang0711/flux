import type { Metadata } from 'next';
import Link from 'next/link';
import { PORTALS, type PageMeta, type RoleSummaryDto, type TenantDto } from '@flux/shared';
import { ActiveBadge, Badge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Drawer } from '@/components/drawer';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { Pagination, readParams } from '@/components/pagination';
import type { AccessCatalogue } from '@/components/roles/catalogue';
import { NewRoleForm } from '@/components/roles/new-role-form';
import { loadOrNotFound, requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Tenant roles · FLUX' };

/** Platform administrator: the roles of one tenant, which only the platform may define. */
export default async function TenantRolesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;
  const { id } = await params;
  const base = `/platform/tenants/${id}/roles`;

  const query = readParams(await searchParams, ['q', 'page', 'new'] as const);
  const search = new URLSearchParams({ pageSize: '20' });
  if (query.q) search.set('q', query.q);
  if (query.page) search.set('page', query.page);
  const { data: tenant } = await loadOrNotFound<TenantDto>(`/platform/tenants/${id}`);
  const [{ data: roles, meta }, { data: catalogue }] = await Promise.all([
    loadOrNotFound<RoleSummaryDto[]>(`${base}?${search}`),
    loadOrNotFound<AccessCatalogue>(`/platform/tenants/${id}/access/catalogue`),
  ]);

  return (
    <>
      <PageHeader
        title={`Roles · ${tenant.name}`}
        description="Roles decide which portals, modules and actions the tenant’s users can access. The tenant’s administrators can assign these roles to their users but cannot change them."
        actions={
          <Drawer
            title="New role"
            description={`Create a role for ${tenant.name}, then choose its portals, modules and permissions.`}
            label="New role"
            buttonClassName="btn btn-primary"
            icon="plus"
            defaultOpen={query.new === '1'}
            clearParamOnClose="new"
          >
            <NewRoleForm portals={catalogue.portals} apiBase={base} pageBase={base} />
          </Drawer>
        }
      />
      <div className="stack">
        <form className="toolbar" role="search">
          <input
            className="input"
            name="q"
            placeholder="Search roles"
            defaultValue={query.q}
            aria-label="Search roles"
          />
          <button className="btn" type="submit">
            Search
          </button>
        </form>
        <DataTable
          label="Roles"
          rows={roles}
          rowKey={(r) => r.id}
          empty="No roles found."
          columns={[
            {
              header: 'Role',
              primary: true,
              cell: (r) => (
                <>
                  <span className="row">
                    <Link href={`${base}/${r.id}`}>{r.name}</Link>
                    {r.isSystem && <Badge tone="brand">Built-in</Badge>}
                  </span>
                  {r.description && <span className="cell-sub">{r.description}</span>}
                </>
              ),
            },
            {
              header: 'Default portal',
              cell: (r) => PORTALS.find((p) => p.key === r.defaultPortal)?.name,
            },
            { header: 'Users', cell: (r) => r.userCount },
            { header: 'Status', cell: (r) => <ActiveBadge active={r.isActive} /> },
          ]}
        />
        <Pagination meta={meta as PageMeta} basePath={base} params={query} />
      </div>
    </>
  );
}
