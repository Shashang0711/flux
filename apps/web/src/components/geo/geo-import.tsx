'use client';

import { useState } from 'react';
import {
  GEO_IMPORT_COLUMNS,
  MAX_GEO_IMPORT_BYTES,
  toCsv,
  type GeoImportKind,
  type GeoImportResultDto,
  type GeoImportRowDto,
} from '@flux/shared';
import { DataTable } from '@/components/data-table';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { toast } from '@/components/toaster';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { formatBytes } from '@/lib/files';
import styles from './geo.module.css';

const ACCEPT = [
  '.xlsx',
  '.csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
].join(',');

const KIND_NAMES: Record<GeoImportKind, string> = { countries: 'Countries', ports: 'Ports' };
const n = (value: number) => value.toLocaleString('en');

/** The Import button and its drawer: choose a list and a file, check it, then import. */
export function GeoImportButton({ defaultKind }: { defaultKind: GeoImportKind }) {
  return (
    <Drawer
      title="Import countries or ports"
      description="Upload an Excel workbook (.xlsx) or CSV. The file is checked first; nothing is saved until you import."
      label="Import"
      buttonClassName="btn btn-primary"
      icon="plus"
      size="xl"
    >
      <GeoImportForm defaultKind={defaultKind} />
    </Drawer>
  );
}

