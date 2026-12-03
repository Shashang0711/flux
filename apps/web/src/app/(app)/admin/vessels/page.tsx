import type { Metadata } from 'next';
import Link from 'next/link';
import type { PageMeta, ReferenceItemDto, VesselSummaryDto } from '@flux/shared';
import { StatusBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Drawer } from '@/components/drawer';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { Pagination, readParams } from '@/components/pagination';
import { loadOrNotFound, sessionWithPermission } from '@/lib/server-api';
import { loadVesselFormOptions, loadVesselLinkOptions } from './load-options';
import { VesselForm } from './vessel-form';

export const metadata: Metadata = { title: 'Vessels · FLUX' };

export default async function VesselsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, allowed } = await sessionWithPermission('vessels.view');
  if (!allowed) return <Forbidden />;
  const canManage = session.access.permissions.includes('vessels.create');

  const params = readParams(await searchParams, [
    'q',
    'status',
    'vesselTypeId',
    'page',
    'new',
  ] as const);
  const { new: openNew, ...filters } = params;
  const query = new URLSearchParams({ pageSize: '20' });
  Object.entries(filters).forEach(([key, value]) => value && query.set(key, value));
  const [{ data: vessels, meta }, { data: types }, formOptions, linkOptions] = await Promise.all([
    loadOrNotFound<VesselSummaryDto[]>(`/vessels?${query}`),
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/vessel-type'),
    canManage ? loadVesselFormOptions() : null,
    canManage ? loadVesselLinkOptions(session) : null,
  ]);

  return (
    <>
      <PageHeader
        title="Vessels"
        description="Vessel master records. Each physical ship is registered once."
        actions={
          formOptions && (
            <Drawer
              title="New vessel"
              description="A vessel code (VS-00001, …) is assigned automatically. You can link it to a client and fleet now, or later."
              label="New vessel"
              buttonClassName="btn btn-primary"
              icon="plus"
              size="lg"
              defaultOpen={openNew === '1'}
              clearParamOnClose="new"
            >
              <VesselForm options={formOptions} linkOptions={linkOptions} />
            </Drawer>
          )
        }
      />
      <div className="stack">
        <form className="toolbar" role="search">
          <input
            className="input"
            name="q"
            placeholder="Name, previous name, IMO or vessel code"
            defaultValue={params.q}
            aria-label="Search vessels"
          />
          <select
            className="select"
            name="vesselTypeId"
            defaultValue={params.vesselTypeId ?? ''}
            aria-label="Vessel type"
          >
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            name="status"
            defaultValue={params.status ?? ''}
            aria-label="Status"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <button className="btn" type="submit">
            Filter
          </button>
        </form>
        <DataTable
          label="Vessels"
          rows={vessels}
          rowKey={(v) => v.id}
          empty="No vessels found."
          columns={[
            {
              header: 'Vessel',
              primary: true,
              cell: (v) => (
                <>
                  <Link href={`/admin/vessels/${v.id}`}>{v.name}</Link>
                  <span className="cell-sub">
                    <code>{v.code}</code>
                  </span>
                </>
              ),
            },
            { header: 'IMO', cell: (v) => v.imoNumber ?? <span className="muted">—</span> },
            { header: 'Type', cell: (v) => v.vesselType?.name ?? <span className="muted">—</span> },
            { header: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
          ]}
        />
        <Pagination meta={meta as PageMeta} basePath="/admin/vessels" params={params} />
      </div>
    </>
  );
}
