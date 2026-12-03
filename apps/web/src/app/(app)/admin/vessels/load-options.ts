import 'server-only';
import type {
  ClientSummaryDto,
  CustomFieldDefinitionDto,
  ReferenceItemDto,
  SessionInfo,
} from '@flux/shared';
import { loadOrNotFound } from '@/lib/server-api';
import type { ClientLinkOptions } from '@/components/client-link-fields';
import type { VesselFormOptions } from './vessel-form';

/** Dropdown choices (usable reference items) and custom fields for the vessel forms. */
export async function loadVesselFormOptions(): Promise<VesselFormOptions> {
  const [types, classes, customFields] = await Promise.all([
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/vessel-type'),
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/classification-society'),
    loadOrNotFound<CustomFieldDefinitionDto[]>('/custom-fields?entity=vessel'),
  ]);
  return {
    vesselTypes: types.data,
    classificationSocieties: classes.data,
    customFields: customFields.data,
  };
}

/**
 * Clients and relationship types for linking a new vessel to a client (design pack: Client and
 * Fleet dropdowns on Create New Ship); null when this user cannot see clients.
 */
export async function loadVesselLinkOptions(
  session: SessionInfo,
): Promise<ClientLinkOptions | null> {
  if (
    !session.modules.includes('clients') ||
    !session.access.permissions.includes('clients.view')
  ) {
    return null;
  }
  const [clients, relationshipTypes] = await Promise.all([
    loadOrNotFound<ClientSummaryDto[]>('/clients?status=ACTIVE&pageSize=100'),
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/vessel-relationship-type'),
  ]);
  return { clients: clients.data, relationshipTypes: relationshipTypes.data };
}
