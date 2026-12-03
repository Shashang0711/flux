'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Icon } from './icons';

export function LogoutButton({
  className,
  compact = false,
}: {
  className?: string;
  /** Icon only (the label becomes its accessible name and tooltip). */
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  const label = pending ? 'Signing out…' : 'Sign out';
  return (
    <button
      type="button"
      className={className}
      onClick={logout}
      disabled={pending}
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
    >
      <Icon name="logout" size={compact ? 18 : 16} />
      {!compact && label}
    </button>
  );
}
