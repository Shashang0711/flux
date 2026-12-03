import { redirect } from 'next/navigation';

/** There is one organisation (the lab's); it is created automatically. */
export default function NewTenantPage() {
  redirect('/platform/organisation');
}
