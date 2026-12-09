import type { Metadata } from 'next';
import type { MasterTypeDto, ReferenceItemDto } from '@flux/shared';
import { Forbidden } from '@/components/forbidden';
import { MasterTypeTabs } from '@/components/masters/master-type-tabs';
import { MasterValues } from '@/components/masters/master-values';
import styles from '@/components/masters/masters.module.css';
import { PageHeader } from '@/components/page-header';
import { readParams } from '@/components/pagination';
import { loadOrNotFound, sessionWithPermission } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Organisation lists · FLUX' };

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
        <PageHeader title="Organisation lists" />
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
    <div className={styles.page}>
      <PageHeader
        title="Organisation lists"
        description="FLUX provides standard values for each list. Hide the ones you don’t use and add your own."
      />
      <div className={styles.layout}>
        <MasterTypeTabs types={types} current={type.key} basePath={BASE} />
        <section key={type.key} className={styles.values} aria-label={type.name}>
          <h2 style={{ margin: '0 0 12px' }}>{type.name}</h2>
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
        </section>
      </div>
    </div>
  );
}
