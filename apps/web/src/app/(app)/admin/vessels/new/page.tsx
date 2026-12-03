import { redirect } from 'next/navigation';

/** New vessels are created in a drawer on the vessels list. */
export default function Page() {
  redirect('/admin/vessels?new=1');
}
