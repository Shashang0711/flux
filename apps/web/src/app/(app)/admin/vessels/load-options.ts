import 'server-only';
import type {
  CountryOptionDto,
  CustomFieldDefinitionDto,
  ReferenceItemDto,
  SessionInfo,
} from '@flux/shared';
import { loadOrNotFound } from '@/lib/server-api';
import type { ClientLinkOptions } from '@/components/client-link-fields';
import type { VesselFormOptions } from './vessel-form';

/** Dropdown choices (usable reference items) and custom fields for the vessel forms. */
export async function loadVesselFormOptions(session: SessionInfo): Promise<VesselFormOptions> {
  const [types, classes, countries, customFields] = await Promise.all([
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/vessel-type'),
    loadOrNotFound<ReferenceItemDto[]>('/reference-data/classification-society'),
    loadOrNotFound<CountryOptionDto[]>('/geo/countries'),
    loadOrNotFound<CustomFieldDefinitionDto[]>('/custom-fields?entity=vessel'),
  ]);
  return {
    vesselTypes: types.data,
    classificationSocieties: classes.data,
    countries: countries.data,
    customFields: customFields.data,
    canAddFields: session.access.permissions.includes('custom-fields.create'),
  };
}

/**
 * Relationship types for linking a vessel to a client (design pack: Client and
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
  const { data: relationshipTypes } = await loadOrNotFound<ReferenceItemDto[]>(
    '/reference-data/vessel-relationship-type',
  );
  return { relationshipTypes };
}
