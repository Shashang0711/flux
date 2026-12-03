import { HttpStatus } from '@nestjs/common';
import { Prisma, type MasterType, type ReferenceItem } from '@prisma/client';
import {
  ErrorCode,
  MODULES,
  type FieldIssue,
  type MasterFieldDefinition,
  type MasterTypeDto,
  type ModuleKey,
  type ReferenceItemDto,
  type ReferenceListKey,
} from '@flux/shared';
import { AppException } from '../../common/errors/app.exception';
import type { AuthUser } from '../auth/auth.types';

type Tx = Prisma.TransactionClient;

export const ITEM_ORDER = [
  { sortOrder: 'asc' },
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ReferenceItemOrderByWithRelationInput[];

export const MASTER_TYPE_ORDER = [
  { sortOrder: 'asc' },
  { name: 'asc' },
] satisfies Prisma.MasterTypeOrderByWithRelationInput[];

export function toReferenceItemDto(item: ReferenceItem, hidden: boolean): ReferenceItemDto {
  return {
    id: item.id,
    list: item.listKey,
    code: item.code,
    name: item.name,
    description: item.description,
    groupName: item.groupName,
    category: item.category,
    attributes: (item.attributes ?? {}) as Record<string, string | boolean>,
    sortOrder: item.sortOrder,
    isActive: item.isActive,
    source: item.tenantId === null ? 'PLATFORM' : 'TENANT',
    hidden,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function masterFields(type: Pick<MasterType, 'fields'>): MasterFieldDefinition[] {
  return Array.isArray(type.fields) ? (type.fields as unknown as MasterFieldDefinition[]) : [];
}

export function toMasterTypeDto(type: MasterType, valueCount: number): MasterTypeDto {
  return {
    id: type.id,
    key: type.key,
    name: type.name,
    description: type.description,
    module: type.module as ModuleKey | null,
    usesCategories: type.usesCategories,
    supportsGrouping: type.supportsGrouping,
    fields: masterFields(type),
    isSystem: type.isSystem,
    isActive: type.isActive,
    sortOrder: type.sortOrder,
    valueCount,
    createdAt: type.createdAt.toISOString(),
    updatedAt: type.updatedAt.toISOString(),
  };
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** A row is still referenced (e.g. a vessel uses this vessel type). */
export function isInUse(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2003' || error.code === 'P2014')
  );
}

export const CODE_TAKEN = (message = 'This code is already used in this list') =>
  AppException.conflict(message, { fields: [{ path: 'code', message }] });

export const VALUE_IN_USE = () =>
  AppException.conflict('This value is in use by existing records. Deactivate it instead.');

/** The master type with this key, or 404. */
export async function findMasterType(tx: Tx, key: ReferenceListKey): Promise<MasterType> {
  const type = await tx.masterType.findUnique({ where: { key } });
  if (!type) throw AppException.notFound('Master type', key);
  return type;
}

/** Whether an organisation with these modules sees the type. */
export function isTypeAvailable(type: MasterType, modules: readonly string[]): boolean {
  return type.isActive && (type.module === null || modules.includes(type.module));
}

/** An organisation may only use active types whose module it is licensed for. */
export async function findTypeForTenant(
  tx: Tx,
  user: AuthUser,
  key: ReferenceListKey,
): Promise<MasterType> {
  const type = await findMasterType(tx, key);
  if (!type.isActive) throw AppException.notFound('Master type', key);
  if (type.module !== null && !user.modules.includes(type.module as ModuleKey)) {
    const name = MODULES.find((m) => m.key === type.module)?.name ?? type.module;
    throw new AppException(
      HttpStatus.FORBIDDEN,
      ErrorCode.MODULE_NOT_ENABLED,
      `Your organisation does not have the ${name} module`,
    );
  }
  return type;
}

/**
 * Checks a value's group, category and extra fields against its type, and returns what to
 * store: group/category only where the type uses them, and only the type's own fields.
 */
export function valueExtras(
  type: MasterType,
  input: {
    groupName?: string | null;
    category?: string | null;
    attributes?: Record<string, string | boolean>;
  },
): {
  groupName?: string | null;
  category?: string | null;
  attributes?: Prisma.InputJsonValue;
} {
  const issues: FieldIssue[] = [];
  const out: ReturnType<typeof valueExtras> = {};
  if (input.groupName !== undefined) out.groupName = type.supportsGrouping ? input.groupName : null;
  if (input.category !== undefined) out.category = type.usesCategories ? input.category : null;
  if (input.attributes !== undefined) {
    const attributes: Record<string, string | boolean> = {};
    for (const field of masterFields(type)) {
      const value = input.attributes[field.key];
      if (value === undefined || value === '') continue;
      const path = `attributes.${field.key}`;
      if (field.type === 'boolean' && typeof value !== 'boolean') {
        issues.push({ path, message: `${field.label} must be yes or no` });
      } else if (field.type !== 'boolean' && typeof value !== 'string') {
        issues.push({ path, message: `${field.label} must be text` });
      } else if (field.type === 'select' && !field.options?.includes(value as string)) {
        issues.push({
          path,
          message: `${field.label} must be one of: ${field.options?.join(', ')}`,
        });
      } else {
        attributes[field.key] = value;
      }
    }
    out.attributes = attributes;
  }
  if (issues.length > 0) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_ERROR,
      'Some values are not valid for this master type',
      issues,
    );
  }
  return out;
}
