'use client';

import type { FormEvent, ReactNode } from 'react';
import type { CountryDto, CountryOptionDto, CurrencyDto, PortDto } from '@flux/shared';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { ActiveToggle } from './active-toggle';
import styles from './geo.module.css';

/**
 * Add, edit and delete for countries, ports and currencies (super admin). Deleting is refused by
 * the API while something uses the row (a country with ports, a currency with countries); the
 * reason shows next to the button.
 */

const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
/** Blank → null (clears an optional field). */
const textOrNull = (data: FormData, name: string) => text(data, name) || null;

function SaveButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <div className="form-actions">
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? 'Saving…' : label}
      </button>
    </div>
  );
}

/** Edit drawer + Activate/Deactivate + Delete, for one table row. */
function RowActions({
  path,
  name,
  isActive,
  confirm,
  editTitle,
  children,
}: {
  /** e.g. /platform/ports/<id> */
  path: string;
  name: string;
  isActive: boolean;
  /** The delete confirmation question. */
  confirm: string;
  editTitle: string;
  /** The edit form. */
  children: ReactNode;
}) {
  const remove = useMutation();
  return (
    <span className={styles.rowActions}>
      <Drawer title={editTitle} label="Edit" buttonClassName="btn btn-sm">
        {children}
      </Drawer>
      <ActiveToggle path={path} isActive={isActive} name={name} />
      <button
        type="button"
        className="btn btn-sm btn-danger"
        disabled={remove.pending}
        aria-label={`Delete ${name}`}
        onClick={() => {
          if (!window.confirm(confirm)) return;
          void remove.run(() => apiFetch<void>(path, { method: 'DELETE' }), {
            success: `${name} deleted`,
          });
        }}
      >
        {remove.pending ? 'Deleting…' : 'Delete'}
      </button>
      {remove.error && (
        <span className="field-error" role="alert">
          {remove.error}
        </span>
      )}
    </span>
  );
}

function ActiveCheckbox({ isActive }: { isActive: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" name="isActive" defaultChecked={isActive} /> Active
    </label>
  );
}

// ─── Currencies ────────────────────────────────────────────────────────────

