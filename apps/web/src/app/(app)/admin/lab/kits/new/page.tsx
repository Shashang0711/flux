import { redirect } from 'next/navigation';

/** New kits are created in a drawer on the kits list. */
export default function Page() {
  redirect('/admin/lab/kits?new=1');
}
