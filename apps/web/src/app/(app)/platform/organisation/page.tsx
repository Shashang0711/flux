import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { AuditLogDto, TenantDto } from '@flux/shared';
import { AuditTable } from '@/components/audit-table';
import { StatusBadge } from '@/components/badges';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { loadOrNotFound, requireSession } from '@/lib/server-api';
import {
  TenantDetailsForm,
  TenantModulesForm,
  TenantStatusCard,
} from '../tenants/[id]/tenant-forms';

export const metadata: Metadata = { title: 'Organisation settings · FLUX' };

/** The lab's own organisation (the super admin always works inside it): name, modules, access. */
export default async function OrganisationSettingsPage() {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;
  if (!session.tenant) redirect('/platform/no-organisation');
  const { id } = session.tenant;
  const { data: organisation } = await loadOrNotFound<TenantDto>(`/platform/tenants/${id}`);
  const { data: history } = await loadOrNotFound<AuditLogDto[]>(
    `/platform/tenants/${id}/audit-logs?pageSize=20`,
  );

  return (
    <>
      <PageHeader
        title="Organisation settings"
        description={
          <>
            {organisation.name} · {organisation.slug} · <StatusBadge status={organisation.status} />
          </>
        }
        actions={
          <Link className="btn" href="/platform/roles">
            Roles &amp; permissions
          </Link>
        }
      />
      <TenantDetailsForm tenant={organisation} />
      <TenantModulesForm tenant={organisation} />
      <TenantStatusCard tenant={organisation} />
      <section className="card">
        <h2 className="card-title">History</h2>
        <AuditTable entries={history} showEntity={false} linkEntities={false} />
      </section>
    </>
  );
}
