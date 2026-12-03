import { redirect } from 'next/navigation';

/** New clients are created in a drawer on the clients list. */
export default function Page() {
  redirect('/admin/clients?new=1');
}
