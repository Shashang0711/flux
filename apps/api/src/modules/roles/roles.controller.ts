import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  MODULES,
  PERMISSIONS,
  PORTALS,
  cloneRoleSchema,
  createRoleSchema,
  roleListFilterSchema,
  roleUserIdsSchema,
  setRoleModulesSchema,
  setRolePermissionsSchema,
  setRolePortalsSchema,
  updateRoleSchema,
  type ModuleKey,
  type PageQuery,
  type RoleDto,
  type RoleListFilter,
  type RoleSummaryDto,
  type RoleUserDto,
  type UpdateRoleRequest,
} from '@flux/shared';
import type { z } from 'zod';
import { Paginated, pageQuerySchema } from '../../common/pagination/pagination';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import type { AuthUser, TenantContext } from '../auth/auth.types';
import {
  CurrentTenant,
  CurrentUser,
  RequirePermission,
  RequirePlatformAdmin,
} from '../auth/decorators';
import { RolesService } from './roles.service';

const listQuerySchema = pageQuerySchema.extend(roleListFilterSchema.shape);
const body = <T extends z.ZodType>(schema: T) => Body(new ZodValidationPipe(schema));

function catalogueFor(licensed: readonly ModuleKey[]) {
  return {
    modules: MODULES.filter((m) => licensed.includes(m.key)),
    portals: PORTALS.filter(
      (p) => p.requiresModule === null || licensed.includes(p.requiresModule),
    ),
    permissions: PERMISSIONS.filter((p) => licensed.includes(p.module)),
  };
}

/** The permission catalogue as it applies to the caller's tenant (licensed modules only). */
@Controller('access')
@RequirePermission('roles.view')
export class AccessCatalogueController {
  @Get('catalogue')
  catalogue(@CurrentUser() user: AuthUser) {
    return catalogueFor(user.modules);
  }
}

/**
 * Roles of the caller's tenant, read-only: role definitions (portals, modules, permissions)
 * are managed by the platform administrator (see PlatformRolesController). Tenant users with
 * user.manage can still assign existing roles to their staff.
 */
@Controller('roles')
@RequirePermission('roles.view')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query(new ZodValidationPipe(listQuerySchema)) query: PageQuery & RoleListFilter,
  ): Promise<Paginated<RoleSummaryDto>> {
    return this.roles.list(tenant, query);
  }

  @Get(':id')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoleDto> {
    return this.roles.get(tenant, id);
  }

  @Get(':id/users')
  users(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoleUserDto[]> {
    return this.roles.users(tenant, id);
  }

  /** Assigning roles is user management, so it needs user.manage. */
  @Post(':id/users')
  @RequirePermission('users.edit')
  addUsers(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @body(roleUserIdsSchema) input: z.output<typeof roleUserIdsSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleUserDto[]> {
    return this.roles.addUsers(tenant, id, input.userIds, actor);
  }

  @Delete(':id/users/:userId')
  @RequirePermission('users.edit')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeUser(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.roles.removeUser(tenant, id, userId, actor);
  }
}

/**
 * Platform administrator: defines each tenant's roles, with the role tabs from the
 * specification (Portal Access, Module Access, Role Permissions) and cloning.
 */
@Controller('platform/tenants/:tenantId')
@RequirePlatformAdmin()
export class PlatformRolesController {
  constructor(private readonly roles: RolesService) {}

  /** What this tenant's roles can grant (its licensed modules only). */
  @Get('access/catalogue')
  async catalogue(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return catalogueFor(await this.roles.licensedModules(await this.roles.tenant(tenantId)));
  }

  @Get('roles')
  async list(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query(new ZodValidationPipe(listQuerySchema)) query: PageQuery & RoleListFilter,
  ): Promise<Paginated<RoleSummaryDto>> {
    return this.roles.list(await this.roles.tenant(tenantId), query);
  }

  @Get('roles/:id')
  async get(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoleDto> {
    return this.roles.get(await this.roles.tenant(tenantId), id);
  }

  @Post('roles')
  async create(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @body(createRoleSchema) input: z.output<typeof createRoleSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.create(await this.roles.tenant(tenantId), input, actor);
  }

  @Patch('roles/:id')
  async update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @body(updateRoleSchema) input: UpdateRoleRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.update(await this.roles.tenant(tenantId), id, input, actor);
  }

  @Put('roles/:id/portals')
  async setPortals(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @body(setRolePortalsSchema) input: z.output<typeof setRolePortalsSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.setPortals(await this.roles.tenant(tenantId), id, input.portals, actor);
  }

  @Put('roles/:id/modules')
  async setModules(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @body(setRoleModulesSchema) input: z.output<typeof setRoleModulesSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.setModules(await this.roles.tenant(tenantId), id, input.modules, actor);
  }

  @Put('roles/:id/permissions')
  async setPermissions(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @body(setRolePermissionsSchema) input: z.output<typeof setRolePermissionsSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.setPermissions(
      await this.roles.tenant(tenantId),
      id,
      input.permissions,
      actor,
    );
  }

  @Post('roles/:id/clone')
  async clone(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @body(cloneRoleSchema) input: z.output<typeof cloneRoleSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<RoleDto> {
    return this.roles.clone(await this.roles.tenant(tenantId), id, input, actor);
  }

  /** Assigned Users tab (read-only here: assignment is the tenant's user management). */
  @Get('roles/:id/users')
  async users(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoleUserDto[]> {
    return this.roles.users(await this.roles.tenant(tenantId), id);
  }
}