function CurrencyForm({ currency }: { currency?: CurrencyDto }) {
  const { pending, error, fields, run } = useMutation();
  const id = (name: string) => `currency-${currency?.id ?? 'new'}-${name}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      code: text(data, 'code'),
      name: text(data, 'name'),
      ...(currency && { isActive: data.get('isActive') === 'on' }),
    };
    await run(
      () =>
        apiFetch(currency ? `/platform/currencies/${currency.id}` : '/platform/currencies', {
          method: currency ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        }),
      { success: currency ? `${body.code} saved` : `${body.code} added` },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <Field label="Code" htmlFor={id('code')} hint="ISO 4217, e.g. AED" error={fields.code}>
          <input
            className="input"
            id={id('code')}
            name="code"
            defaultValue={currency?.code}
            maxLength={3}
            autoCapitalize="characters"
            required
          />
        </Field>
        <Field label="Name" htmlFor={id('name')} hint="e.g. UAE Dirham" error={fields.name}>
          <input
            className="input"
            id={id('name')}
            name="name"
            defaultValue={currency?.name}
            required
          />
        </Field>
      </div>
      {currency && <ActiveCheckbox isActive={currency.isActive} />}
      <FormStatus error={error} fields={fields} />
      <SaveButton pending={pending} label={currency ? 'Save' : 'Add currency'} />
    </form>
  );
}

export function AddCurrencyButton() {
  return (
    <Drawer title="Add currency" label="Add currency" buttonClassName="btn btn-primary" icon="plus">
      <CurrencyForm />
    </Drawer>
  );
}

export function CurrencyActions({ currency }: { currency: CurrencyDto }) {
  return (
    <RowActions
      path={`/platform/currencies/${currency.id}`}
      name={currency.code}
      isActive={currency.isActive}
      editTitle={`Edit ${currency.code} ${currency.name}`}
      confirm={`Delete the currency ${currency.code} ${currency.name}? This cannot be undone.`}
    >
      <CurrencyForm currency={currency} />
    </RowActions>
  );
}

// ─── Countries ─────────────────────────────────────────────────────────────

function CountryForm({ country, currencies }: { country?: CountryDto; currencies: CurrencyDto[] }) {
  const { pending, error, fields, run } = useMutation();
  const id = (name: string) => `country-${country?.id ?? 'new'}-${name}`;
  // Port codes start with the country code, so it is fixed once the country has ports.
  const codeLocked = (country?.portCount ?? 0) > 0;
  const choices = currencies.filter((c) => c.isActive || c.code === country?.currency?.code);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      code: text(data, 'code'),
      name: text(data, 'name'),
      phoneCode: textOrNull(data, 'phoneCode'),
      currencyCode: textOrNull(data, 'currencyCode'),
      ...(country && { isActive: data.get('isActive') === 'on' }),
    };
    await run(
      () =>
        apiFetch(country ? `/platform/countries/${country.id}` : '/platform/countries', {
          method: country ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        }),
      { success: country ? `${body.name} saved` : `${body.name} added` },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <Field
          label="Country code"
          htmlFor={id('code')}
          hint={codeLocked ? 'Fixed: its port codes start with it' : 'ISO 3166 alpha-2, e.g. AE'}
          error={fields.code}
        >
          <input
            className="input"
            id={id('code')}
            name="code"
            defaultValue={country?.code}
            maxLength={2}
            autoCapitalize="characters"
            readOnly={codeLocked}
            required
          />
        </Field>
        <Field label="Name" htmlFor={id('name')} error={fields.name}>
          <input
            className="input"
            id={id('name')}
            name="name"
            defaultValue={country?.name}
            placeholder="e.g. United Arab Emirates"
            required
          />
        </Field>
        <Field
          label="Phone code"
          htmlFor={id('phoneCode')}
          hint="e.g. +971 or +1-684; several separated by commas"
          error={fields.phoneCode}
        >
          <input
            className="input"
            id={id('phoneCode')}
            name="phoneCode"
            defaultValue={country?.phoneCode ?? ''}
          />
        </Field>
        <Field
          label="Currency"
          htmlFor={id('currencyCode')}
          hint="Missing one? Add it on the Currencies tab"
          error={fields.currencyCode}
        >
          <select
            className="select"
            id={id('currencyCode')}
            name="currencyCode"
            defaultValue={country?.currency?.code ?? ''}
          >
            <option value="">None</option>
            {choices.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {country && <ActiveCheckbox isActive={country.isActive} />}
      <FormStatus error={error} fields={fields} />
      <SaveButton pending={pending} label={country ? 'Save' : 'Add country'} />
    </form>
  );
}

export function AddCountryButton({ currencies }: { currencies: CurrencyDto[] }) {
  return (
    <Drawer title="Add country" label="Add country" buttonClassName="btn btn-primary" icon="plus">
      <CountryForm currencies={currencies} />
    </Drawer>
  );
}

export function CountryActions({
  country,
  currencies,
}: {
  country: CountryDto;
  currencies: CurrencyDto[];
}) {
  return (
    <RowActions
      path={`/platform/countries/${country.id}`}
      name={country.name}
      isActive={country.isActive}
      editTitle={`Edit ${country.name}`}
      confirm={`Delete ${country.name} (${country.code})? This cannot be undone.`}
    >
      <CountryForm country={country} currencies={currencies} />
    </RowActions>
  );
}

// ─── Ports ─────────────────────────────────────────────────────────────────

function PortForm({
  port,
  countries,
  defaultCountry,
}: {
  port?: PortDto;
  countries: CountryOptionDto[];
  /** Preselected on a new port, e.g. the country the list is filtered by. */
  defaultCountry?: string;
}) {
  const { pending, error, fields, run } = useMutation();
  const id = (name: string) => `port-${port?.id ?? 'new'}-${name}`;
  const choices = countries.filter((c) => c.isActive || c.code === port?.country.code);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      countryCode: text(data, 'countryCode'),
      code: textOrNull(data, 'code'),
      name: text(data, 'name'),
      city: textOrNull(data, 'city'),
      ...(port && { isActive: data.get('isActive') === 'on' }),
    };
    await run(
      () =>
        apiFetch(port ? `/platform/ports/${port.id}` : '/platform/ports', {
          method: port ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        }),
      { success: port ? `${body.name} saved` : `${body.name} added` },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field label="Country" htmlFor={id('countryCode')} error={fields.countryCode}>
        <select
          className="select"
          id={id('countryCode')}
          name="countryCode"
          defaultValue={port?.country.code ?? defaultCountry ?? ''}
          required
        >
          <option value="" disabled>
            Choose a country
          </option>
          {choices.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>
      </Field>
      <div className="grid-2">
        <Field label="Port name" htmlFor={id('name')} error={fields.name}>
          <input
            className="input"
            id={id('name')}
            name="name"
            defaultValue={port?.name}
            placeholder="e.g. Jebel Ali"
            required
          />
        </Field>
        <Field
          label="UN/LOCODE"
          htmlFor={id('code')}
          hint="5 characters starting with the country code, e.g. AEJEA; blank if it has none"
          error={fields.code}
        >
          <input
            className="input"
            id={id('code')}
            name="code"
            defaultValue={port?.code ?? ''}
            maxLength={6}
            autoCapitalize="characters"
          />
        </Field>
      </div>
      <Field label="City" htmlFor={id('city')} error={fields.city}>
        <input
          className="input"
          id={id('city')}
          name="city"
          defaultValue={port?.city ?? ''}
          placeholder="e.g. Dubai"
        />
      </Field>
      {port && <ActiveCheckbox isActive={port.isActive} />}
      <FormStatus error={error} fields={fields} />
      <SaveButton pending={pending} label={port ? 'Save' : 'Add port'} />
    </form>
  );
}

export function AddPortButton({
  countries,
  defaultCountry,
}: {
  countries: CountryOptionDto[];
  defaultCountry?: string;
}) {
  return (
    <Drawer title="Add port" label="Add port" buttonClassName="btn btn-primary" icon="plus">
      <PortForm countries={countries} defaultCountry={defaultCountry} />
    </Drawer>
  );
}

export function PortActions({ port, countries }: { port: PortDto; countries: CountryOptionDto[] }) {
  const label = port.code ? `${port.name} (${port.code})` : `${port.name}, ${port.country.name}`;
  return (
    <RowActions
      path={`/platform/ports/${port.id}`}
      name={port.name}
      isActive={port.isActive}
      editTitle={`Edit ${port.name}`}
      confirm={`Delete the port ${label}? This cannot be undone.`}
    >
      <PortForm port={port} countries={countries} />
    </RowActions>
  );
}
