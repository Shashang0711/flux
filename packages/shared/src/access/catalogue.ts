import { MODULES, type ModuleKey } from '../tenancy/modules';

/** The four FLUX portals. A role grants entry to one or more of them. */
export const PORTALS = [
  { key: 'ADMIN', name: 'Admin', requiresModule: null },
  { key: 'LAB', name: 'Lab', requiresModule: null },
  { key: 'CLIENT', name: 'Client Portal', requiresModule: 'client-portal' },
  { key: 'FINANCE', name: 'Finance', requiresModule: 'finance' },
] as const satisfies readonly { key: string; name: string; requiresModule: ModuleKey | null }[];

export type PortalKey = (typeof PORTALS)[number]['key'];
export const PORTAL_KEYS = PORTALS.map((p) => p.key) as [PortalKey, ...PortalKey[]];

/** Portals the built-in Administrator role grants (the client portal is for client users). */
export const SYSTEM_ROLE_PORTALS: readonly PortalKey[] = ['ADMIN', 'LAB', 'FINANCE'];

/** What a role may do on a menu. */
export const PERMISSION_ACTIONS = [
  { key: 'view', name: 'View' },
  { key: 'create', name: 'Create' },
  { key: 'edit', name: 'Edit' },
  { key: 'delete', name: 'Delete' },
  { key: 'approve', name: 'Approve / reject' },
  { key: 'publish', name: 'Publish' },
] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]['key'];

export interface PermissionMenu {
  /** Menu key: permission keys are `${menu}.${action}`. */
  key: string;
  module: ModuleKey;
  name: string;
  /** Only the actions this menu really has (e.g. vessels are deactivated, never deleted). */
  actions: readonly PermissionAction[];
  /** What each action allows, shown in the role editor. */
  hints?: Partial<Record<PermissionAction, string>>;
}

/**
 * Permissions per menu: each sidebar menu has View plus the actions it supports. Roles combine
 * these; organisations cannot invent keys. Keys are stored in the database: never rename one,
 * only add or retire (the M22 migration converted the earlier module-wide keys).
 */
export const PERMISSION_MENUS = [
  // Administration (core)
  {
    key: 'users',
    module: 'administration',
    name: 'Users',
    actions: ['view', 'create', 'edit'],
    hints: { edit: 'Edit, disable, reset passwords and assign roles' },
  },
  { key: 'roles', module: 'administration', name: 'Roles', actions: ['view'] },
  {
    key: 'reference-data',
    module: 'administration',
    name: 'Organisation lists',
    actions: ['view', 'create', 'edit', 'delete'],
    hints: { edit: 'Edit own values; hide or show FLUX values' },
  },
  {
    key: 'custom-fields',
    module: 'administration',
    name: 'Custom fields',
    actions: ['view', 'create', 'edit'],
  },
  { key: 'audit-log', module: 'administration', name: 'Audit log', actions: ['view'] },

  // Clients
  {
    key: 'clients',
    module: 'clients',
    name: 'Clients',
    actions: ['view', 'create', 'edit'],
    hints: { edit: 'Addresses, contacts, billing parties and notification rules' },
  },

  // Vessels & fleets
  {
    key: 'vessels',
    module: 'vessels',
    name: 'Vessels',
    actions: ['view', 'create', 'edit'],
    hints: { edit: 'Client relationships, fleets, billing/contact/notification overrides' },
  },

  // Laboratory setup
  {
    key: 'service-types',
    module: 'lab-setup',
    name: 'Service types',
    actions: ['view', 'create', 'edit'],
    hints: { edit: 'Categories, registration fields and parameters' },
  },
  { key: 'kits', module: 'lab-setup', name: 'Kits', actions: ['view', 'create', 'edit'] },
  {
    key: 'bottle-types',
    module: 'lab-setup',
    name: 'Bottle types',
    actions: ['view', 'create', 'edit'],
  },

  // Receiving
  {
    key: 'receiving',
    module: 'receiving',
    name: 'Receiving',
    actions: ['view', 'create', 'edit'],
    hints: {
      create: 'Create airway bills and receive kits',
      edit: 'Edit, close/reopen airway bills; edit or cancel kits',
    },
  },
  {
    key: 'registration-queue',
    module: 'receiving',
    name: 'Registration queue',
    actions: ['view'],
  },

  // Samples
  { key: 'testing', module: 'samples', name: 'Under testing', actions: ['view'] },
  {
    key: 'batches',
    module: 'samples',
    name: 'Batches',
    actions: ['view', 'create'],
    hints: { create: 'Register batches and samples' },
  },
  {
    key: 'samples',
    module: 'samples',
    name: 'Samples',
    actions: ['view', 'edit'],
    hints: { edit: 'Enter and upload test results, attachments' },
  },

  // Reports
  { key: 'sample-update', module: 'reports', name: 'Sample update', actions: ['view'] },
  {
    key: 'lab-reports',
    module: 'reports',
    name: 'Lab reports',
    actions: ['view', 'create', 'edit'],
    hints: { create: 'Upload lab reports for review', edit: 'Upload a new version' },
  },
  {
    key: 'report-review',
    module: 'reports',
    name: 'Report review',
    actions: ['view', 'approve'],
  },
  { key: 'publish', module: 'reports', name: 'Publish', actions: ['view', 'publish'] },

  // Client portal (fixed access of client users)
  {
    key: 'client-portal',
    module: 'client-portal',
    name: 'Client portal',
    actions: ['view'],
    hints: { view: 'Own vessels, samples and published reports' },
  },

  // Finance
  {
    key: 'invoices',
    module: 'finance',
    name: 'Invoices',
    actions: ['view', 'create', 'edit', 'delete'],
  },
] as const satisfies readonly PermissionMenu[];

