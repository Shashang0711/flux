'use client';

import { toast } from '@/components/toaster';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';

/** Activates or deactivates a country, port or currency: the alternative to deleting one in use. */
export function ActiveToggle({
  path,
  isActive,
  name,
}: {
  /** e.g. /platform/ports/<id> */
  path: string;
  isActive: boolean;
  name: string;
}) {
  const { pending, error, run } = useMutation();
  return (
    <>
      <button
        type="button"
        className="btn btn-sm"
        disabled={pending}
        aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${name}`}
        onClick={() =>
          run(
            () =>
              apiFetch(path, { method: 'PATCH', body: JSON.stringify({ isActive: !isActive }) }),
            { onSuccess: () => toast(`${name} ${isActive ? 'deactivated' : 'activated'}`) },
          )
        }
      >
        {isActive ? 'Deactivate' : 'Activate'}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
