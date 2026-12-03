'use client';

import { useState, type FormEvent } from 'react';
import { PASSWORD_MIN_LENGTH } from '@flux/shared';
import { DetailsCard } from '@/components/detail-list';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';

/** The password card: changing it happens in a drawer. */
export function PasswordCard() {
  return (
    <DetailsCard
      title="Password"
      edit={
        <Drawer
          title="Change password"
          description="Your other sessions are signed out when you change it."
          label="Change password"
          icon="edit"
        >
          <ChangePasswordForm />
        </Drawer>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        Use a password you don’t use anywhere else.
      </p>
    </DetailsCard>
  );
}

function ChangePasswordForm() {
  const { pending, error, fields, run } = useMutation();
  const [mismatch, setMismatch] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get('newPassword'));
    if (newPassword !== data.get('confirmPassword')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    await run(
      () =>
        apiFetch<void>('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword: data.get('currentPassword'), newPassword }),
        }),
      {
        success: 'Password changed. Your other sessions have been signed out.',
        refresh: false,
      },
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field label="Current password" htmlFor="currentPassword" error={fields.currentPassword}>
        <input
          className="input"
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <Field
        label="New password"
        htmlFor="newPassword"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={fields.newPassword}
      >
        <input
          className="input"
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          required
        />
      </Field>
      <Field
        label="Confirm new password"
        htmlFor="confirmPassword"
        error={mismatch ? 'Passwords do not match' : undefined}
      >
        <input
          className="input"
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
      </Field>
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Change password'}
        </button>
      </div>
    </form>
  );
}
