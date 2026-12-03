import type { ReactNode } from 'react';
import {
  formatCustomFieldValue,
  type CustomFieldDefinitionDto,
  type CustomFieldValues,
} from '@flux/shared';

export interface DetailItem {
  label: string;
  /** Empty values (null, undefined, '') show as a dash. */
  value: ReactNode;
  /** Spans both columns (notes, long text). */
  wide?: boolean;
}

/** Read-only label/value pairs (two columns from tablet width). */
export function DetailList({ items }: { items: DetailItem[] }) {
  return (
    <dl className="details">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? 'details-wide' : undefined}>
          <dt>{item.label}</dt>
          <dd>
            {item.value === null || item.value === undefined || item.value === '' ? (
              <span className="muted">—</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A record's custom fields (active definitions, in order) as detail items. */
export function customFieldDetails(
  definitions: CustomFieldDefinitionDto[],
  values: CustomFieldValues,
): DetailItem[] {
  return definitions
    .filter((d) => d.isActive)
    .map((d) => ({
      label: d.label,
      value: values[d.key] === undefined ? null : formatCustomFieldValue(d, values[d.key]),
    }));
}

/** A card holding a record's details, with its "Edit" drawer (when the user may edit). */
export function DetailsCard({
  title,
  edit,
  children,
}: {
  title: string;
  edit?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <div className="section-head">
        <h2 className="card-title">{title}</h2>
        {edit}
      </div>
      {children}
    </section>
  );
}
