'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { MODULES, type MasterFieldDefinition, type MasterTypeDto } from '@flux/shared';
import { EditDialog } from '@/components/edit-dialog';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import styles from './masters.module.css';

/** Master type dropdown: switching type keeps the choice in the URL (?type=…). */
export function MasterTypeSelect({
  types,
  current,
  basePath,
}: {
  types: Pick<MasterTypeDto, 'key' | 'name' | 'isActive'>[];
  current: string;
  basePath: string;
}) {
  const router = useRouter();
  return (
    <select
      className="select"
      aria-label="Master type"
      value={current}
      onChange={(e) => router.push(`${basePath}?type=${encodeURIComponent(e.target.value)}`)}
    >
      {types.map((t) => (
        <option key={t.key} value={t.key}>
          {t.name}
          {t.isActive ? '' : ' (inactive)'}
        </option>
      ))}
    </select>
  );
}

interface FieldRow extends MasterFieldDefinition {
  /** Comma-separated options while editing (select fields). */
  optionsText: string;
}

const toRow = (f: MasterFieldDefinition): FieldRow => ({
  ...f,
  optionsText: (f.options ?? []).join(', '),
});

/** "Assignable yes/no" → "assignableYesNo" (field keys are letters and digits). */
function keyFromLabel(label: string): string {
  const words = label.match(/[A-Za-z0-9]+/g) ?? [];
  const key = words
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
  return /^[a-zA-Z]/.test(key) ? key : `field${key}`;
}

/** The extra fields every value of a master type carries (e.g. Contact Type → Assignable). */
function FieldsEditor({
  rows,
  onChange,
  errors,
}: {
  rows: FieldRow[];
  onChange: (rows: FieldRow[]) => void;
  errors: Record<string, string>;
}) {
  const update = (i: number, patch: Partial<FieldRow>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className={styles.fieldset}>
      <legend className="field-label">Extra fields on each value</legend>
      {rows.length === 0 && (
        <p className="muted" style={{ margin: 0 }}>
          None. Add one for information every value needs, e.g. “Assignable” (yes/no).
        </p>
      )}
      {rows.map((row, i) => (
        <div key={i} className={styles.fieldRow}>
          <input
            className="input"
            aria-label={`Field ${i + 1} label`}
            placeholder="Label, e.g. Assignable"
            value={row.label}
            onChange={(e) =>
              update(i, {
                label: e.target.value,
                // The key follows the label until it is saved for the first time.
                ...(row.key === '' || row.key === keyFromLabel(row.label)
                  ? { key: keyFromLabel(e.target.value) }
                  : {}),
              })
            }
          />
          <select
            className="select"
            aria-label={`Field ${i + 1} type`}
            value={row.type}
            onChange={(e) => update(i, { type: e.target.value as FieldRow['type'] })}
          >
            <option value="boolean">Yes / No</option>
            <option value="text">Text</option>
            <option value="select">Dropdown</option>
          </select>
          {row.type === 'select' ? (
            <input
              className="input"
              aria-label={`Field ${i + 1} options`}
              placeholder="Options, comma-separated"
              value={row.optionsText}
              onChange={(e) => update(i, { optionsText: e.target.value })}
            />
          ) : (
            <span />
          )}
          <button
            type="button"
            className="btn"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
          >
            Remove
          </button>
          {(errors[`fields.${i}.key`] ||
            errors[`fields.${i}.label`] ||
            errors[`fields.${i}.options`]) && (
            <p className="field-error" style={{ gridColumn: '1 / -1', margin: 0 }}>
              {errors[`fields.${i}.label`] ??
                errors[`fields.${i}.key`] ??
                errors[`fields.${i}.options`]}
            </p>
          )}
        </div>
      ))}
      <div>
        <button
          type="button"
          className="btn"
          onClick={() =>
            onChange([...rows, { key: '', label: '', type: 'boolean', optionsText: '' }])
          }
        >
          Add field
        </button>
      </div>
    </fieldset>
  );
}

