import { redirect } from 'next/navigation';

/** New roles are created in a drawer on the roles list. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/platform/tenants/${id}/roles?new=1`);
}