type Menus = (typeof PERMISSION_MENUS)[number];
type KeysOf<M> = M extends { key: infer K extends string; actions: readonly (infer A)[] }
  ? `${K}.${A & string}`
  : never;

export interface PermissionDefinition {
  key: string;
  module: ModuleKey;
  menu: string;
  action: PermissionAction;
  name: string;
  /** Holding this permission also grants these (any action implies View of its menu). */
  implies?: readonly string[];
}

/** Extra grants an action needs to be usable (e.g. assigning roles needs to see them). */
const EXTRA_IMPLIES: Record<string, readonly string[]> = {
  'users.create': ['roles.view'],
  'users.edit': ['roles.view'],
};

/** Every permission, flattened from the menus. */
export const PERMISSIONS: readonly (PermissionDefinition & { key: KeysOf<Menus> })[] =
  PERMISSION_MENUS.flatMap((menu: PermissionMenu) =>
    menu.actions.map((action) => {
      const key = `${menu.key}.${action}`;
      const implies = [
        ...(action === 'view' ? [] : [`${menu.key}.view`]),
        ...(EXTRA_IMPLIES[key] ?? []),
      ];
      return {
        key: key as KeysOf<Menus>,
        module: menu.module,
        menu: menu.key,
        action,
        name: `${menu.name}: ${PERMISSION_ACTIONS.find((a) => a.key === action)!.name}`,
        ...(implies.length ? { implies } : {}),
      };
    }),
  );

export type PermissionKey = KeysOf<Menus>;
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key) as [PermissionKey, ...PermissionKey[]];

export function isPermissionKey(value: string): value is PermissionKey {
  return PERMISSIONS.some((p) => p.key === value);
}

export function permissionModule(key: PermissionKey): ModuleKey {
  return PERMISSIONS.find((p) => p.key === key)!.module;
}

/** A role as needed to compute access. */
export interface RoleAccessInput {
  isActive: boolean;
  /** The built-in Administrator role: everything the tenant is licensed for. */
  isSystem: boolean;
  portals: readonly string[];
  modules: readonly string[];
  permissions: readonly string[];
}

export interface EffectiveAccess {
  portals: PortalKey[];
  /** Modules the user can open (licensed and granted by at least one role). */
  modules: ModuleKey[];
  permissions: PermissionKey[];
}

/**
 * Computes a user's access from their roles and their tenant's effective (core + licensed)
 * modules. A permission counts only if its module is licensed to the tenant AND granted to
 * the same role; implied permissions are added. Unknown keys are ignored.
 */
export function computeAccess(
  tenantModules: readonly string[],
  roles: readonly RoleAccessInput[],
): EffectiveAccess {
  const licensed = new Set(tenantModules);
  const portals = new Set<string>();
  const modules = new Set<string>();
  const permissions = new Set<string>();

  for (const role of roles) {
    if (!role.isActive) continue;
    const roleModules = role.isSystem ? [...licensed] : role.modules.filter((m) => licensed.has(m));
    roleModules.forEach((m) => modules.add(m));

    const granted = role.isSystem
      ? PERMISSIONS.filter((p) => licensed.has(p.module)).map((p) => p.key)
      : role.permissions.filter(
          (key) => isPermissionKey(key) && roleModules.includes(permissionModule(key)),
        );
    for (const key of granted) {
      permissions.add(key);
      const def: PermissionDefinition | undefined = PERMISSIONS.find((p) => p.key === key);
      def?.implies?.forEach((implied) => permissions.add(implied));
    }

    for (const portal of role.isSystem ? SYSTEM_ROLE_PORTALS : role.portals) {
      const def = PORTALS.find((p) => p.key === portal);
      if (def && (def.requiresModule === null || licensed.has(def.requiresModule))) {
        portals.add(def.key);
      }
    }
  }

  return {
    portals: PORTALS.filter((p) => portals.has(p.key)).map((p) => p.key),
    modules: MODULES.filter((m) => modules.has(m.key)).map((m) => m.key),
    permissions: PERMISSIONS.filter((p) => permissions.has(p.key)).map((p) => p.key),
  };
}
