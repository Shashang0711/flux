import { z } from 'zod';
import type { ModuleKey } from '../tenancy/modules';

/**
 * Master types ("Masters"): the kinds of dropdown values used across FLUX (Status, Priority,
 * Vessel Type, Contact Type, ...). They are data, managed by the super admin: types and their
 * values can be added, edited and deleted. FLUX's own code relies only on the system types
 * below, which cannot be deleted and whose code never changes.
 */
export const SYSTEM_MASTER_KEYS = [
  'vessel-type',
  'classification-society',
  'vessel-relationship-type',
] as const;

/** A master type's key (its code), stored on each value. Lower-case, e.g. "contact-type". */
export type ReferenceListKey = string;

/** Normalises "LAB_TYPES" or "Lab types" to "lab-types". */
export const masterKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v.replace(/[\s_]+/g, '-'))
  .pipe(
    z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]*$/, 'Use letters, digits, hyphens and underscores')
      .max(60),
  );

/** An extra field every value of a master type carries (e.g. Contact Type → Assignable). */
export interface MasterFieldDefinition {
  key: string;
  label: string;
  type: 'boolean' | 'text' | 'select';
  /** select only */
  options?: string[];
}

export const masterFieldSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-zA-Z][a-zA-Z0-9]*$/, 'Use letters and digits, starting with a letter')
      .max(40),
    label: z.string().trim().min(1, 'Label is required').max(80),
    type: z.enum(['boolean', 'text', 'select']),
    options: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  })
  .refine((f) => f.type !== 'select' || (f.options?.length ?? 0) > 0, {
    message: 'A select field needs at least one option',
    path: ['options'],
  });

export interface MasterTypeDto {
  id: string;
  /** The code, e.g. "contact-type". */
  key: string;
  name: string;
  description: string | null;
  /** Organisations see the type only with this module; null = every organisation. */
  module: ModuleKey | null;
  usesCategories: boolean;
  supportsGrouping: boolean;
  fields: MasterFieldDefinition[];
  /** Used by FLUX itself: cannot be deleted, code fixed. */
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  /** FLUX default values of this type. */
  valueCount: number;
  createdAt: string;
  updatedAt: string;
}

const masterTypeFields = {
  name: z.string().trim().min(1, 'Name is required').max(120),
  description: z.string().trim().max(500).nullable(),
  module: z.string().trim().min(1).nullable(),
  usesCategories: z.boolean(),
  supportsGrouping: z.boolean(),
  fields: z
    .array(masterFieldSchema)
    .max(20)
    .refine((list) => new Set(list.map((f) => f.key)).size === list.length, {
      message: 'Field keys must be unique',
    }),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(100_000),
};

export const createMasterTypeSchema = z.object({
  key: masterKeySchema,
  name: masterTypeFields.name,
  description: masterTypeFields.description.optional(),
  module: masterTypeFields.module.optional(),
  usesCategories: masterTypeFields.usesCategories.default(false),
  supportsGrouping: masterTypeFields.supportsGrouping.default(false),
  fields: masterTypeFields.fields.default([]),
  isActive: masterTypeFields.isActive.default(true),
  sortOrder: masterTypeFields.sortOrder.default(0),
});
export type CreateMasterTypeRequest = z.input<typeof createMasterTypeSchema>;

/** Only the fields sent are changed (no defaults). */
export const updateMasterTypeSchema = z
  .object({ key: masterKeySchema, ...masterTypeFields })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'No fields to update' });
export type UpdateMasterTypeRequest = z.input<typeof updateMasterTypeSchema>;

export interface ReferenceItemDto {
  id: string;
  list: ReferenceListKey;
  code: string;
  name: string;
  description: string | null;
  /** Types that support grouping (e.g. Status: General, Workflow, Payment). */
  groupName: string | null;
  /** Types that use categories. */
  category: string | null;
  /** Values of the type's extra fields, by field key. */
  attributes: Record<string, string | boolean>;
  sortOrder: number;
  isActive: boolean;
  /** PLATFORM: a FLUX default shared by all tenants. TENANT: the tenant's own item. */
  source: 'PLATFORM' | 'TENANT';
  /** Platform items a tenant has chosen not to use. Always false for TENANT items. */
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Short identifier: upper-case letters, digits, hyphens and underscores. */
export const referenceCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]*$/, 'Use letters, digits, hyphens and underscores')
  .max(40);

const attributesSchema = z.record(z.string(), z.union([z.string().max(500), z.boolean()]));
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    // An empty value clears it; a missing one (in an update) leaves it unchanged.
    .transform((v) => (v === '' ? null : v));

export const createReferenceItemSchema = z.object({
  code: referenceCodeSchema,
  name: z.string().trim().min(1, 'Name is required').max(200),
  description: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  groupName: optionalText(80),
  category: optionalText(80),
  attributes: attributesSchema.default({}),
});
export type CreateReferenceItemRequest = z.input<typeof createReferenceItemSchema>;

export const updateReferenceItemSchema = z
  .object({
    code: referenceCodeSchema,
    name: z.string().trim().min(1, 'Name is required').max(200),
    description: z.string().trim().max(500).nullable(),
    sortOrder: z.number().int().min(0).max(100_000),
    isActive: z.boolean(),
    groupName: optionalText(80),
    category: optionalText(80),
    attributes: attributesSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'No fields to update' });
export type UpdateReferenceItemRequest = z.infer<typeof updateReferenceItemSchema>;

export const referenceVisibilitySchema = z.object({ hidden: z.boolean() });

export const referenceListQuerySchema = z.object({
  /**
   * all: everything, for management screens. Default (usable): only active, non-hidden items,
   * for dropdowns.
   */
  view: z.enum(['usable', 'all']).default('usable'),
});
export type ReferenceListQuery = z.infer<typeof referenceListQuerySchema>;
