import { redirect } from 'next/navigation';

/** Organisation details moved to Organisation settings. */
export default function TenantPage() {
  redirect('/platform/organisation');
}
