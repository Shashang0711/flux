import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  MODULES,
  SYSTEM_MASTER_KEYS,
  createMasterTypeSchema,
  createReferenceItemSchema,
  updateMasterTypeSchema,
  type MasterTypeDto,
  type ReferenceItemDto,
  type ReferenceListKey,
  type UpdateReferenceItemRequest,
} from '@flux/shared';
import type { z } from 'zod';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../database/prisma.service';
import { fieldChanges, recordAudit } from '../audit/audit';
import type { AuthUser } from '../auth/auth.types';
import {
  CODE_TAKEN,
  ITEM_ORDER,
  MASTER_TYPE_ORDER,
  VALUE_IN_USE,
  findMasterType,
  isInUse,
  isUniqueViolation,
  toMasterTypeDto,
  toReferenceItemDto,
  valueExtras,
} from './reference-items';

const ITEM_AUDITED = [
  'code',
  'name',
  'description',
  'groupName',
  'category',
  'sortOrder',
  'isActive',
] as const;
const TYPE_AUDITED = [
  'key',
  'name',
  'description',
  'module',
  'usesCategories',
  'supportsGrouping',
  'isActive',
  'sortOrder',
] as const;

const TYPE_KEY_TAKEN = () =>
  AppException.conflict('A master type with this code already exists', {
    fields: [{ path: 'key', message: 'Code is already in use' }],
  });

function assertModule(module: string | null | undefined): void {
  if (module && !MODULES.some((m) => m.key === module)) {
    throw AppException.badRequest('Unknown module', {
      fields: [{ path: 'module', message: 'Choose one of the FLUX modules' }],
    });
  }
}

/**
 * Masters, managed by the super admin through the owner connection: master types and their
 * FLUX default values (tenant_id NULL). Changes are audited as platform-level entries.
 */
