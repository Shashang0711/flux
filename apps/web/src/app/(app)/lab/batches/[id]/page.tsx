import type { Metadata } from 'next';
import Link from 'next/link';
import type { AuditLogDto, BatchDto, LabReportSummaryDto } from '@flux/shared';
import { AuditTable } from '@/components/audit-table';
import { DataTable } from '@/components/data-table';
import { FieldValues, fieldSummary } from '@/components/field-values';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { FlagBadge } from '@/components/results';
import { SampleStatusBadge } from '@/components/sample-status';
import { loadOrNotFound, sessionWithPermission } from '@/lib/server-api';
import { ReportTable, UploadReportButton } from '../../reports/report-forms';

export const metadata: Metadata = { title: 'Batch · FLUX' };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, allowed } = await sessionWithPermission('batches.view');
  if (!allowed) return <Forbidden />;
  const { id } = await params;
  const { data: batch } = await loadOrNotFound<BatchDto>(`/samples/batches/${id}`);
  const batchFields = batch.fields.filter((f) => f.scope === 'BATCH');
  const sampleFields = batch.fields.filter((f) => f.scope === 'SAMPLE');
  const permissions = session.access.permissions;
  const canSeeReports = permissions.includes('lab-reports.view');
  const canUpload = permissions.includes('lab-reports.create');
  // Samples a new report could cover: results complete, not in a report yet.
  const reportReady = batch.samples.some((s) => s.status === 'RESULTS_ENTERED' && !s.labReport);
  const reports = canSeeReports
    ? (await loadOrNotFound<LabReportSummaryDto[]>(`/lab-reports?batchId=${id}&pageSize=50`)).data
    : [];
  const history = session.access.permissions.includes('audit-log.view')
    ? (await loadOrNotFound<AuditLogDto[]>(`/audit-logs?entityId=${id}&pageSize=20`)).data
    : null;

  return (
    <>
      <PageHeader
        title={`Batch ${batch.code}`}
        description={
          <span className="row">
            <span>{batch.serviceType.name}</span>
            <span>
              {batch.sampleCount} sample{batch.sampleCount === 1 ? '' : 's'}
            </span>
            <span>
              Registered{' '}
              {new Date(batch.registeredAt).toLocaleString('en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
              {batch.registeredBy ? ` by ${batch.registeredBy}` : ''}
            </span>
          </span>
        }
        back={{ href: '/lab/batches', label: 'Batches' }}
        actions={
          <Link className="btn btn-primary" href={`/lab/batches/${batch.id}/results`}>
            Results
          </Link>
        }
      />
      <div className="stack">
        {(batchFields.length > 0 || batch.notes) && (
          <section className="card">
            <h2 className="card-title">Batch details</h2>
            <FieldValues fields={batchFields} values={batch.values} />
            {batch.notes && <p style={{ marginBottom: 0 }}>{batch.notes}</p>}
          </section>
        )}
        <DataTable
          label="Samples"
          rows={batch.samples}
          rowKey={(s) => s.id}
          empty="No samples."
          columns={[
            {
              header: 'Sample',
              primary: true,
              cell: (s) => (
                <>
                  <Link href={`/lab/samples/${s.id}`}>
                    <code>{s.code}</code>
                  </Link>
                  <span className="cell-sub">
                    Kit {s.kit.code}
                    {s.kit.serialNumber ? ` · ${s.kit.serialNumber}` : ''}
                  </span>
                </>
              ),
            },
            {
              header: 'Vessel / client',
              cell: (s) => (
                <>
                  {s.vessel?.name ?? <span className="muted">No vessel</span>}
                  <span className="cell-sub">{s.client.name}</span>
                </>
              ),
            },
            { header: 'Details', cell: (s) => fieldSummary(sampleFields, s.values) || '—' },
            {
              header: 'Status',
              cell: (s) => (
                <SampleStatusBadge
                  status={s.status}
                  colour={s.colour}
                  reportStatus={s.labReport?.status}
                />
              ),
            },
            { header: 'Flag', cell: (s) => <FlagBadge flag={s.worstFlag} /> },
          ]}
        />
        {canSeeReports && (
          <section className="card">
            <div className="section-head">
              <h2 className="card-title">Lab reports</h2>
              {canUpload && reportReady && <UploadReportButton batch={batch} />}
            </div>
            <div className="stack">
              {reports.length > 0 && <ReportTable reports={reports} showBatch={false} />}
              {canUpload && !reportReady && (
                <p className="muted" style={{ margin: 0 }}>
                  A report can cover samples whose results are complete and that are not in a report
                  yet. None of this batch&apos;s samples are ready.
                </p>
              )}
              {reports.length === 0 && (!canUpload || reportReady) && (
                <p className="muted" style={{ margin: 0 }}>
                  No lab reports yet.
                </p>
              )}
            </div>
          </section>
        )}
        {history && (
          <section className="card">
            <h2 className="card-title">History</h2>
            <AuditTable entries={history} showEntity={false} linkEntities={false} />
          </section>
        )}
      </div>
    </>
  );
}
