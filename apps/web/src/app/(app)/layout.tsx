import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { requireSession, serverApiFetch } from '@/lib/server-api';

/**
 * Every signed-in staff page: validates the session with the API, then renders the shell.
 * Client portal users have their own section (/client); the API refuses them staff routes.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  let session = await requireSession();
  if (session.client) redirect('/client');
  // The super admin always works inside the lab's own organisation (no switcher), so every
  // menu shows its data. The API opens it, creating it on first use.
  if (session.user.isPlatformAdmin && !session.tenant) {
    await serverApiFetch('/platform/enter-default', { method: 'POST' });
    session = await requireSession();
  }
  return <AppShell session={session}>{children}</AppShell>;
}
