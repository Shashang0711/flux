import type { CustomFieldDefinitionDto, VesselDto } from '@flux/shared';
import { DetailList, DetailsCard, customFieldDetails } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import { VesselForm, type VesselFormOptions } from '../vessel-form';

const number = (value: number | null, unit = '') =>
  value === null ? null : `${value.toLocaleString('en-GB')}${unit}`;

/** The vessel's master record, read-only; editors change it in a drawer. */
export function VesselGeneral({
  vessel,
  options,
  customFields,
}: {
  vessel: VesselDto;
  /** Form choices; null when the user cannot edit. */
  options: VesselFormOptions | null;
  customFields: CustomFieldDefinitionDto[];
}) {
  return (
    <DetailsCard
      title="General"
      edit={
        options && (
          <Drawer title={`Edit ${vessel.name}`} label="Edit" icon="edit" size="lg">
            <VesselForm vessel={vessel} options={options} />
          </Drawer>
        )
      }
    >
      <DetailList
        items={[
          { label: 'Vessel name', value: vessel.name },
          { label: 'IMO number', value: vessel.imoNumber },
          { label: 'Previous name', value: vessel.previousName },
          { label: 'Call sign', value: vessel.callSign },
          { label: 'Vessel type', value: vessel.vesselType?.name },
          { label: 'Classification society', value: vessel.classificationSociety?.name },
          { label: 'Year built', value: vessel.yearBuilt },
          { label: 'Gross tonnage', value: number(vessel.grossTonnage) },
          { label: 'Deadweight', value: number(vessel.deadweight, ' t') },
          { label: 'Flag', value: vessel.flag?.name },
          {
            label: 'Port of registry',
            value:
              vessel.registryPort &&
              (vessel.registryPort.code
                ? `${vessel.registryPort.name} (${vessel.registryPort.code})`
                : vessel.registryPort.name),
          },
          ...customFieldDetails(customFields, vessel.customFields),
        ]}
      />
    </DetailsCard>
  );
}
