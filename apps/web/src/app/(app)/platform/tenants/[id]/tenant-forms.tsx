'use client';

import { useId, useState, type FormEvent } from 'react';
import { isModuleKey, type ModuleKey, type TenantDto } from '@flux/shared';
import { DetailList, DetailsCard } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { OrganisationModuleList, organisationModuleGroups } from '../module-checkboxes';

/** The organisation's name, read-only; changed in a drawer. */
export function TenantDetails({ tenant }: { tenant: TenantDto }) {
  return (
    <DetailsCard
      title="Details"
      edit={
        <Drawer title="Organisation details" label="Edit" icon="edit">
          <TenantDetailsForm tenant={tenant} />
        </Drawer>
      }
    >
      <DetailList
        items={[
          { label: 'Organisation name', value: tenant.name },
          { label: 'Identifier', value: <code>{tenant.slug}</code> },
          {
            label: 'Created',
            value: new Date(tenant.createdAt).toLocaleDateString('en-GB', { dateStyle: 'medium' }),
          },
        ]}
      />
    </DetailsCard>
  );
}

function TenantDetailsForm({ tenant }: { tenant: TenantDto }) {
  const { pending, error, fields, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name');
    await run(
      () =>
        apiFetch(`/platform/tenants/${tenant.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name }),
        }),
      { success: 'Organisation saved' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field label="Organisation name" htmlFor="name" error={fields.name}>
        <input className="input" id="name" name="name" defaultValue={tenant.name} required />
      </Field>
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

/** Licensed modules, read-only; changed in a drawer. */
export function TenantModules({ tenant }: { tenant: TenantDto }) {
  return (
    <DetailsCard
      title="Modules"
      edit={
        <Drawer title="Licensed modules" description={tenant.name} label="Edit" icon="edit">
          <TenantModulesForm tenant={tenant} />
        </Drawer>
      }
    >
      <OrganisationModuleList selected={tenant.modules} />
    </DetailsCard>
  );
}

function TenantModulesForm({ tenant }: { tenant: TenantDto }) {
  const { pending, error, run } = useMutation();
  const [addedModules, setAddedModules] = useState<ModuleKey[]>([]);
  const [showAvailable, setShowAvailable] = useState(false);
  const pickerId = useId();
  const listedModules = [...tenant.modules, ...addedModules];
  const availableGroups = organisationModuleGroups
    .map(({ label, modules }) => ({
      label,
      modules: modules.filter((module) => !listedModules.includes(module.key)),
    }))
    .filter(({ modules }) => modules.length > 0);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const modules = new FormData(event.currentTarget).getAll('modules');
    await run(
      () =>
        apiFetch(`/platform/tenants/${tenant.id}/modules`, {
          method: 'PUT',
          body: JSON.stringify({ modules }),
        }),
      { success: 'Modules updated. Changes apply to the organisation’s users immediately.' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit}>
      <OrganisationModuleList selected={listedModules} editable />
      <div id={pickerId} hidden={!showAvailable}>
        {showAvailable &&
          (availableGroups.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              All optional modules are already listed above.
            </p>
          ) : (
            <Field label="Available modules" htmlFor={`${pickerId}-module`}>
              <select
                id={`${pickerId}-module`}
                className="select"
                disabled={pending}
                value=""
                onChange={(event) => {
                  const key = event.currentTarget.value;
                  if (isModuleKey(key)) setAddedModules((current) => [...current, key]);
                }}
              >
                <option value="" disabled>
                  Choose a module
                </option>
                {availableGroups.map(({ label, modules }) => (
                  <optgroup key={label} label={label}>
                    {modules.map((module) => (
                      <option key={module.key} value={module.key}>
                        {module.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
          ))}
      </div>
      <FormStatus error={error} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save modules'}
        </button>
        <button
          className="btn"
          type="button"
          disabled={pending}
          aria-expanded={showAvailable}
          aria-controls={pickerId}
          onClick={() => setShowAvailable((open) => !open)}
        >
          Add module
        </button>
      </div>
    </form>
  );
}

export function TenantStatusCard({ tenant }: { tenant: TenantDto }) {
  const { pending, error, run } = useMutation();
  const suspended = tenant.status === 'SUSPENDED';
  async function toggle() {
    if (
      !suspended &&
      !window.confirm(`Suspend ${tenant.name}? All of its users will be signed out immediately.`)
    ) {
      return;
    }
    await run(() =>
      apiFetch(`/platform/tenants/${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: suspended ? 'ACTIVE' : 'SUSPENDED' }),
      }),
    );
  }
  return (
    <section className="card">
      <h2 className="card-title">Access</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        {suspended
          ? 'This organisation is suspended. Its users cannot sign in.'
          : 'Suspending signs out every user of this organisation and blocks sign-in until reactivated.'}
      </p>
      <FormStatus error={error} />
      <button
        type="button"
        className={`btn ${suspended ? 'btn-primary' : 'btn-danger'}`}
        onClick={toggle}
        disabled={pending}
      >
        {suspended ? 'Reactivate organisation' : 'Suspend organisation'}
      </button>
    </section>
  );
}
