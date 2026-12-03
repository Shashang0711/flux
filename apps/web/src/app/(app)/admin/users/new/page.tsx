import { redirect } from 'next/navigation';

/** New users are created in a drawer on the users list. */
export default function Page() {
  redirect('/admin/users?new=1');
}