function GeoImportForm({ defaultKind }: { defaultKind: GeoImportKind }) {
  const [kind, setKind] = useState<GeoImportKind>(defaultKind);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  /** The last check (dry run) of this file and list, or the import's result. */
  const [result, setResult] = useState<GeoImportResultDto | null>(null);
  const { pending, error, run } = useMutation();

  const reset = () => {
    setResult(null);
    setFileError(undefined);
  };

  const send = async (dryRun: boolean) => {
    const query = new URLSearchParams({ dryRun: String(dryRun), name: file!.name });
    const response = await apiFetch<GeoImportResultDto>(`/platform/geo-imports/${kind}?${query}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    return response.data;
  };

  const check = () => {
    if (!file) return setFileError('Choose a file to import');
    if (file.size > MAX_GEO_IMPORT_BYTES) {
      return setFileError(`Files can be at most ${formatBytes(MAX_GEO_IMPORT_BYTES)}`);
    }
    void run(() => send(true), { keepOpen: true, refresh: false, onSuccess: setResult });
  };

  const save = () =>
    run(() => send(false), {
      keepOpen: true,
      onSuccess: (r) => {
        setResult(r);
        toast(`${KIND_NAMES[kind]}: ${n(r.created)} added, ${n(r.updated)} updated`);
      },
    });

  const toImport = result ? result.created + result.updated : 0;

  return (
    <div className="stack">
      <Field label="List" htmlFor="geo-import-kind">
        <select
          id="geo-import-kind"
          className="select"
          value={kind}
          disabled={pending}
          onChange={(e) => {
            setKind(e.target.value as GeoImportKind);
            reset();
          }}
        >
          <option value="countries">Countries (with phone codes and currencies)</option>
          <option value="ports">Ports</option>
        </select>
      </Field>

      <div>
        <p className="field-label" style={{ margin: '0 0 4px' }}>
          Columns, matched by header name (others are ignored)
        </p>
        <ul className={styles.columns}>
          {GEO_IMPORT_COLUMNS[kind].map((c) => (
            <li key={c.key}>
              <strong>{c.label}</strong>
              {c.required ? ' (required)' : ''} <span className="muted">· {c.hint}</span>
            </li>
          ))}
        </ul>
        {kind === 'ports' && (
          <p className="muted" style={{ fontSize: '0.86rem', margin: '6px 0 0' }}>
            Import countries first. Port names repeat within a country, so give the Port Code
            wherever you have it; a row without one updates the port with that name, if there is
            only one.
          </p>
        )}
      </div>

      <Field
        label="File"
        htmlFor="geo-import-file"
        hint={
          file
            ? `${file.name} · ${formatBytes(file.size)}`
            : `.xlsx or .csv, up to ${formatBytes(MAX_GEO_IMPORT_BYTES)}. In a workbook, the first sheet with these columns is used.`
        }
        error={fileError}
      >
        <input
          id="geo-import-file"
          className="input"
          type="file"
          accept={ACCEPT}
          disabled={pending}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            reset();
          }}
        />
      </Field>

      <FormStatus error={error} />

      {result && <ImportResult result={result} />}

      <div className={styles.actions}>
        {(!result || !result.dryRun) && (
          <button type="button" className="btn" disabled={pending || !file} onClick={check}>
            {pending ? 'Checking…' : result ? 'Check another file' : 'Check file'}
          </button>
        )}
        {result?.dryRun && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || toImport === 0}
              onClick={save}
            >
              {pending
                ? 'Importing…'
                : `Import ${n(toImport)} row${toImport === 1 ? '' : 's'}` +
                  (result.errors ? ` · skip ${n(result.errors)}` : '')}
            </button>
            <button type="button" className="btn" disabled={pending} onClick={check}>
              Check again
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<GeoImportRowDto['status'], { text: string; tone: string }> = {
  created: { text: 'New', tone: 'badge-ok' },
  updated: { text: 'Changed', tone: 'badge-brand' },
  error: { text: 'Skipped', tone: 'badge-bad' },
};

function downloadErrors(result: GeoImportResultDto) {
  const rows = result.rows.filter((r) => r.status === 'error');
  const csv = toCsv([
    ['Row', 'Record', 'Problem'],
    ...rows.map((r) => [r.row, r.label, r.message]),
  ]);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${result.kind}-import-skipped-rows.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function ImportResult({ result }: { result: GeoImportResultDto }) {
  const what = result.kind === 'countries' ? 'countries' : 'ports';
  const stats: [string, number][] = [
    ['Rows', result.totalRows],
    ['New', result.created],
    ['Changed', result.updated],
    ['Unchanged', result.unchanged],
    ['Skipped', result.errors],
  ];
  if (result.kind === 'countries') stats.push(['New currencies', result.currenciesCreated]);

  return (
    <section className="stack" aria-label={result.dryRun ? 'Check result' : 'Import result'}>
      {result.dryRun ? (
        <p className="alert" role="status" style={{ margin: 0 }}>
          Checked{result.sheet ? ` sheet “${result.sheet}”` : ''}: nothing has been saved yet.
        </p>
      ) : (
        <p className="alert alert-success" role="status" style={{ margin: 0 }}>
          Imported{result.sheet ? ` from sheet “${result.sheet}”` : ''}: {n(result.created)} added,{' '}
          {n(result.updated)} updated
          {result.errors ? `, ${n(result.errors)} rows skipped` : ''}.
        </p>
      )}

      <div className={styles.stats}>
        {stats.map(([label, value]) => (
          <div key={label} className={styles.stat}>
            <span className={styles.statValue}>{n(value)}</span>
            <span className={styles.statLabel}>{label}</span>
          </div>
        ))}
      </div>

      {result.errors > 0 && (
        <p className="alert alert-warn" style={{ margin: 0 }}>
          {n(result.errors)} row
          {result.errors === 1 ? ' has a problem and is' : 's have problems and are'} skipped; the
          other rows {result.dryRun ? 'can still be' : 'were'} imported. Fix them in the file and
          import it again.
        </p>
      )}
      {result.notInFile > 0 && (
        <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
          {n(result.notInFile)} active {what} in FLUX are not in this file. Imports never remove
          anything: deactivate {what} that are no longer used from the list.
        </p>
      )}

      {result.rows.length > 0 && (
        <>
          <div className={styles.actions}>
            <strong style={{ fontSize: '0.9rem' }}>
              {result.rowsTruncated
                ? `First ${n(result.rows.length)} rows with problems or changes`
                : 'Rows with problems or changes'}
            </strong>
            {result.errors > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => downloadErrors(result)}>
                Download skipped rows (CSV)
              </button>
            )}
          </div>
          <div className={styles.rows}>
            <DataTable
              label="Import rows"
              rows={result.rows}
              rowKey={(r) => String(r.row)}
              empty="—"
              columns={[
                { header: 'Row', cell: (r) => r.row },
                { header: 'Record', primary: true, cell: (r) => r.label || '—' },
                {
                  header: 'Result',
                  cell: (r) => (
                    <span className={`badge ${STATUS_LABEL[r.status].tone}`}>
                      {STATUS_LABEL[r.status].text}
                    </span>
                  ),
                },
                {
                  header: 'Details',
                  cell: (r) =>
                    r.message ?? (r.changes.length ? `Changes ${r.changes.join(', ')}` : ''),
                },
              ]}
            />
          </div>
        </>
      )}
    </section>
  );
}
