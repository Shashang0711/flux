import type { Metadata } from 'next';
import Link from 'next/link';
import type { CountryDto, CurrencyDto, GeoImportKind, PageMeta, PortDto } from '@flux/shared';
import { ActiveBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Forbidden } from '@/components/forbidden';
import { ActiveToggle } from '@/components/geo/active-toggle';
import { GeoImportButton } from '@/components/geo/geo-import';
import { ListTabs } from '@/components/list-tabs';
import { PageHeader } from '@/components/page-header';
import { Pagination, readParams } from '@/components/pagination';
import { loadOrNotFound, requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Countries & ports · FLUX' };

const BASE = '/platform/countries';
const TABS = [
  { key: 'countries', name: 'Countries' },
  { key: 'ports', name: 'Ports' },
  { key: 'currencies', name: 'Currencies' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const none = <span className="muted">—</span>;

/**
 * Countries, ports and currencies (super admin): platform-wide master data, the same for every
 * organisation, loaded and updated by spreadsheet import. Rows are deactivated, never deleted.
 */
export default async function CountriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;

  const params = readParams(await searchParams, ['tab', 'q', 'status', 'country', 'page'] as const);
  const tab: Tab = TABS.find((t) => t.key === params.tab)?.key ?? 'countries';
  const importKind: GeoImportKind = tab === 'ports' ? 'ports' : 'countries';

  return (
    <>
      <PageHeader
        title="Countries & ports"
        description="Countries with their phone codes and currencies, and ports (UN/LOCODE), shared by every organisation. Load and update them from a spreadsheet."
        actions={<GeoImportButton defaultKind={importKind} />}
      />
      <div className="stack">
        <ListTabs basePath={BASE} param="tab" active={tab} tabs={TABS} />
        {tab === 'countries' && <Countries params={params} />}
        {tab === 'ports' && <Ports params={params} />}
        {tab === 'currencies' && <Currencies q={params.q} />}
      </div>
    </>
  );
}

type Params = Record<'tab' | 'q' | 'status' | 'country' | 'page', string | undefined>;

function query(params: Params, keys: (keyof Params)[]): URLSearchParams {
  const out = new URLSearchParams({ pageSize: '50' });
  for (const key of keys) if (params[key]) out.set(key, params[key]!);
  return out;
}

function StatusSelect({ value }: { value?: string }) {
  return (
    <select className="select" name="status" defaultValue={value ?? ''} aria-label="Status">
      <option value="">All statuses</option>
      <option value="ACTIVE">Active</option>
      <option value="INACTIVE">Inactive</option>
    </select>
  );
}

async function Countries({ params }: { params: Params }) {
  const { data, meta } = await loadOrNotFound<CountryDto[]>(
    `/platform/countries?${query(params, ['q', 'status', 'page'])}`,
  );
  return (
    <>
      <form className="toolbar" role="search">
        <input type="hidden" name="tab" value="countries" />
        <input
          className="input"
          name="q"
          placeholder="Search name, country or currency code"
          defaultValue={params.q}
          aria-label="Search countries"
        />
        <StatusSelect value={params.status} />
        <button className="btn" type="submit">
          Filter
        </button>
      </form>
      <DataTable
        label="Countries"
        rows={data}
        rowKey={(c) => c.id}
        empty="No countries found. Import a country list to get started."
        columns={[
          {
            header: 'Country',
            primary: true,
            cell: (c) => (
              <>
                {c.name}
                <span className="cell-sub">
                  <code>{c.code}</code>
                </span>
              </>
            ),
          },
          { header: 'Phone code', cell: (c) => c.phoneCode ?? none },
          {
            header: 'Currency',
            cell: (c) =>
              c.currency ? (
                <>
                  <code>{c.currency.code}</code> {c.currency.name}
                </>
              ) : (
                none
              ),
          },
          {
            header: 'Ports',
            cell: (c) =>
              c.portCount > 0 ? (
                <Link href={`${BASE}?tab=ports&country=${c.code}`}>
                  {c.portCount.toLocaleString('en')}
                </Link>
              ) : (
                none
              ),
          },
          { header: 'Status', cell: (c) => <ActiveBadge active={c.isActive} /> },
          {
            header: 'Actions',
            actions: true,
            cell: (c) => (
              <ActiveToggle
                path={`/platform/countries/${c.id}`}
                isActive={c.isActive}
                name={c.name}
              />
            ),
          },
        ]}
      />
      <Pagination meta={meta as PageMeta} basePath={BASE} params={{ ...params, page: undefined }} />
    </>
  );
}

async function Ports({ params }: { params: Params }) {
  const { data, meta } = await loadOrNotFound<PortDto[]>(
    `/platform/ports?${query(params, ['q', 'status', 'country', 'page'])}`,
  );
  return (
    <>
      <form className="toolbar" role="search">
        <input type="hidden" name="tab" value="ports" />
        <input
          className="input"
          name="q"
          placeholder="Search port, city or UN/LOCODE"
          defaultValue={params.q}
          aria-label="Search ports"
        />
        <input
          className="input"
          name="country"
          placeholder="Country code, e.g. AE"
          defaultValue={params.country}
          aria-label="Country code"
          maxLength={2}
          pattern="[A-Za-z]{2}"
          title="Two-letter country code"
          style={{ maxWidth: 200 }}
        />
        <StatusSelect value={params.status} />
        <button className="btn" type="submit">
          Filter
        </button>
      </form>
      <DataTable
        label="Ports"
        rows={data}
        rowKey={(p) => p.id}
        empty="No ports found. Import countries, then a port list."
        columns={[
          {
            header: 'Port',
            primary: true,
            cell: (p) => (
              <>
                {p.name}
                <span className="cell-sub">{p.code ? <code>{p.code}</code> : 'No UN/LOCODE'}</span>
              </>
            ),
          },
          { header: 'City', cell: (p) => p.city ?? none },
          {
            header: 'Country',
            cell: (p) => (
              <>
                {p.country.name} <code>{p.country.code}</code>
              </>
            ),
          },
          { header: 'Status', cell: (p) => <ActiveBadge active={p.isActive} /> },
          {
            header: 'Actions',
            actions: true,
            cell: (p) => (
              <ActiveToggle path={`/platform/ports/${p.id}`} isActive={p.isActive} name={p.name} />
            ),
          },
        ]}
      />
      <Pagination meta={meta as PageMeta} basePath={BASE} params={{ ...params, page: undefined }} />
    </>
  );
}

async function Currencies({ q }: { q?: string }) {
  const { data: all } = await loadOrNotFound<CurrencyDto[]>('/platform/currencies');
  const term = q?.trim().toLowerCase();
  const rows = term
    ? all.filter((c) => c.code.toLowerCase().includes(term) || c.name.toLowerCase().includes(term))
    : all;
  return (
    <>
      <form className="toolbar" role="search">
        <input type="hidden" name="tab" value="currencies" />
        <input
          className="input"
          name="q"
          placeholder="Search code or name"
          defaultValue={q}
          aria-label="Search currencies"
        />
        <button className="btn" type="submit">
          Search
        </button>
      </form>
      <p className="muted" style={{ margin: 0 }}>
        Currencies come with the country import (Currency Code and Currency Name columns).
      </p>
      <DataTable
        label="Currencies"
        rows={rows}
        rowKey={(c) => c.id}
        empty="No currencies yet."
        columns={[
          { header: 'Code', cell: (c) => <code>{c.code}</code> },
          { header: 'Name', primary: true, cell: (c) => c.name },
          {
            header: 'Countries',
            cell: (c) =>
              c.countryCount > 0 ? (
                <Link href={`${BASE}?tab=countries&q=${c.code}`}>{c.countryCount}</Link>
              ) : (
                none
              ),
          },
        ]}
      />
      <div className="pager">
        <p>{rows.length === 1 ? '1 result' : `${rows.length} results`}</p>
      </div>
    </>
  );
}
