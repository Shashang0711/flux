'use client';

import { useState, type FormEvent } from 'react';
import {
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_TYPES,
  customFieldKeyFromLabel,
  type CustomFieldEntity,
  type CustomFieldType,
} from '@flux/shared';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { parseOptions } from '@/lib/field-options';

/**
 * "Add field": defines a new field for every client or vessel. Used on the Custom fields page and
 * inside the record forms, where the page refresh adds the new input and keeps what was typed.
 * Needs custom-fields.create.
 */
export function AddCustomField({
  entity,
  buttonClassName,
}: {
  entity: CustomFieldEntity;
  buttonClassName?: string;
}) {
  const records = CUSTOM_FIELD_ENTITIES.find((e) => e.key === entity)!.name.toLowerCase();
  return (
    <Drawer
      title="Add a field"
      description={`The field is added to all ${records}, not just one.`}
      label="Add field"
      buttonClassName={buttonClassName}
      icon="plus"
    >
      <AddCustomFieldForm entity={entity} />
    </Drawer>
  );
}

function AddCustomFieldForm({ entity }: { entity: CustomFieldEntity }) {
  const { pending, error, fields, run } = useMutation();
  const [type, setType] = useState<CustomFieldType>('TEXT');
  const [label, setLabel] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const help = String(data.get('helpText') ?? '').trim();
    await run(
      () =>
        apiFetch('/custom-fields', {
          method: 'POST',
          body: JSON.stringify({
            entity,
            label: data.get('label'),
            type,
            required: data.get('required') === 'on',
            helpText: help || null,
            options: type === 'SELECT' ? parseOptions(String(data.get('options') ?? '')) : [],
            sortOrder: Number(data.get('sortOrder') || 0),
          }),
        }),
      { success: 'Field added' },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <Field
          label="Label"
          htmlFor="cf-new-label"
          hint={label ? `Key: ${customFieldKeyFromLabel(label)}` : 'Shown on forms'}
          error={fields.label}
        >
          <input
            className="input"
            id="cf-new-label"
            name="label"
            required
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        <Field label="Type" htmlFor="cf-new-type">
          <select
            className="select"
            id="cf-new-type"
            value={type}
            onChange={(e) => setType(e.target.value as CustomFieldType)}
          >
            {CUSTOM_FIELD_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {type === 'SELECT' && (
        <Field label="Options" htmlFor="cf-new-options" hint="One per line" error={fields.options}>
          <textarea className="textarea" id="cf-new-options" name="options" rows={4} />
        </Field>
      )}
      <div className="grid-2">
        <Field label="Help text" htmlFor="cf-new-help" error={fields.helpText}>
          <input className="input" id="cf-new-help" name="helpText" />
        </Field>
        <Field label="Sort order" htmlFor="cf-new-sort" hint="Lower numbers are shown first">
          <input
            className="input"
            id="cf-new-sort"
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={0}
          />
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" name="required" /> Required when creating a record
      </label>
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Adding…' : 'Add field'}
        </button>
      </div>
    </form>
  );
}
