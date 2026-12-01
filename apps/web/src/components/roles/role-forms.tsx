'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  PERMISSION_ACTIONS,
  PERMISSION_MENUS,
  type PermissionMenu,
  type RoleDto,
  type RoleUserDto,
} from '@flux/shared';
import { Field, FormStatus } from '@/components/field';
import { StatusBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { useMutation } from '@/hooks/use-mutation';
import { apiFetch } from '@/lib/api';
import type { AccessCatalogue } from './catalogue';
import styles from './tabs.module.css';

/**
 * Role editing forms. Role definitions are changed by the platform administrator only, so
 * `apiBase` is the platform path of the tenant's roles (`/platform/tenants/:id/roles`).
 */
interface RoleApi {
  /** API path of the roles collection, e.g. `/platform/tenants/<id>/roles`. */
  apiBase: string;
}

function SaveButton({ pending, label = 'Save' }: { pending: boolean; label?: string }) {
  return (
    <div className="form-actions">
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? 'Saving…' : label}
      </button>
    </div>
  );
}

export function GeneralForm({
  role,
  disabled,
  apiBase,
}: RoleApi & { role: RoleDto; disabled: boolean }) {
  const { pending, error, fields, success, run } = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const description = String(data.get('description') ?? '').trim();
    await run(
      () =>
        apiFetch(`${apiBase}/${role.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: data.get('name'),
            description: description || null,
            defaultPortal: data.get('defaultPortal'),
            isActive: data.get('isActive') === 'on',
          }),
        }),
      { success: 'Saved.' },
    );
  }
  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <Field label="Role name" htmlFor="name" error={fields.name}>
        <input
          className="input"
          id="name"
          name="name"
          defaultValue={role.name}
          disabled={disabled}
          required
        />
      </Field>
      <Field label="Description" htmlFor="description" error={fields.description}>
        <textarea
          className="textarea"
          id="description"
          name="description"
          rows={2}
          defaultValue={role.description ?? ''}
          disabled={disabled}
        />
      </Field>
      <Field
        label="Default portal"
        htmlFor="defaultPortal"
        hint="Must be one of the role’s portals (Portal Access tab)"
        error={fields.defaultPortal}
      >
        <select
          className="select"
          id="defaultPortal"
          name="defaultPortal"
          defaultValue={role.defaultPortal}
          disabled={disabled}
        >
          {role.portals.map((key) => (
            <option key={key} value={key}>
              {key.charAt(0) + key.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      </Field>
      <label className="check">
        <input type="checkbox" name="isActive" defaultChecked={role.isActive} disabled={disabled} />
        <span>
          Active
          <br />
          <span className="muted">An inactive role grants nothing to its users.</span>
        </span>
      </label>
      <FormStatus error={error} success={success} />
      {!disabled && <SaveButton pending={pending} />}
    </form>
  );
}

function useListSave(
  apiBase: string,
  role: RoleDto,
  path: 'portals' | 'modules' | 'permissions',
  success: string,
) {
  const mutation = useMutation();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget).getAll(path);
    await mutation.run(
      () =>
        apiFetch(`${apiBase}/${role.id}/${path}`, {
          method: 'PUT',
          body: JSON.stringify({ [path]: values }),
        }),
      { success },
    );
  }
  return { ...mutation, onSubmit };
}

export function PortalsForm({
  role,
  catalogue,
  disabled,
  apiBase,
}: RoleApi & {
  role: RoleDto;
  catalogue: AccessCatalogue;
  disabled: boolean;
}) {
  const { pending, error, success, onSubmit } = useListSave(
    apiBase,
    role,
    'portals',
    'Portal access saved.',
  );
  return (
    <form className="form" onSubmit={onSubmit}>
      <p className="muted" style={{ margin: 0 }}>
        Portals this role can enter.
      </p>
      {catalogue.portals.map((portal) => (
        <label key={portal.key} className="check">
          <input
            type="checkbox"
            name="portals"
            value={portal.key}
            defaultChecked={role.portals.includes(portal.key)}
            disabled={disabled}
          />
          <span>
            {portal.name}
            {portal.key === role.defaultPortal && <span className="muted"> (default)</span>}
          </span>
        </label>
      ))}
      <FormStatus error={error} success={success} />
      {!disabled && <SaveButton pending={pending} />}
    </form>
  );
}

export function ModulesForm({
  role,
  catalogue,
  disabled,
  apiBase,
}: RoleApi & {
  role: RoleDto;
  catalogue: AccessCatalogue;
  disabled: boolean;
}) {
  const { pending, error, success, onSubmit } = useListSave(
    apiBase,
    role,
    'modules',
    'Module access saved.',
  );
  return (
    <form className="form" onSubmit={onSubmit}>
      <p className="muted" style={{ margin: 0 }}>
        Modules this role can open. Removing a module also removes its permissions from the role.
      </p>
      {catalogue.modules.map((module) => (
        <label key={module.key} className="check">
          <input
            type="checkbox"
            name="modules"
            value={module.key}
            defaultChecked={role.modules.includes(module.key)}
            disabled={disabled}
          />
          <span>
            {module.name}
            <br />
            <span className="muted">{module.description}</span>
          </span>
        </label>
      ))}
      <FormStatus error={error} success={success} />
      {!disabled && <SaveButton pending={pending} />}
    </form>
  );
}

/** Keeps a menu's row consistent: any action ticks View; unticking View clears the row. */
function syncMenuRow(event: ChangeEvent<HTMLFormElement>) {
  const input = event.target as unknown as HTMLInputElement;
  if (input.type !== 'checkbox' || input.name !== 'permissions') return;
  const [menu, action] = input.value.split('.');
  const row = event.currentTarget.querySelectorAll<HTMLInputElement>(
    `input[name="permissions"][value^="${menu}."]`,
  );
  row.forEach((box) => {
    if (box.disabled) return;
    if (action !== 'view' && input.checked && box.value === `${menu}.view`) box.checked = true;
    if (action === 'view' && !input.checked) box.checked = false;
  });
}

/** Role Permissions tab: per module, a grid of its menus (rows) and actions (columns). */
export function PermissionsForm({
  role,
  catalogue,
  disabled,
  apiBase,
}: RoleApi & {
  role: RoleDto;
  catalogue: AccessCatalogue;
  disabled: boolean;
}) {
  const { pending, error, success, onSubmit } = useListSave(
    apiBase,
    role,
    'permissions',
    'Permissions saved.',
  );
  const offered = new Set(catalogue.permissions.map((p) => p.key));
  const menusOf = (module: string) =>
    PERMISSION_MENUS.filter(
      (m) => m.module === module && m.actions.some((a) => offered.has(`${m.key}.${a}`)),
    );
  const modules = catalogue.modules.filter((m) => menusOf(m.key).length > 0);
  const granted = new Set<string>(role.permissions);
  return (
    <form onSubmit={onSubmit} onChange={syncMenuRow}>
      <p className="muted" style={{ marginTop: 0 }}>
        What this role can do on each menu. Any action also gives View. A module must be enabled in
        Module Access first.
      </p>
      {modules.map((module) => {
        const enabled = role.modules.includes(module.key);
        const menus = menusOf(module.key);
        const actions = PERMISSION_ACTIONS.filter((a) =>
          menus.some((m) => (m.actions as readonly string[]).includes(a.key)),
        );
        return (
          <fieldset key={module.key} className={styles.permissionGroup}>
            <legend>
              {module.name}
              {!enabled && <span className="muted"> · module not enabled for this role</span>}
            </legend>
            <div className={styles.matrixWrap}>
              <table className={styles.matrix}>
                <thead>
                  <tr>
                    <th scope="col">Menu</th>
                    {actions.map((a) => (
                      <th key={a.key} scope="col">
                        {a.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {menus.map((menu) => (
                    <tr key={menu.key}>
                      <th scope="row">{menu.name}</th>
                      {actions.map((a) => {
                        const key = `${menu.key}.${a.key}`;
                        if (!(menu.actions as readonly string[]).includes(a.key)) {
                          return (
                            <td key={a.key} className="muted" aria-label="Not applicable">
                              —
                            </td>
                          );
                        }
                        const hint = (menu as PermissionMenu).hints?.[a.key];
                        return (
                          <td key={a.key}>
                            <input
                              type="checkbox"
                              name="permissions"
                              value={key}
                              aria-label={`${menu.name}: ${a.name}`}
                              title={hint}
                              defaultChecked={granted.has(key)}
                              disabled={disabled || !enabled}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        );
      })}
      <div className="stack" style={{ gap: 12 }}>
        <FormStatus error={error} success={success} />
        {!disabled && <SaveButton pending={pending} />}
      </div>
    </form>
  );
}

/** Assigned Users tab, read-only: the tenant assigns roles from each user's page. */
export function AssignedUsers({ assigned }: { assigned: RoleUserDto[] }) {
  return (
    <DataTable
      label="Assigned users"
      rows={assigned}
      rowKey={(u) => u.id}
      empty="No users have this role."
      columns={[
        { header: 'Name', primary: true, cell: (u) => u.name },
        { header: 'Email', cell: (u) => u.email },
        { header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
      ]}
    />
  );
}

/** Clone From → New Role Name with the copy options from the specification. */
export function CloneRoleButton({
  role,
  apiBase,
  pageBase,
}: RoleApi & {
  role: RoleDto;
  /** Page path of the roles list; the clone opens at `${pageBase}/<id>`. */
  pageBase: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { pending, error, fields, run } = useMutation();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(
      () =>
        apiFetch<RoleDto>(`${apiBase}/${role.id}/clone`, {
          method: 'POST',
          body: JSON.stringify({
            name: data.get('name'),
            copyPortals: data.get('copyPortals') === 'on',
            copyModules: data.get('copyModules') === 'on',
            copyPermissions: data.get('copyPermissions') === 'on',
          }),
        }),
      {
        onSuccess: ({ data: clone }) => {
          dialog.current?.close();
          router.push(`${pageBase}/${clone.id}`);
        },
        refresh: false,
      },
    );
  }

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Clone role
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        onClose={() => setOpen(false)}
        aria-labelledby="clone-title"
      >
        {open && (
          <form className="form" onSubmit={onSubmit} noValidate>
            <h2 id="clone-title" className="card-title" style={{ margin: 0 }}>
              Clone “{role.name}”
            </h2>
            <Field label="New role name" htmlFor="clone-name" error={fields.name}>
              <input
                className="input"
                id="clone-name"
                name="name"
                defaultValue={`${role.name} (copy)`}
                required
              />
            </Field>
            <fieldset className="stack" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
              <legend className="field-label" style={{ marginBottom: 8 }}>
                Copy
              </legend>
              <label className="check">
                <input type="checkbox" name="copyPortals" defaultChecked /> Portal access
              </label>
              <label className="check">
                <input type="checkbox" name="copyModules" defaultChecked /> Module access
              </label>
              <label className="check">
                <input type="checkbox" name="copyPermissions" defaultChecked /> Role permissions
              </label>
            </fieldset>
            <FormStatus error={error} fields={fields} />
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={pending}>
                {pending ? 'Cloning…' : 'Clone'}
              </button>
              <button className="btn" type="button" onClick={() => dialog.current?.close()}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
