'use client';

import { EditDialog } from '@/components/edit-dialog';
import { DetailList, DetailsCard, customFieldDetails } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import type { FormEvent, ReactNode } from 'react';
import {
  ADDRESS_TYPES,
  type BillingPartyDto,
  type ClientAddressDto,
  type ClientContactDto,
  type ClientDto,
  type CustomFieldDefinitionDto,
} from '@flux/shared';
import { Badge, StatusBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { ClientFields, clientPayload } from '../client-fields';
import styles from './client-tabs.module.css';

type Values = Record<string, string | null | boolean | undefined>;

function value(data: FormData, key: string): string {
  return String(data.get(key) ?? '').trim();
}

function SubmitRow({ pending, label = 'Save' }: { pending: boolean; label?: string }) {
  return (
    <div className="form-actions">
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? 'Saving…' : label}
      </button>
    </div>
  );
}

/** A labelled text input whose id is unique per record. */
function TextField({
  name,
  label,
  prefix,
  values,
  error,
  required,
  type = 'text',
}: {
  name: string;
  label: string;
  prefix: string;
  values?: Values;
  error?: string;
  required?: boolean;
  type?: string;
}) {
  const id = `${prefix}-${name}`;
  return (
    <Field label={label} htmlFor={id} error={error}>
      <input
        className="input"
        id={id}
        name={name}
        type={type}
        required={required}
        defaultValue={(values?.[name] as string | null | undefined) ?? ''}
      />
    </Field>
  );
}

function AddressInputs({
  prefix,
  values,
  fields,
  requiredCore,
}: {
  prefix: string;
  values?: Values;
  fields: Record<string, string>;
  requiredCore: boolean;
}) {
  const f = (name: string, label: string, required = false) => (
    <TextField
      name={name}
      label={label}
      prefix={prefix}
      values={values}
      error={fields[name]}
      required={required}
    />
  );
  return (
    <>
      {f('line1', 'Address line 1', requiredCore)}
      {f('line2', 'Address line 2')}
      <div className="grid-2">
        {f('city', 'City', requiredCore)}
        {f('region', 'Region / state')}
      </div>
      <div className="grid-2">
        {f('postalCode', 'Postal code')}
        {f('country', 'Country', requiredCore)}
      </div>
    </>
  );
}

function addressPayload(data: FormData) {
  return {
    line1: value(data, 'line1'),
    line2: value(data, 'line2'),
    city: value(data, 'city'),
    region: value(data, 'region'),
    postalCode: value(data, 'postalCode'),
    country: value(data, 'country'),
  };
}

/** Expandable inline editor used in lists. */
function Editor({
  label,
  title,
  children,
}: {
  label: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <EditDialog label={label} title={title ?? label}>
      {children}
    </EditDialog>
  );
}

// ─── Overview ───────────────────────────────────────────────────────────────

