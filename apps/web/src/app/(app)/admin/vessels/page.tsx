import type { Metadata } from 'next';
import Link from 'next/link';
import type { PageMeta, ReferenceItemDto, VesselSummaryDto } from '@flux/shared';
import { Badge, StatusBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Drawer } from '@/components/drawer';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { Pagination, readParams } from '@/components/pagination';
import { loadOrNotFound, sessionWithPermission } from '@/lib/server-api';
import { AssignClient } from './assign-client';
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
  const { permissions } = session.access;
  const canManage = permissions.includes('vessels.create');
  const canAssign = permissions.includes('vessels.edit');
  const usesClients = session.modules.includes('clients');

  const params = readParams(await searchParams, [
    'q',
    'status',
    'vesselTypeId',
    'assignment',
    'page',
    'new',
  ] as const);
  const { new: openNew, ...filters } = params;
  const query = new URLSearchParams({ pageSize: '20' });
  Object.entries(filters).forEach(([key, value]) => value && query.set(key, value));
  const [{ data: vessels, meta }, { data: types }, formOptions, linkOptions] = await Promise.all([
    loadOrNotFound<VesselSummaryDto[]>(`/vessels?${query}`),
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/vessel-type'),
    canManage ? loadVesselFormOptions(session) : null,
    canManage || canAssign ? loadVesselLinkOptions(session) : null,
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
          {usesClients && (
            <select
              className="select"
              name="assignment"
              defaultValue={params.assignment ?? ''}
              aria-label="Client assignment"
            >
              <option value="">With or without a client</option>
              <option value="assigned">Assigned to a client</option>
              <option value="unassigned">Not assigned</option>
            </select>
          )}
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
            { header: 'Flag', cell: (v) => v.flag?.name ?? <span className="muted">—</span> },
            ...(usesClients
              ? [
                  {
                    header: 'Client',
                    cell: (v: VesselSummaryDto) =>
                      v.clients[0] ? (
                        <>
                          {permissions.includes('clients.view') ? (
                            <Link href={`/admin/clients/${v.clients[0].id}`}>
                              {v.clients[0].name}
                            </Link>
                          ) : (
                            v.clients[0].name
                          )}
                          {v.clients.length > 1 && (
                            <span className="cell-sub">and {v.clients.length - 1} more</span>
                          )}
                        </>
                      ) : (
                        <Badge tone="warn">Not assigned</Badge>
                      ),
                  },
                ]
              : []),
            { header: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
            ...(canAssign && linkOptions
              ? [
                  {
                    header: 'Actions',
                    actions: true,
                    cell: (v: VesselSummaryDto) =>
                      v.clients.length === 0 &&
                      v.status === 'ACTIVE' && <AssignClient vessel={v} options={linkOptions} />,
                  },
                ]
              : []),
          ]}
        />
        <Pagination meta={meta as PageMeta} basePath="/admin/vessels" params={params} />
      </div>
    </>
  );
}
