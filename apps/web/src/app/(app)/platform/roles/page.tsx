import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/server-api';

/** Roles of the lab's organisation (there is one organisation, so no choice to make). */
export default async function PlatformRolesPage() {
  const session = await requireSession();
  redirect(
    session.tenant ? `/platform/tenants/${session.tenant.id}/roles` : '/platform/no-organisation',
  );
}
