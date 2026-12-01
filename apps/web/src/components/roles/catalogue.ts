import type { ModuleDefinition, PermissionDefinition, PORTALS } from '@flux/shared';

/** GET /access/catalogue (or /platform/tenants/:id/access/catalogue): what a tenant's roles can grant. */
export interface AccessCatalogue {
  modules: ModuleDefinition[];
  portals: (typeof PORTALS)[number][];
  permissions: PermissionDefinition[];
}
