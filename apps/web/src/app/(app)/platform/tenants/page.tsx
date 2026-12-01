import { redirect } from 'next/navigation';

/** There is one organisation (the lab's): Tenants became Organisation settings. */
export default function TenantsPage() {
  redirect('/platform/organisation');
}
