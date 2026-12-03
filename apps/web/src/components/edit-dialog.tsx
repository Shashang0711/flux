'use client';

import type { ReactNode } from 'react';
import { Drawer } from './drawer';

/**
 * A button that opens its form in a drawer (see Drawer). Kept for the many row editors that use
 * it; new code can use Drawer directly.
 */
export function EditDialog({
  title,
  label = 'Edit',
  size,
  children,
}: {
  title: string;
  label?: string;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
}) {
  return (
    <Drawer title={title} label={label} size={size}>
      {children}
    </Drawer>
  );
}
