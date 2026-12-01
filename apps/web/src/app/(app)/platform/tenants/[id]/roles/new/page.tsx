import type { Metadata } from 'next';
import type { TenantDto } from '@flux/shared';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import type { AccessCatalogue } from '@/components/roles/catalogue';
import { NewRoleForm } from '@/components/roles/new-role-form';
import { loadOrNotFound, requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'New role · FLUX' };

export default async function NewTenantRolePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;
  const { id } = await params;
  const base = `/platform/tenants/${id}`;
  const { data: tenant } = await loadOrNotFound<TenantDto>(base);
  const { data: catalogue } = await loadOrNotFound<AccessCatalogue>(`${base}/access/catalogue`);
  return (
    <>
      <PageHeader
        title="New role"
        description={`Create a role for ${tenant.name}, then choose its portals, modules and permissions.`}
        back={{ href: `${base}/roles`, label: 'Roles' }}
      />
      <div className="card">
        <NewRoleForm
          portals={catalogue.portals}
          apiBase={`${base}/roles`}
          pageBase={`${base}/roles`}
        />
      </div>
    </>
  );
}
