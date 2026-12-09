import type { PermissionKey, SessionInfo } from '@flux/shared';
import type { IconName } from '@/components/icons';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Shown only to platform administrators. */
  platformOnly?: boolean;
  /** Shown only to tenant users holding this permission. */
  permission?: PermissionKey;
  /** Shown only to tenant users holding all of these permissions. */
  permissions?: PermissionKey[];
  /** Highlighted on this exact path only (section home pages). */
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
  /** Shown without a heading, and never collapsed (the dashboard). */
  hideLabel?: boolean;
}

/**
 * Sidebar structure. Later milestones add their screens here (Samples, Reports, ...), each with
 * the permission that gates it and an icon.
 */
export const NAVIGATION: NavGroup[] = [
  {
    label: 'Overview',
    hideLabel: true,
    items: [{ href: '/', label: 'Dashboard', icon: 'dashboard' }],
  },
  {
    label: 'Platform',
    items: [
      {
        href: '/platform/organisation',
        label: 'Organisation settings',
        icon: 'tenants',
        platformOnly: true,
      },
      { href: '/platform/roles', label: 'Roles', icon: 'roles', platformOnly: true },
      { href: '/platform/audit', label: 'Audit log', icon: 'audit', platformOnly: true },
    ],
  },
  {
    // All master data in one menu: dropdown lists (one tab per master type) and the lab's setup
    // lists.
    label: 'Masters',
    items: [
      {
        href: '/platform/masters',
        label: 'FLUX defaults',
        icon: 'reference',
        platformOnly: true,
      },
      {
        href: '/platform/countries',
        label: 'Countries & ports',
        icon: 'globe',
        platformOnly: true,
      },
      {
        href: '/admin/reference-data',
        label: 'Organisation lists',
        icon: 'reference',
        permission: 'reference-data.view',
      },
      {
        href: '/admin/lab/service-types',
        label: 'Service types',
        icon: 'flask',
        permission: 'service-types.view',
      },
      { href: '/admin/lab/kits', label: 'Kits', icon: 'kit', permission: 'kits.view' },
      {
        href: '/admin/lab/bottles',
        label: 'Bottle types',
        icon: 'bottle',
        permission: 'bottle-types.view',
      },
    ],
  },
  {
    label: 'Clients',
    items: [
      { href: '/admin/clients', label: 'Clients', icon: 'clients', permission: 'clients.view' },
      { href: '/admin/vessels', label: 'Vessels', icon: 'vessels', permission: 'vessels.view' },
    ],
  },
  {
    label: 'Samples',
    items: [
      {
        href: '/lab/sample-update',
        label: 'Sample update',
        icon: 'calendar',
        permission: 'sample-update.view',
      },
      { href: '/lab/receiving', label: 'Receiving', icon: 'inbox', permission: 'receiving.view' },
      {
        href: '/lab/receive-register',
        label: 'Receive & register',
        icon: 'plus',
        permissions: ['receiving.create', 'batches.create'],
      },
      {
        href: '/lab/registration-queue',
        label: 'Registration queue',
        icon: 'queue',
        permission: 'registration-queue.view',
      },
      { href: '/lab/testing', label: 'Under testing', icon: 'flask', permission: 'testing.view' },
      { href: '/lab/batches', label: 'Batches', icon: 'batch', permission: 'batches.view' },
      { href: '/lab/samples', label: 'Samples', icon: 'sample', permission: 'samples.view' },
      {
        href: '/lab/reports',
        label: 'Lab reports',
        icon: 'report',
        permission: 'lab-reports.view',
      },
      {
        href: '/lab/review',
        label: 'Report review',
        icon: 'roles',
        permission: 'report-review.view',
      },
      { href: '/lab/publish', label: 'Publish', icon: 'arrow', permission: 'publish.view' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { href: '/admin/users', label: 'Users', icon: 'users', permission: 'users.view' },
      {
        href: '/admin/custom-fields',
        label: 'Custom fields',
        icon: 'fields',
        permission: 'custom-fields.view',
      },
      { href: '/admin/audit', label: 'Audit log', icon: 'audit', permission: 'audit-log.view' },
    ],
  },
];

/** The client portal's navigation (client users see nothing else). */
export const CLIENT_NAVIGATION: NavGroup[] = [
  {
    label: 'Client portal',
    items: [
      {
        href: '/client',
        label: 'Overview',
        icon: 'dashboard',
        permission: 'client-portal.view',
        exact: true,
      },
      {
        href: '/client/samples',
        label: 'Samples',
        icon: 'sample',
        permission: 'client-portal.view',
      },
      {
        href: '/client/reports',
        label: 'Reports',
        icon: 'report',
        permission: 'client-portal.view',
      },
    ],
  },
];

export function canSee(item: NavItem, session: SessionInfo): boolean {
  // The super admin (platform administrator) sees every menu, always.
  if (session.user.isPlatformAdmin) return true;
  if (item.platformOnly) return false;
  if (item.permissions && !item.permissions.every((p) => session.access.permissions.includes(p))) {
    return false;
  }
  if (item.permission) return session.access.permissions.includes(item.permission);
  return true;
}

/** The navigation this user may see; empty groups are dropped. */
export function visibleNavigation(session: SessionInfo): NavGroup[] {
  return (session.client ? CLIENT_NAVIGATION : NAVIGATION)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSee(item, session)),
    }))
    .filter((group) => group.items.length > 0);
}