/** Add Master Type (no `type`) or edit an existing one. */
function MasterTypeForm({
  type,
  onSaved,
}: {
  type?: MasterTypeDto;
  onSaved?: (key: string) => void;
}) {
  const { pending, error, fields, success, run } = useMutation();
  const [rows, setRows] = useState<FieldRow[]>((type?.fields ?? []).map(toRow));
  const id = (name: string) => `${type?.key ?? 'new'}-${name}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const description = String(data.get('description') ?? '').trim();
    const body = {
      key: data.get('key'),
      name: data.get('name'),
      description: description || null,
      module: data.get('module') || null,
      usesCategories: data.get('usesCategories') === 'on',
      supportsGrouping: data.get('supportsGrouping') === 'on',
      isActive: data.get('isActive') === 'on',
      sortOrder: Number(data.get('sortOrder') || 0),
      fields: rows.map((r) => ({
        key: r.key,
        label: r.label,
        type: r.type,
        ...(r.type === 'select'
          ? {
              options: r.optionsText
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean),
            }
          : {}),
      })),
    };
    await run(
      () =>
        apiFetch<MasterTypeDto>(
          type ? `/platform/master-types/${type.key}` : '/platform/master-types',
          { method: type ? 'PATCH' : 'POST', body: JSON.stringify(body) },
        ),
      {
        success: type ? 'Saved.' : undefined,
        onSuccess: ({ data }) => onSaved?.(data.key),
      },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field
        label="Code"
        htmlFor={id('key')}
        hint={
          type?.isSystem
            ? 'FLUX relies on this code; it cannot change'
            : 'e.g. LAB_TYPES (stored as lab-types)'
        }
        error={fields.key}
      >
        <input
          className="input"
          id={id('key')}
          name="key"
          defaultValue={type?.key}
          readOnly={type?.isSystem}
          required
        />
      </Field>
      <Field label="Name" htmlFor={id('name')} error={fields.name}>
        <input className="input" id={id('name')} name="name" defaultValue={type?.name} required />
      </Field>
      <Field label="Description" htmlFor={id('description')} error={fields.description}>
        <input
          className="input"
          id={id('description')}
          name="description"
          defaultValue={type?.description ?? ''}
          placeholder="Where these values are used"
        />
      </Field>
      <Field
        label="Available to organisations with"
        htmlFor={id('module')}
        hint="Organisations without this module do not see the list"
        error={fields.module}
      >
        <select
          className="select"
          id={id('module')}
          name="module"
          defaultValue={type?.module ?? ''}
        >
          <option value="">Every organisation</option>
          {MODULES.map((m) => (
            <option key={m.key} value={m.key}>
              {m.name} module
            </option>
          ))}
        </select>
      </Field>
      <Field label="Sort order" htmlFor={id('sortOrder')} hint="Lower numbers are listed first">
        <input
          className="input"
          id={id('sortOrder')}
          name="sortOrder"
          type="number"
          min={0}
          defaultValue={type?.sortOrder ?? 0}
        />
      </Field>
      <label className="check">
        <input type="checkbox" name="usesCategories" defaultChecked={type?.usesCategories} />
        Uses categories
      </label>
      <label className="check">
        <input type="checkbox" name="supportsGrouping" defaultChecked={type?.supportsGrouping} />
        Supports grouping
      </label>
      <label className="check">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={type?.isActive ?? true}
          disabled={type?.isSystem}
        />
        Active
        {type?.isSystem && <input type="hidden" name="isActive" value="on" />}
      </label>
      <FieldsEditor rows={rows} onChange={setRows} errors={fields} />
      <FormStatus error={error} success={success} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

export function AddMasterTypeButton({ basePath }: { basePath: string }) {
  const router = useRouter();
  return (
    <EditDialog title="Add master type" label="+ Add master type">
      <MasterTypeForm onSaved={(key) => router.push(`${basePath}?type=${key}`)} />
    </EditDialog>
  );
}

export function EditMasterTypeButton({
  type,
  basePath,
}: {
  type: MasterTypeDto;
  basePath: string;
}) {
  const router = useRouter();
  return (
    <EditDialog title={`Edit ${type.name}`} label="Edit master type">
      <MasterTypeForm
        type={type}
        onSaved={(key) => {
          if (key !== type.key) router.push(`${basePath}?type=${key}`);
        }}
      />
    </EditDialog>
  );
}

export function DeleteMasterTypeButton({
  type,
  basePath,
}: {
  type: MasterTypeDto;
  basePath: string;
}) {
  const router = useRouter();
  const { pending, error, run } = useMutation();
  if (type.isSystem) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn-danger"
        disabled={pending}
        onClick={() => {
          if (
            !window.confirm(
              `Delete the master type “${type.name}” and its ${type.valueCount} value(s)? This cannot be undone.`,
            )
          )
            return;
          void run(
            () => apiFetch<void>(`/platform/master-types/${type.key}`, { method: 'DELETE' }),
            { onSuccess: () => router.push(basePath) },
          );
        }}
      >
        {pending ? 'Deleting…' : 'Delete master type'}
      </button>
      <FormStatus error={error} />
    </>
  );
}
