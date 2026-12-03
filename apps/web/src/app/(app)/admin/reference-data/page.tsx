import type { Metadata } from 'next';
import type { MasterTypeDto, ReferenceItemDto } from '@flux/shared';
import { Forbidden } from '@/components/forbidden';
import { MasterTypeSelect } from '@/components/masters/master-type-forms';
import { MasterValues } from '@/components/masters/master-values';
import styles from '@/components/masters/masters.module.css';
import { PageHeader } from '@/components/page-header';
import { readParams } from '@/components/pagination';
import { loadOrNotFound, sessionWithPermission } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Reference data · FLUX' };

const BASE = '/admin/reference-data';

/** The organisation's view of Masters: FLUX values (hide/show) plus its own values. */
export default async function ReferenceDataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { allowed } = await sessionWithPermission('reference-data.view');
  if (!allowed) return <Forbidden />;

  const { data: types } = await loadOrNotFound<MasterTypeDto[]>('/reference-data');
  if (types.length === 0) {
    return (
      <>
        <PageHeader title="Reference data" />
        <p className="card muted">No lists are available to your organisation yet.</p>
      </>
    );
  }
  const params = readParams(await searchParams, ['type', 'list'] as const);
  const requested = params.type ?? params.list;
  const type = types.find((t) => t.key === requested) ?? types[0]!;
  const { data: items } = await loadOrNotFound<ReferenceItemDto[]>(
    `/reference-data/${type.key}?view=all`,
  );

  return (
    <>
      <PageHeader
        title="Reference data"
        description="FLUX provides standard values for each list. Hide the ones you don’t use and add your own."
      />
      <div className={styles.toolbar}>
        <label className="stack" style={{ gap: 6 }}>
          <span className="field-label">List</span>
          <MasterTypeSelect types={types} current={type.key} basePath={BASE} />
        </label>
      </div>
      {type.description && (
        <p className="muted" style={{ marginTop: 0 }}>
          {type.description}
        </p>
      )}
      <MasterValues
        mode="tenant"
        apiPath={`/reference-data/${type.key}`}
        type={type}
        items={items}
        canManage
      />
    </>
  );
}
