import { redirect } from 'next/navigation';

/** New service types are created in a drawer on the service types list. */
export default function Page() {
  redirect('/admin/lab/service-types?new=1');
}