/** Company details as a form (in the Overview's "Edit" drawer). */
function CompanyDetailsForm({
  client,
  customFields,
  canAddFields,
}: {
  client: ClientDto;
  customFields: CustomFieldDefinitionDto[];
  canAddFields: boolean;
}) {
  const details = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = clientPayload(new FormData(event.currentTarget), customFields);
    await details.run(
      () => apiFetch(`/clients/${client.id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
      { success: 'Company details saved' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <ClientFields
        client={client}
        fields={details.fields}
        customFields={customFields}
        canAddFields={canAddFields}
      />
      <FormStatus error={details.error} fields={details.fields} />
      <SubmitRow pending={details.pending} />
    </form>
  );
}

export function Overview({
  client,
  canManage,
  customFields,
  canAddFields,
}: {
  client: ClientDto;
  canManage: boolean;
  customFields: CustomFieldDefinitionDto[];
  canAddFields: boolean;
}) {
  const status = useMutation();
  const active = client.status === 'ACTIVE';
  return (
    <>
      <DetailsCard
        title="Company details"
        edit={
          canManage && (
            <Drawer title="Edit company details" label="Edit" icon="edit" size="lg">
              <CompanyDetailsForm
                client={client}
                customFields={customFields}
                canAddFields={canAddFields}
              />
            </Drawer>
          )
        }
      >
        <DetailList
          items={[
            { label: 'Company name', value: client.name },
            { label: 'Trading name', value: client.tradingName },
            {
              label: 'Email',
              value: client.email && <a href={`mailto:${client.email}`}>{client.email}</a>,
            },
            { label: 'Phone', value: client.phone },
            {
              label: 'Website',
              value: client.website && (
                <a href={client.website} target="_blank" rel="noreferrer">
                  {client.website}
                </a>
              ),
            },
            { label: 'Tax / VAT number', value: client.taxNumber },
            ...customFieldDetails(customFields, client.customFields),
            { label: 'Notes', value: client.notes, wide: true },
          ]}
        />
      </DetailsCard>
      {canManage && (
        <section className="card">
          <h2 className="card-title">Status</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            {active
              ? 'Deactivate clients you no longer work with. Their history is kept.'
              : 'This client is inactive.'}
          </p>
          <FormStatus error={status.error} />
          <button
            type="button"
            className={`btn ${active ? 'btn-danger' : 'btn-primary'}`}
            disabled={status.pending}
            onClick={() =>
              status.run(() =>
                apiFetch(`/clients/${client.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ status: active ? 'INACTIVE' : 'ACTIVE' }),
                }),
              )
            }
          >
            {active ? 'Deactivate client' : 'Activate client'}
          </button>
        </section>
      )}
    </>
  );
}

// ─── Addresses ──────────────────────────────────────────────────────────────

