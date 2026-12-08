'use client';

import type { FormEvent } from 'react';
import type { VesselSummaryDto } from '@flux/shared';
import {
  ClientLinkFields,
  clientLinkPayload,
  type ClientLinkOptions,
} from '@/components/client-link-fields';
import { Drawer } from '@/components/drawer';
import { FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';

/** Vessel list: gives a vessel without a client its first (so primary) client. */
export function AssignClient({
  vessel,
  options,
}: {
  vessel: VesselSummaryDto;
  options: ClientLinkOptions;
}) {
  return (
    <Drawer
      title={`Assign ${vessel.name} to a client`}
      description="It becomes the vessel’s primary client."
      label="Assign"
      buttonClassName="btn btn-sm"
    >
      <AssignClientForm vessel={vessel} options={options} />
    </Drawer>
  );
}

function AssignClientForm({
  vessel,
  options,
}: {
  vessel: VesselSummaryDto;
  options: ClientLinkOptions;
}) {
  const { pending, error, fields, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = clientLinkPayload(new FormData(event.currentTarget));
    if (!link) return;
    const { clientId, relationshipTypeId, fleetId, startDate } = link;
    await run(
      () =>
        apiFetch(`/clients/${clientId}/vessels`, {
          method: 'POST',
          body: JSON.stringify({ vesselIds: [vessel.id], relationshipTypeId, fleetId, startDate }),
        }),
      { success: `${vessel.name} assigned` },
    );
  }
  return (
    // Browser validation stays on: the client is required.
    <form className="form" onSubmit={onSubmit}>
      <ClientLinkFields options={options} fields={fields} showPrimary={false} />
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Assigning…' : 'Assign to client'}
        </button>
      </div>
    </form>
  );
}
