import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Forbidden } from '@/components/forbidden';
import { PageHeader } from '@/components/page-header';
import { requireSession } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Choose an organisation · FLUX' };

/**
 * Shown to the super admin when they open a tenant screen (Clients, Samples, Users, ...)
 * while no organisation exists or none is chosen yet.
 */
export default async function NoOrganisationPage() {
  const session = await requireSession();
  if (!session.user.isPlatformAdmin) return <Forbidden />;
  if (session.tenant) redirect('/');
  return (
    <>
      <PageHeader
        title="Choose an organisation"
        description="Clients, vessels, samples, lab setup and administration belong to the lab’s organisation, which could not be opened. Reload the page to try again."
      />
      <div className="card stack">
        <p style={{ margin: 0 }}>
          Once an organisation exists, FLUX opens it for you automatically and every menu shows its
          data.
        </p>
        <div className="form-actions">
          <Link className="btn btn-primary" href="/">
            Reload
          </Link>
        </div>
      </div>
    </>
  );
}