@Injectable()
export class PlatformReferenceDataService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Master types ────────────────────────────────────────────────────────

  async listTypes(): Promise<MasterTypeDto[]> {
    const [types, counts] = await Promise.all([
      this.prisma.masterType.findMany({ orderBy: MASTER_TYPE_ORDER }),
      this.prisma.referenceItem.groupBy({
        by: ['listKey'],
        where: { tenantId: null },
        _count: { _all: true },
      }),
    ]);
    const count = (key: string) => counts.find((c) => c.listKey === key)?._count._all ?? 0;
    return types.map((t) => toMasterTypeDto(t, count(t.key)));
  }

  async createType(
    input: z.output<typeof createMasterTypeSchema>,
    actor: AuthUser,
  ): Promise<MasterTypeDto> {
    assertModule(input.module);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const type = await tx.masterType.create({
          data: {
            key: input.key,
            name: input.name,
            description: input.description ?? null,
            module: input.module ?? null,
            usesCategories: input.usesCategories,
            supportsGrouping: input.supportsGrouping,
            fields: input.fields as Prisma.InputJsonValue,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
          },
        });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'master-type.created',
          entity: { type: 'master-type', id: type.id, label: type.name },
          changes: fieldChanges(null, type, TYPE_AUDITED),
        });
        return toMasterTypeDto(type, 0);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw TYPE_KEY_TAKEN();
      throw error;
    }
  }

  async updateType(
    key: ReferenceListKey,
    input: z.output<typeof updateMasterTypeSchema>,
    actor: AuthUser,
  ): Promise<MasterTypeDto> {
    assertModule(input.module);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await findMasterType(tx, key);
        if (before.isSystem && input.key !== undefined && input.key !== before.key) {
          throw AppException.badRequest('The code of a system master type cannot change', {
            fields: [{ path: 'key', message: 'FLUX relies on this code' }],
          });
        }
        if (before.isSystem && input.isActive === false) {
          throw AppException.badRequest('A system master type cannot be deactivated');
        }
        const { fields, ...rest } = input;
        const updated = await tx.masterType.update({
          where: { id: before.id },
          data: { ...rest, ...(fields ? { fields: fields as Prisma.InputJsonValue } : {}) },
        });
        const changes = fieldChanges(before, updated, TYPE_AUDITED);
        if (fields && JSON.stringify(fields) !== JSON.stringify(before.fields)) {
          changes.fields = { from: before.fields, to: updated.fields };
        }
        if (Object.keys(changes).length > 0) {
          await recordAudit(tx, {
            tenantId: null,
            actor,
            action: 'master-type.updated',
            entity: { type: 'master-type', id: updated.id, label: updated.name },
            changes,
          });
        }
        const valueCount = await tx.referenceItem.count({
          where: { listKey: updated.key, tenantId: null },
        });
        return toMasterTypeDto(updated, valueCount);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw TYPE_KEY_TAKEN();
      throw error;
    }
  }

  /**
   * Deletes a master type with its FLUX default values. Refused for system types, and while
   * organisations have their own values in it or any value is in use.
   */
  async deleteType(key: ReferenceListKey, actor: AuthUser): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const type = await findMasterType(tx, key);
        if (type.isSystem || (SYSTEM_MASTER_KEYS as readonly string[]).includes(type.key)) {
          throw AppException.badRequest('FLUX relies on this master type; it cannot be deleted');
        }
        const tenantValues = await tx.referenceItem.count({
          where: { listKey: key, tenantId: { not: null } },
        });
        if (tenantValues > 0) {
          throw AppException.conflict(
            `Organisations have added ${tenantValues} value(s) of their own to this type. Deactivate it instead.`,
          );
        }
        await tx.referenceItem.deleteMany({ where: { listKey: key, tenantId: null } });
        await tx.masterType.delete({ where: { id: type.id } });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'master-type.deleted',
          entity: { type: 'master-type', id: type.id, label: type.name },
          changes: { key: { from: type.key, to: null } },
        });
      });
    } catch (error) {
      if (isInUse(error)) throw VALUE_IN_USE();
      throw error;
    }
  }

  // ─── Values (FLUX defaults) ──────────────────────────────────────────────

  async list(list: ReferenceListKey): Promise<ReferenceItemDto[]> {
    await findMasterType(this.prisma, list);
    const items = await this.prisma.referenceItem.findMany({
      where: { listKey: list, tenantId: null },
      orderBy: ITEM_ORDER,
    });
    return items.map((item) => toReferenceItemDto(item, false));
  }

  async create(
    list: ReferenceListKey,
    input: z.output<typeof createReferenceItemSchema>,
    actor: AuthUser,
  ): Promise<ReferenceItemDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const type = await findMasterType(tx, list);
        const item = await tx.referenceItem.create({
          data: {
            listKey: list,
            code: input.code,
            name: input.name,
            description: input.description ?? null,
            sortOrder: input.sortOrder,
            ...valueExtras(type, input),
          },
        });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'reference.created',
          entity: { type: 'reference-item', id: item.id, label: `${item.name} (${type.name})` },
          changes: fieldChanges(null, item, ITEM_AUDITED),
        });
        return toReferenceItemDto(item, false);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN();
      throw error;
    }
  }

  async update(
    list: ReferenceListKey,
    id: string,
    input: UpdateReferenceItemRequest,
    actor: AuthUser,
  ): Promise<ReferenceItemDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const type = await findMasterType(tx, list);
        const before = await tx.referenceItem.findFirst({
          where: { id, listKey: list, tenantId: null },
        });
        if (!before) throw AppException.notFound('Reference item', id);
        const { groupName, category, attributes, ...rest } = input;
        const updated = await tx.referenceItem.update({
          where: { id },
          data: { ...rest, ...valueExtras(type, { groupName, category, attributes }) },
        });
        const changes = fieldChanges(before, updated, ITEM_AUDITED);
        if (JSON.stringify(before.attributes) !== JSON.stringify(updated.attributes)) {
          changes.attributes = { from: before.attributes, to: updated.attributes };
        }
        if (Object.keys(changes).length > 0) {
          await recordAudit(tx, {
            tenantId: null,
            actor,
            action: changes.isActive
              ? updated.isActive
                ? 'reference.activated'
                : 'reference.deactivated'
              : 'reference.updated',
            entity: { type: 'reference-item', id, label: `${updated.name} (${type.name})` },
            changes,
          });
        }
        return toReferenceItemDto(updated, false);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN();
      throw error;
    }
  }

  /** Deletes a FLUX default; refused while records use it (deactivate it instead). */
  async remove(list: ReferenceListKey, id: string, actor: AuthUser): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const type = await findMasterType(tx, list);
        const item = await tx.referenceItem.findFirst({
          where: { id, listKey: list, tenantId: null },
        });
        if (!item) throw AppException.notFound('Reference item', id);
        await tx.referenceItem.delete({ where: { id } });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'reference.deleted',
          entity: { type: 'reference-item', id, label: `${item.name} (${type.name})` },
          changes: { code: { from: item.code, to: null } },
        });
      });
    } catch (error) {
      if (isInUse(error)) throw VALUE_IN_USE();
      throw error;
    }
  }
}