function AddressTypeSelect({ prefix, selected }: { prefix: string; selected?: string }) {
  return (
    <Field label="Type" htmlFor={`${prefix}-type`}>
      <select
        className="select"
        id={`${prefix}-type`}
        name="type"
        defaultValue={selected ?? 'REGISTERED'}
      >
        {ADDRESS_TYPES.map((t) => (
          <option key={t.key} value={t.key}>
            {t.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function AddressForm({ clientId, address }: { clientId: string; address?: ClientAddressDto }) {
  const { pending, error, fields, success, run } = useMutation();
  const prefix = address ? `address-${address.id}` : 'address-new';
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      type: value(data, 'type'),
      label: value(data, 'label'),
      ...addressPayload(data),
    };
    await run(
      () =>
        apiFetch(
          address
            ? `/clients/${clientId}/addresses/${address.id}`
            : `/clients/${clientId}/addresses`,
          {
            method: address ? 'PATCH' : 'POST',
            body: JSON.stringify(payload),
          },
        ),
      { success: address ? 'Saved.' : undefined, onSuccess: () => !address && form.reset() },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <AddressTypeSelect prefix={prefix} selected={address?.type} />
        <TextField
          name="label"
          label="Label (optional)"
          prefix={prefix}
          values={address as unknown as Values}
          error={fields.label}
        />
      </div>
      <AddressInputs
        prefix={prefix}
        values={address as unknown as Values}
        fields={fields}
        requiredCore
      />
      <FormStatus error={error} fields={fields} success={success} />
      <SubmitRow pending={pending} label={address ? 'Save' : 'Add address'} />
    </form>
  );
}

export function Addresses({ client, canManage }: { client: ClientDto; canManage: boolean }) {
  const remove = useMutation();
  return (
    <div className="stack">
      {canManage && (
        <div className="actions-row">
          <Drawer
            title="Add address"
            label="Add address"
            buttonClassName="btn btn-primary"
            icon="plus"
          >
            <AddressForm clientId={client.id} />
          </Drawer>
        </div>
      )}
      {client.addresses.length === 0 && <p className="card muted">No addresses yet.</p>}
      {client.addresses.map((address) => (
        <section key={address.id} className="card">
          <div
            className="row"
            style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
          >
            <div>
              <Badge tone="brand">
                {ADDRESS_TYPES.find((t) => t.key === address.type)?.name ?? address.type}
              </Badge>
              {address.label && <strong> {address.label}</strong>}
              <address className={styles.address}>
                {address.line1}
                {address.line2 && <>, {address.line2}</>}
                <br />
                {[address.postalCode, address.city, address.region].filter(Boolean).join(' ')}
                <br />
                {address.country}
              </address>
            </div>
            {canManage && (
              <div className="row">
                <Editor label="Edit" title="Edit address">
                  <AddressForm clientId={client.id} address={address} />
                </Editor>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={remove.pending}
                  onClick={() =>
                    window.confirm('Remove this address?') &&
                    remove.run(() =>
                      apiFetch(`/clients/${client.id}/addresses/${address.id}`, {
                        method: 'DELETE',
                      }),
                    )
                  }
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </section>
      ))}
      <FormStatus error={remove.error} />
    </div>
  );
}

// ─── Contacts ───────────────────────────────────────────────────────────────

function ContactForm({ clientId, contact }: { clientId: string; contact?: ClientContactDto }) {
  const { pending, error, fields, success, run } = useMutation();
  const prefix = contact ? `contact-${contact.id}` : 'contact-new';
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: value(data, 'name'),
      jobTitle: value(data, 'jobTitle'),
      email: value(data, 'email'),
      phone: value(data, 'phone'),
      isPrimary: data.get('isPrimary') === 'on',
    };
    await run(
      () =>
        apiFetch(
          contact ? `/clients/${clientId}/contacts/${contact.id}` : `/clients/${clientId}/contacts`,
          {
            method: contact ? 'PATCH' : 'POST',
            body: JSON.stringify(payload),
          },
        ),
      { success: contact ? 'Saved.' : undefined, onSuccess: () => !contact && form.reset() },
    );
  }
  const values = contact as unknown as Values;
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <TextField
          name="name"
          label="Name"
          prefix={prefix}
          values={values}
          error={fields.name}
          required
        />
        <TextField
          name="jobTitle"
          label="Job title"
          prefix={prefix}
          values={values}
          error={fields.jobTitle}
        />
      </div>
      <div className="grid-2">
        <TextField
          name="email"
          label="Email"
          type="email"
          prefix={prefix}
          values={values}
          error={fields.email}
        />
        <TextField
          name="phone"
          label="Phone"
          type="tel"
          prefix={prefix}
          values={values}
          error={fields.phone}
        />
      </div>
      <label className="check">
        <input type="checkbox" name="isPrimary" defaultChecked={contact?.isPrimary} /> Primary
        contact
      </label>
      <FormStatus error={error} fields={fields} success={success} />
      <SubmitRow pending={pending} label={contact ? 'Save' : 'Add contact'} />
    </form>
  );
}

export function Contacts({ client, canManage }: { client: ClientDto; canManage: boolean }) {
  const remove = useMutation();
  return (
    <div className="stack">
      {canManage && (
        <div className="actions-row">
          <Drawer
            title="Add contact"
            label="Add contact"
            buttonClassName="btn btn-primary"
            icon="plus"
          >
            <ContactForm clientId={client.id} />
          </Drawer>
        </div>
      )}
      <DataTable
        label="Contacts"
        rows={client.contacts}
        rowKey={(c) => c.id}
        empty="No contacts yet."
        columns={[
          {
            header: 'Name',
            primary: true,
            cell: (c) => (
              <>
                {c.name} {c.isPrimary && <Badge tone="brand">Primary</Badge>}
              </>
            ),
          },
          { header: 'Job title', cell: (c) => c.jobTitle ?? '—' },
          { header: 'Email', cell: (c) => c.email ?? '—' },
          { header: 'Phone', cell: (c) => c.phone ?? '—' },
          ...(canManage
            ? [
                {
                  header: 'Actions',
                  actions: true,
                  cell: (c: ClientContactDto) => (
                    <>
                      <Editor label="Edit" title={`Edit ${c.name}`}>
                        <ContactForm clientId={client.id} contact={c} />
                      </Editor>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={remove.pending}
                        onClick={() =>
                          window.confirm(`Remove ${c.name}?`) &&
                          remove.run(() =>
                            apiFetch(`/clients/${client.id}/contacts/${c.id}`, {
                              method: 'DELETE',
                            }),
                          )
                        }
                      >
                        Remove
                      </button>
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
      <FormStatus error={remove.error} />
    </div>
  );
}

// ─── Billing parties ────────────────────────────────────────────────────────

function BillingPartyForm({ clientId, party }: { clientId: string; party?: BillingPartyDto }) {
  const { pending, error, fields, success, run } = useMutation();
  const prefix = party ? `billing-${party.id}` : 'billing-new';
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: value(data, 'name'),
      email: value(data, 'email'),
      phone: value(data, 'phone'),
      taxNumber: value(data, 'taxNumber'),
      ...addressPayload(data),
      isDefault: data.get('isDefault') === 'on',
      ...(party ? { isActive: data.get('isActive') === 'on' } : {}),
    };
    await run(
      () =>
        apiFetch(
          party
            ? `/clients/${clientId}/billing-parties/${party.id}`
            : `/clients/${clientId}/billing-parties`,
          {
            method: party ? 'PATCH' : 'POST',
            body: JSON.stringify(payload),
          },
        ),
      { success: party ? 'Saved.' : undefined, onSuccess: () => !party && form.reset() },
    );
  }
  const values = party as unknown as Values;
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <TextField
        name="name"
        label="Billing name"
        prefix={prefix}
        values={values}
        error={fields.name}
        required
      />
      <div className="grid-2">
        <TextField
          name="email"
          label="Invoice email"
          type="email"
          prefix={prefix}
          values={values}
          error={fields.email}
        />
        <TextField
          name="phone"
          label="Phone"
          type="tel"
          prefix={prefix}
          values={values}
          error={fields.phone}
        />
      </div>
      <TextField
        name="taxNumber"
        label="Tax / VAT number"
        prefix={prefix}
        values={values}
        error={fields.taxNumber}
      />
      <AddressInputs prefix={prefix} values={values} fields={fields} requiredCore={false} />
      <label className="check">
        <input type="checkbox" name="isDefault" defaultChecked={party?.isDefault} /> Default billing
        party
      </label>
      {party && (
        <label className="check">
          <input type="checkbox" name="isActive" defaultChecked={party.isActive} /> Active
        </label>
      )}
      <FormStatus error={error} fields={fields} success={success} />
      <SubmitRow pending={pending} label={party ? 'Save' : 'Add billing party'} />
    </form>
  );
}

/** Billing Party Grid + Billing Party Add, as in the client specification. */
export function BillingParties({ client, canManage }: { client: ClientDto; canManage: boolean }) {
  return (
    <div className="stack">
      {canManage && (
        <div className="actions-row">
          <Drawer
            title="Add billing party"
            label="Add billing party"
            buttonClassName="btn btn-primary"
            icon="plus"
          >
            <BillingPartyForm clientId={client.id} />
          </Drawer>
        </div>
      )}
      <DataTable
        label="Billing parties"
        rows={client.billingParties}
        rowKey={(b) => b.id}
        empty="No billing parties yet."
        columns={[
          {
            header: 'Billing name',
            primary: true,
            cell: (b) => (
              <>
                {b.name} {b.isDefault && <Badge tone="brand">Default</Badge>}
              </>
            ),
          },
          { header: 'Invoice email', cell: (b) => b.email ?? '—' },
          { header: 'Tax / VAT', cell: (b) => b.taxNumber ?? '—' },
          {
            header: 'Location',
            cell: (b) => [b.city, b.country].filter(Boolean).join(', ') || '—',
          },
          {
            header: 'Status',
            cell: (b) => <StatusBadge status={b.isActive ? 'ACTIVE' : 'INACTIVE'} />,
          },
          ...(canManage
            ? [
                {
                  header: 'Actions',
                  actions: true,
                  cell: (b: BillingPartyDto) => (
                    <Editor label="Edit" title={`Edit ${b.name}`}>
                      <BillingPartyForm clientId={client.id} party={b} />
                    </Editor>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
