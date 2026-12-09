import type { Metadata } from 'next';
import { MODULES, type MasterTypeDto, type ReferenceItemDto } from '@flux/shared';
import { Badge } from '@/components/badges';
import { Forbidden } from '@/components/forbidden';
import {
  AddMasterTypeButton,
  DeleteMasterTypeButton,
  EditMasterTypeButton,
} from '@/components/masters/master-type-forms';
import { MasterTypeTabs } from '@/components/masters/master-type-tabs';
import { MasterValues } from '@/components/masters/master-values';
import styles from '@/components/masters/masters.module.css';
import { PageHeader } from '@/components/page-header';
import { readParams } from '@/components/pagination';
import { loadOrNotFound, requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'FLUX defaults · FLUX' };

const BASE = '/platform/masters';

/**
 * Masters (super admin): every kind of dropdown value in FLUX (Status, Priority, Vessel Type,
 * Contact Type, ...) on one page. Master types and their values are data: add, edit, delete.
 */
export default async function MastersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;

  const params = readParams(await searchParams, ['type', 'q'] as const);
  const { data: types } = await loadOrNotFound<MasterTypeDto[]>('/platform/master-types');

  if (types.length === 0) {
    return (
      <>
        <PageHeader
          title="FLUX defaults"
          description="Dropdown values used across FLUX, grouped by master type."
          actions={<AddMasterTypeButton basePath={BASE} />}
        />
        <p className="card muted">No master types yet. Add the first one.</p>
      </>
    );
  }

  const type = types.find((t) => t.key === params.type) ?? types[0]!;
  const { data: all } = await loadOrNotFound<ReferenceItemDto[]>(
    `/platform/reference-data/${type.key}`,
  );
  const q = params.q?.trim().toLowerCase();
  const items = q
    ? all.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.code.toLowerCase().includes(q) ||
          (i.groupName ?? '').toLowerCase().includes(q),
      )
    : all;
  const moduleName = type.module
    ? (MODULES.find((m) => m.key === type.module)?.name ?? type.module)
    : null;

  return (
    <div className={styles.page}>
      <PageHeader
        title="FLUX defaults"
        description="Dropdown values used across FLUX, grouped by master type. Organisations get these values and can hide the ones they don’t use."
        actions={<AddMasterTypeButton basePath={BASE} />}
      />
      <div className={styles.layout}>
        <MasterTypeTabs types={types} current={type.key} basePath={BASE} />
        <section key={type.key} className={styles.values} aria-label={type.name}>
          <h2 style={{ margin: '0 0 12px' }}>{type.name}</h2>
          <div className={styles.toolbar}>
            <form role="search" className="row" style={{ gap: 8 }}>
              <input type="hidden" name="type" value={type.key} />
              <input
                className="input"
                name="q"
                placeholder={`Search ${type.name.toLowerCase()}`}
                defaultValue={params.q}
                aria-label="Search values"
              />
              <button className="btn" type="submit">
                Search
              </button>
            </form>
            <span style={{ flex: 1 }} />
            <EditMasterTypeButton type={type} basePath={BASE} />
            <DeleteMasterTypeButton type={type} basePath={BASE} />
          </div>
          <p className={styles.typeMeta}>
            <code>{type.key}</code>
            {type.isSystem && <Badge tone="brand">Used by FLUX</Badge>}
            {!type.isActive && <Badge>Inactive</Badge>}
            {type.supportsGrouping && <Badge>Grouping</Badge>}
            {type.usesCategories && <Badge>Categories</Badge>}
            <span className="muted">
              {moduleName ? `${moduleName} module` : 'Every organisation'}
              {type.description ? ` · ${type.description}` : ''}
            </span>
          </p>
          <MasterValues
            mode="platform"
            apiPath={`/platform/reference-data/${type.key}`}
            type={type}
            items={items}
            canManage
          />
        </section>
      </div>
    </div>
  );
}
