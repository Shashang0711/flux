'use client';

import type { FormEvent } from 'react';
import type { MasterTypeDto, ReferenceItemDto } from '@flux/shared';
import { Badge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Drawer } from '@/components/drawer';
import { EditDialog } from '@/components/edit-dialog';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import styles from './masters.module.css';

type Mode = 'tenant' | 'platform';
type Type = Pick<MasterTypeDto, 'key' | 'name' | 'usesCategories' | 'supportsGrouping' | 'fields'>;

/**
 * The values of one master type.
 * - platform mode (super admin): add, edit and delete FLUX default values;
 * - tenant mode: hide/show FLUX defaults; add, edit and delete the organisation's own values.
 */
export function MasterValues({
  mode,
  apiPath,
  type,
  items,
  canManage,
}: {
  mode: Mode;
  /** e.g. "/platform/reference-data/contact-type" or "/reference-data/contact-type" */
  apiPath: string;
  type: Type;
  items: ReferenceItemDto[];
  canManage: boolean;
}) {
  return (
    <div className={`stack ${styles.valueList}`}>
      <div className="section-head">
        <span className="muted">{items.length === 1 ? '1 value' : `${items.length} values`}</span>
        {canManage && <AddValueForm apiPath={apiPath} type={type} mode={mode} />}
      </div>
      <DataTable
        label={`${type.name} values`}
        rows={items}
        rowKey={(i) => i.id}
        empty="No values yet."
        rowClassName={(i) => (i.hidden || !i.isActive ? styles.dimmed : undefined)}
        columns={[
          {
            header: 'Name',
            primary: true,
            cell: (i) => (
              <>
                {i.name}
                {i.description && <span className="cell-sub">{i.description}</span>}
              </>
            ),
          },
          { header: 'Code', cell: (i) => <code>{i.code}</code> },
          ...(type.supportsGrouping
            ? [{ header: 'Group', cell: (i: ReferenceItemDto) => i.groupName ?? '—' }]
            : []),
          ...(type.usesCategories
            ? [{ header: 'Category', cell: (i: ReferenceItemDto) => i.category ?? '—' }]
            : []),
          ...type.fields.map((f) => ({
            header: f.label,
            cell: (i: ReferenceItemDto) => {
              const v = i.attributes[f.key];
              if (f.type === 'boolean') return v === true ? 'Yes' : 'No';
              return typeof v === 'string' && v ? v : '—';
            },
          })),
          ...(mode === 'tenant'
            ? [
                {
                  header: 'Source',
                  cell: (i: ReferenceItemDto) =>
                    i.source === 'PLATFORM' ? (
                      <Badge tone="brand">FLUX default</Badge>
                    ) : (
                      <Badge>Your value</Badge>
                    ),
                },
              ]
            : []),
          { header: 'Order', cell: (i) => i.sortOrder },
          { header: 'Status', cell: (i) => <StatusBadge item={i} /> },
          ...(canManage
            ? [
                {
                  header: 'Actions',
                  actions: true,
                  cell: (i: ReferenceItemDto) => (
                    <ValueActions item={i} mode={mode} apiPath={apiPath} type={type} />
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

function StatusBadge({ item }: { item: ReferenceItemDto }) {
  if (item.hidden) return <Badge>Hidden</Badge>;
  return item.isActive ? <span className="badge badge-ok">Active</span> : <Badge>Inactive</Badge>;
}

/** Edit + Delete for the super admin and for an organisation's own values; Hide/Show for defaults. */
function ValueActions({
  item,
  mode,
  apiPath,
  type,
}: {
  item: ReferenceItemDto;
  mode: Mode;
  apiPath: string;
  type: Type;
}) {
  const action = useMutation();
  if (mode === 'tenant' && item.source === 'PLATFORM') {
    return (
      <span className={styles.rowActions}>
        <button
          type="button"
          className="btn"
          disabled={action.pending}
          onClick={() =>
            action.run(() =>
              apiFetch(`${apiPath}/${item.id}/visibility`, {
                method: 'PUT',
                body: JSON.stringify({ hidden: !item.hidden }),
              }),
            )
          }
        >
          {item.hidden ? 'Show' : 'Hide'}
        </button>
        <FormStatus error={action.error} />
      </span>
    );
  }
  return (
    <span className={styles.rowActions}>
      <EditValue item={item} apiPath={apiPath} type={type} />
      <button
        type="button"
        className="btn btn-danger"
        disabled={action.pending}
        onClick={() => {
          if (!window.confirm(`Delete “${item.name}”? This cannot be undone.`)) return;
          void action.run(() => apiFetch<void>(`${apiPath}/${item.id}`, { method: 'DELETE' }));
        }}
      >
        Delete
      </button>
      <FormStatus error={action.error} />
    </span>
  );
}

/** The type-specific inputs: group, category and extra fields. */
function ExtraInputs({
  type,
  item,
  idPrefix,
  fields,
}: {
  type: Type;
  item?: ReferenceItemDto;
  idPrefix: string;
  fields: Record<string, string>;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      {type.supportsGrouping && (
        <Field
          label="Group"
          htmlFor={id('groupName')}
          hint="e.g. General, Workflow"
          error={fields.groupName}
        >
          <input
            className="input"
            id={id('groupName')}
            name="groupName"
            defaultValue={item?.groupName ?? ''}
          />
        </Field>
      )}
      {type.usesCategories && (
        <Field label="Category" htmlFor={id('category')} error={fields.category}>
          <input
            className="input"
            id={id('category')}
            name="category"
            defaultValue={item?.category ?? ''}
          />
        </Field>
      )}
      {type.fields.map((f) => {
        const value = item?.attributes[f.key];
        const error = fields[`attributes.${f.key}`];
        if (f.type === 'boolean') {
          return (
            <label key={f.key} className="check">
              <input type="checkbox" name={`attr.${f.key}`} defaultChecked={value === true} />
              {f.label}
              {error && <span className="field-error"> {error}</span>}
            </label>
          );
        }
        return (
          <Field key={f.key} label={f.label} htmlFor={id(`attr-${f.key}`)} error={error}>
            {f.type === 'select' ? (
              <select
                className="select"
                id={id(`attr-${f.key}`)}
                name={`attr.${f.key}`}
                defaultValue={typeof value === 'string' ? value : ''}
              >
                <option value="">—</option>
                {(f.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="input"
                id={id(`attr-${f.key}`)}
                name={`attr.${f.key}`}
                defaultValue={typeof value === 'string' ? value : ''}
              />
            )}
          </Field>
        );
      })}
    </>
  );
}

/** Reads the type-specific inputs back from a form. */
function readExtras(type: Type, data: FormData) {
  const attributes: Record<string, string | boolean> = {};
  for (const f of type.fields) {
    const raw = data.get(`attr.${f.key}`);
    attributes[f.key] = f.type === 'boolean' ? raw === 'on' : String(raw ?? '').trim();
  }
  return {
    ...(type.supportsGrouping ? { groupName: String(data.get('groupName') ?? '').trim() } : {}),
    ...(type.usesCategories ? { category: String(data.get('category') ?? '').trim() } : {}),
    attributes,
  };
}

function EditValue({
  item,
  apiPath,
  type,
}: {
  item: ReferenceItemDto;
  apiPath: string;
  type: Type;
}) {
  const { pending, error, fields, success, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const description = String(data.get('description') ?? '').trim();
    await run(
      () =>
        apiFetch(`${apiPath}/${item.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: data.get('name'),
            code: data.get('code'),
            description: description || null,
            sortOrder: Number(data.get('sortOrder') || 0),
            isActive: data.get('isActive') === 'on',
            ...readExtras(type, data),
          }),
        }),
      { success: 'Saved.' },
    );
  }
  const id = (field: string) => `${field}-${item.id}`;
  return (
    <EditDialog title={`Edit ${item.name}`}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <Field label="Name" htmlFor={id('name')} error={fields.name}>
          <input className="input" id={id('name')} name="name" defaultValue={item.name} required />
        </Field>
        <Field label="Code" htmlFor={id('code')} error={fields.code}>
          <input className="input" id={id('code')} name="code" defaultValue={item.code} required />
        </Field>
        <Field label="Description" htmlFor={id('description')} error={fields.description}>
          <input
            className="input"
            id={id('description')}
            name="description"
            defaultValue={item.description ?? ''}
          />
        </Field>
        <ExtraInputs type={type} item={item} idPrefix={item.id} fields={fields} />
        <Field label="Sort order" htmlFor={id('sortOrder')} hint="Lower numbers are listed first">
          <input
            className="input"
            id={id('sortOrder')}
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={item.sortOrder}
          />
        </Field>
        <label className="check">
          <input type="checkbox" name="isActive" defaultChecked={item.isActive} /> Active
        </label>
        <FormStatus error={error} fields={fields} success={success} />
        <div className="form-actions">
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </EditDialog>
  );
}

function AddValueForm({ apiPath, type, mode }: { apiPath: string; type: Type; mode: Mode }) {
  const { pending, error, fields, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const description = String(data.get('description') ?? '').trim();
    await run(
      () =>
        apiFetch(apiPath, {
          method: 'POST',
          body: JSON.stringify({
            name: data.get('name'),
            code: data.get('code'),
            description: description || null,
            sortOrder: Number(data.get('sortOrder') || 0),
            ...readExtras(type, data),
          }),
        }),
      { success: 'Value added', onSuccess: () => form.reset() },
    );
  }
  return (
    <Drawer
      title={mode === 'platform' ? `Add a value to ${type.name}` : `Add your own value`}
      description={mode === 'platform' ? undefined : type.name}
      label="Add value"
      buttonClassName="btn btn-primary"
      icon="plus"
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="grid-2">
          <Field label="Name" htmlFor="new-name" error={fields.name}>
            <input className="input" id="new-name" name="name" required />
          </Field>
          <Field
            label="Code"
            htmlFor="new-code"
            hint="Short and unique, e.g. NET-30"
            error={fields.code}
          >
            <input className="input" id="new-code" name="code" required />
          </Field>
        </div>
        <Field label="Description" htmlFor="new-description" error={fields.description}>
          <input className="input" id="new-description" name="description" />
        </Field>
        <ExtraInputs type={type} idPrefix="new" fields={fields} />
        <Field label="Sort order" htmlFor="new-sortOrder">
          <input
            className="input"
            id="new-sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={0}
          />
        </Field>
        <FormStatus error={error} fields={fields} />
        <div className="form-actions">
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? 'Adding…' : 'Add value'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
