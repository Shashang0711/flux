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
  auditListFilterSchema,
  createMasterTypeSchema,
  createReferenceItemSchema,
  masterKeySchema,
  referenceListQuerySchema,
  referenceVisibilitySchema,
  updateMasterTypeSchema,
  updateReferenceItemSchema,
  type AuditListFilter,
  type AuditLogDto,
  type MasterTypeDto,
  type PageQuery,
  type ReferenceItemDto,
  type ReferenceListKey,
  type ReferenceListQuery,
  type UpdateReferenceItemRequest,
} from '@flux/shared';
import type { z } from 'zod';
import { Paginated, pageQuerySchema } from '../../common/pagination/pagination';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditLogService } from '../audit/audit-log.service';
import type { AuthUser, TenantContext } from '../auth/auth.types';
import {
  CurrentTenant,
  CurrentUser,
  RequirePermission,
  RequirePlatformAdmin,
} from '../auth/decorators';
import { PlatformReferenceDataService } from './platform-reference-data.service';
import { ReferenceDataService } from './reference-data.service';

/** A master type key in the URL (existence is checked by the services). */
const listParam = new ZodValidationPipe(masterKeySchema);

/** Reference data as seen by a tenant: FLUX defaults plus its own items. */
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly reference: ReferenceDataService) {}

  /** Master types available to the caller's organisation (active, by licensed module). */
  @Get()
  lists(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
  ): Promise<MasterTypeDto[]> {
    return this.reference.types(tenant, user);
  }

  /** Any user of the tenant may read lists (forms need them for dropdowns). */
  @Get(':list')
  items(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('list', listParam) list: ReferenceListKey,
    @Query(new ZodValidationPipe(referenceListQuerySchema)) query: ReferenceListQuery,
  ): Promise<ReferenceItemDto[]> {
    return this.reference.list(tenant, user, list, query);
  }

  @Post(':list')
  @RequirePermission('reference-data.create')
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('list', listParam) list: ReferenceListKey,
    @Body(new ZodValidationPipe(createReferenceItemSchema))
    body: z.output<typeof createReferenceItemSchema>,
  ): Promise<ReferenceItemDto> {
    return this.reference.create(tenant, list, body, user);
  }

  @Patch(':list/:id')
  @RequirePermission('reference-data.edit')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('list', listParam) list: ReferenceListKey,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateReferenceItemSchema)) body: UpdateReferenceItemRequest,
  ): Promise<ReferenceItemDto> {
    return this.reference.update(tenant, list, id, body, user);
  }

  @Delete(':list/:id')
  @RequirePermission('reference-data.delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('list', listParam) list: ReferenceListKey,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.reference.remove(tenant, list, id, user);
  }

  @Put(':list/:id/visibility')
  @RequirePermission('reference-data.edit')
  setVisibility(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('list', listParam) list: ReferenceListKey,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(referenceVisibilitySchema)) body: { hidden: boolean },
  ): Promise<ReferenceItemDto> {
    return this.reference.setVisibility(tenant, list, id, body.hidden, user);
  }
}

/** Masters (master types and their FLUX default values), managed by the super admin. */
@Controller('platform')
@RequirePlatformAdmin()
export class PlatformReferenceDataController {
  constructor(
    private readonly reference: PlatformReferenceDataService,
    private readonly audit: AuditLogService,
  ) {}

  @Get('master-types')
  types(): Promise<MasterTypeDto[]> {
    return this.reference.listTypes();
  }

  @Post('master-types')
  createType(
    @Body(new ZodValidationPipe(createMasterTypeSchema))
    body: z.output<typeof createMasterTypeSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<MasterTypeDto> {
    return this.reference.createType(body, actor);
  }

  @Patch('master-types/:list')
  updateType(
    @Param('list', listParam) list: ReferenceListKey,
    @Body(new ZodValidationPipe(updateMasterTypeSchema))
    body: z.output<typeof updateMasterTypeSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<MasterTypeDto> {
    return this.reference.updateType(list, body, actor);
  }

  @Delete('master-types/:list')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteType(
    @Param('list', listParam) list: ReferenceListKey,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.reference.deleteType(list, actor);
  }

  @Get('reference-data/:list')
  items(@Param('list', listParam) list: ReferenceListKey): Promise<ReferenceItemDto[]> {
    return this.reference.list(list);
  }

  @Post('reference-data/:list')
  create(
    @Param('list', listParam) list: ReferenceListKey,
    @Body(new ZodValidationPipe(createReferenceItemSchema))
    body: z.output<typeof createReferenceItemSchema>,
    @CurrentUser() actor: AuthUser,
  ): Promise<ReferenceItemDto> {
    return this.reference.create(list, body, actor);
  }

  @Patch('reference-data/:list/:id')
  update(
    @Param('list', listParam) list: ReferenceListKey,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateReferenceItemSchema)) body: UpdateReferenceItemRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<ReferenceItemDto> {
    return this.reference.update(list, id, body, actor);
  }

  @Delete('reference-data/:list/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('list', listParam) list: ReferenceListKey,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.reference.remove(list, id, actor);
  }

  /** Platform-level audit entries (not any tenant's). */
  @Get('audit-logs')
  auditLogs(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(auditListFilterSchema.shape)))
    query: PageQuery & AuditListFilter,
  ): Promise<Paginated<AuditLogDto>> {
    return this.audit.listPlatform(query);
  }
}
