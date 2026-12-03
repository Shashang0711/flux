'use client';

import type { FormEvent } from 'react';
import { PASSWORD_MIN_LENGTH, type RoleSummaryDto, type UserDto } from '@flux/shared';
import { DetailList, DetailsCard } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import { RoleCheckboxes } from '../../role-checkboxes';

const dateTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Never';

/** Name and email, read-only; editors change them in a drawer. */
export function UserDetails({ user, canManage }: { user: UserDto; canManage: boolean }) {
  return (
    <DetailsCard
      title="Details"
      edit={
        canManage && (
          <Drawer title={`Edit ${user.name}`} label="Edit" icon="edit">
            <UserDetailsForm user={user} />
          </Drawer>
        )
      }
    >
      <DetailList
        items={[
          { label: 'Name', value: user.name },
          { label: 'Email', value: user.email },
          { label: 'Last sign-in', value: dateTime(user.lastLoginAt) },
          { label: 'Created', value: dateTime(user.createdAt) },
        ]}
      />
    </DetailsCard>
  );
}

function UserDetailsForm({ user }: { user: UserDto }) {
  const { pending, error, fields, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(
      () =>
        apiFetch(`/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: data.get('name'), email: data.get('email') }),
        }),
      { success: 'User saved' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field label="Name" htmlFor="name" error={fields.name}>
        <input className="input" id="name" name="name" defaultValue={user.name} required />
      </Field>
      <Field label="Email" htmlFor="email" error={fields.email}>
        <input
          className="input"
          id="email"
          name="email"
          type="email"
          defaultValue={user.email}
          required
        />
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

/** The user's roles; editors choose them in a drawer. */
export function UserRoles({
  user,
  roles,
  canManage,
}: {
  user: UserDto;
  roles: RoleSummaryDto[];
  canManage: boolean;
}) {
  return (
    <DetailsCard
      title="Roles"
      edit={
        canManage &&
        roles.length > 0 && (
          <Drawer title="Roles" description={user.name} label="Edit roles" icon="edit">
            <UserRolesForm user={user} roles={roles} />
          </Drawer>
        )
      }
    >
      {user.roles.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          No roles assigned.
        </p>
      ) : (
        <ul className="chips">
          {user.roles.map((r) => (
            <li key={r.id} className="badge badge-brand">
              {r.name}
            </li>
          ))}
        </ul>
      )}
    </DetailsCard>
  );
}

function UserRolesForm({ user, roles }: { user: UserDto; roles: RoleSummaryDto[] }) {
  const { pending, error, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const roleIds = new FormData(event.currentTarget).getAll('roleIds');
    await run(
      () =>
        apiFetch(`/users/${user.id}/roles`, { method: 'PUT', body: JSON.stringify({ roleIds }) }),
      { success: 'Roles updated. Access changes apply immediately.' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit}>
      <RoleCheckboxes roles={roles} selected={user.roles.map((r) => r.id)} />
      <FormStatus error={error} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save roles'}
        </button>
      </div>
    </form>
  );
}

export function UserStatusCard({ user }: { user: UserDto }) {
  const { pending, error, run } = useMutation();
  const disabled = user.status === 'DISABLED';
  async function toggle() {
    if (
      !disabled &&
      !window.confirm(`Disable ${user.name}? They will be signed out immediately.`)
    ) {
      return;
    }
    await run(() =>
      apiFetch(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: disabled ? 'ACTIVE' : 'DISABLED' }),
      }),
    );
  }
  return (
    <section className="card">
      <h2 className="card-title">Access</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        {disabled
          ? 'This user is disabled and cannot sign in.'
          : 'Disabling signs the user out everywhere and blocks sign-in.'}
      </p>
      <FormStatus error={error} />
      <button
        type="button"
        className={`btn ${disabled ? 'btn-primary' : 'btn-danger'}`}
        onClick={toggle}
        disabled={pending}
      >
        {disabled ? 'Enable user' : 'Disable user'}
      </button>
    </section>
  );
}

/** Sets a new temporary password (in a drawer). */
export function ResetPasswordCard({ user }: { user: UserDto }) {
  return (
    <DetailsCard
      title="Password"
      edit={
        <Drawer title="Reset password" description={user.name} label="Reset password">
          <ResetPasswordForm user={user} />
        </Drawer>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        Set a temporary password if {user.name} cannot sign in. They are signed out everywhere.
      </p>
    </DetailsCard>
  );
}

function ResetPasswordForm({ user }: { user: UserDto }) {
  const { pending, error, fields, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    await run(
      () =>
        apiFetch<void>(`/users/${user.id}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ password }),
        }),
      {
        success: 'Password set. The user has been signed out everywhere.',
        refresh: false,
      },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field
        label="New temporary password"
        htmlFor="reset-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={fields.password}
      >
        <input
          className="input"
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
        />
      </Field>
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Set password'}
        </button>
      </div>
    </form>
  );
}
