'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import type { ErrorBody } from '@flux/shared';
import { currentDrawer } from '@/components/drawer';
import { toast } from '@/components/toaster';
import { ApiError } from '@/lib/api';
import { errorMessage, fieldErrors } from '@/lib/form-errors';

export interface MutationState {
  pending: boolean;
  /** Form-level message (also set when there are field errors). */
  error: string | null;
  /** Field-level messages keyed by path, e.g. "email" or "admin.email". */
  fields: Record<string, string>;
  /** The API's full error body (code, details…), for errors that carry extra data. */
  errorBody: ErrorBody | null;
  /** Message after the last success, if one was given. */
  success: string | null;
}

const IDLE: MutationState = {
  pending: false,
  error: null,
  fields: {},
  errorBody: null,
  success: null,
};

/**
 * Runs an API call from a form or button, tracks pending/error state and refreshes the
 * server-rendered page afterwards so it shows fresh data. Inside a drawer, a success closes the
 * drawer and confirms with a toast (keepOpen: true opts out).
 */
export function useMutation() {
  const router = useRouter();
  const [state, setState] = useState<MutationState>(IDLE);

  const run = useCallback(
    async <T>(
      action: () => Promise<T>,
      options: {
        success?: string;
        onSuccess?: (result: T) => void;
        refresh?: boolean;
        keepOpen?: boolean;
      } = {},
    ): Promise<T | undefined> => {
      // Looked up now, not from context: the hook may be called outside the drawer its form is in.
      const drawer = currentDrawer();
      setState({ ...IDLE, pending: true });
      try {
        const result = await action();
        setState({ ...IDLE, success: options.success ?? null });
        options.onSuccess?.(result);
        if (drawer && !options.keepOpen) {
          drawer.close();
          toast(options.success ?? 'Saved');
        }
        if (options.refresh !== false) router.refresh();
        return result;
      } catch (err) {
        setState({
          ...IDLE,
          error: errorMessage(err),
          fields: fieldErrors(err),
          errorBody: err instanceof ApiError ? err.body : null,
        });
        return undefined;
      }
    },
    [router],
  );

  return { ...state, run };
}
