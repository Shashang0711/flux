import { redirect } from 'next/navigation';

/** New airway bills are created in a drawer on the receiving list. */
export default function Page() {
  redirect('/lab/receiving?new=1');
}
