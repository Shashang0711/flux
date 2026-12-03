import type {
  ModuleDefinition,
  ModuleKey,
  PermissionDefinition,
  PortalKey,
  RoleDto,
  PORTALS,
} from '@flux/shared';

/** GET /access/catalogue (or /platform/tenants/:id/access/catalogue): what a tenant's roles can grant. */
export interface AccessCatalogue {
  modules: ModuleDefinition[];
  portals: (typeof PORTALS)[number][];
  permissions: PermissionDefinition[];
}

const STAFF_PORTAL_MODULES: Partial<Record<PortalKey, readonly ModuleKey[]>> = {
  ADMIN: ['administration', 'clients', 'vessels', 'lab-setup'],
  LAB: ['receiving', 'samples', 'reports'],
};

export function modulesForRole(
  catalogue: AccessCatalogue,
  role: Pick<RoleDto, 'isSystem' | 'portals'>,
): ModuleDefinition[] {
  if (role.isSystem) return catalogue.modules;

  const portals = catalogue.portals.filter((portal) => role.portals.includes(portal.key));
  return catalogue.modules.filter((module) =>
    portals.some(
      (portal) =>
        portal.requiresModule === module.key ||
        STAFF_PORTAL_MODULES[portal.key]?.includes(module.key),
    ),
  );
}
