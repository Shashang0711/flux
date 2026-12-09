import { z } from 'zod';

/**
 * Countries, currencies and ports: platform-wide master data (the same for every organisation),
 * managed by the super admin and loaded from spreadsheets (Platform → Countries & ports).
 *
 * - Country: ISO 3166 alpha-2 code ("AE"), name, phone code, currency.
 * - Currency: ISO 4217 code ("AED") and name; created by the country import.
 * - Port: UN/LOCODE ("AEJEA") when known, name, city, country. Port names are not unique within a
 *   country (Argentina has two "San Martin"), so the code is the port's identity when present.
 *
 * Rows are deactivated, never deleted, because records will refer to them.
 */

export const GEO_IMPORT_KINDS = ['countries', 'ports'] as const;
export type GeoImportKind = (typeof GEO_IMPORT_KINDS)[number];

/** Spreadsheets up to 10 MB and 50,000 rows (the full UN/LOCODE port list is ~18,000). */
export const MAX_GEO_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_GEO_IMPORT_ROWS = 50_000;

export interface GeoImportColumn {
  key: string;
  /** The header to use in a new spreadsheet. */
  label: string;
  required: boolean;
  /** Headers accepted for this column, normalised (see normaliseHeader). */
  aliases: readonly string[];
  hint: string;
}

/**
 * The columns of each import. Headers are matched by name, ignoring case, spaces and punctuation
 * ("Country Code", "COUNTRY_CODE" and "CountryCode" are the same); column order does not matter
 * and other columns (S.No, Country Name in a port list, ...) are ignored.
 */
export const GEO_IMPORT_COLUMNS: Record<GeoImportKind, readonly GeoImportColumn[]> = {
  countries: [
    {
      key: 'code',
      label: 'Country Code',
      required: true,
      aliases: ['countrycode', 'code', 'isocode', 'iso2', 'alpha2'],
      hint: 'ISO 3166 alpha-2, e.g. AE',
    },
    {
      key: 'name',
      label: 'Country Name',
      required: true,
      aliases: ['countryname', 'name', 'country'],
      hint: 'e.g. United Arab Emirates',
    },
    {
      key: 'phoneCode',
      label: 'Phone Code',
      required: false,
      aliases: ['phonecode', 'dialcode', 'callingcode', 'isdcode', 'phone'],
      hint: 'e.g. +971 or +1-684; several separated by commas',
    },
    {
      key: 'currencyCode',
      label: 'Currency Code',
      required: false,
      aliases: ['currencycode', 'currency'],
      hint: 'ISO 4217, e.g. AED; blank for none',
    },
    {
      key: 'currencyName',
      label: 'Currency Name',
      required: false,
      aliases: ['currencyname'],
      hint: 'Needed for a currency FLUX does not have yet',
    },
  ],
  ports: [
    {
      key: 'code',
      label: 'Port Code',
      required: false,
      aliases: ['portcode', 'unlocode', 'locode', 'code'],
      hint: 'UN/LOCODE, e.g. AEJEA; starts with the country code',
    },
    {
      key: 'name',
      label: 'Port Name',
      required: true,
      aliases: ['portname', 'port', 'name'],
      hint: 'e.g. Jebel Ali',
    },
    {
      key: 'countryCode',
      label: 'Country Code',
      required: true,
      aliases: ['countrycode'],
      hint: 'A country already in FLUX, e.g. AE',
    },
    {
      key: 'city',
      label: 'City',
      required: false,
      aliases: ['city', 'cityname'],
      hint: 'e.g. Dubai',
    },
  ],
};

/** "Country Code", "COUNTRY_CODE" and "CountryCode" → "countrycode". */
export function normaliseHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export interface CurrencyDto {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  /** Countries using it. */
  countryCount: number;
}

export interface CountryDto {
  id: string;
  code: string;
  name: string;
  phoneCode: string | null;
  currency: { code: string; name: string } | null;
  isActive: boolean;
  portCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PortDto {
  id: string;
  /** UN/LOCODE; null for ports imported without one. */
  code: string | null;
  name: string;
  city: string | null;
  country: { id: string; code: string; name: string };
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const statusFilter = z.enum(['ACTIVE', 'INACTIVE']).optional();
const search = z.string().trim().max(100).optional();

export const countryListQuerySchema = z.object({ q: search, status: statusFilter });
export type CountryListQuery = z.infer<typeof countryListQuerySchema>;

export const portListQuerySchema = z.object({
  q: search,
  status: statusFilter,
  /** Country code, e.g. AE. */
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use a two-letter country code')
    .optional(),
});
export type PortListQuery = z.infer<typeof portListQuerySchema>;

export const geoStatusSchema = z.object({ isActive: z.boolean() });
export type GeoStatusRequest = z.infer<typeof geoStatusSchema>;

/** `?dryRun=false` saves; anything else (the default) only checks. `name` labels the audit entry. */
export const geoImportQuerySchema = z.object({
  dryRun: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  name: z.string().trim().max(255).optional(),
});
export type GeoImportQuery = z.output<typeof geoImportQuerySchema>;

export type GeoImportRowStatus = 'created' | 'updated' | 'error';

export interface GeoImportRowDto {
  /** Row number in the spreadsheet (the header is row 1). */
  row: number;
  /** What the row is about, e.g. "AE United Arab Emirates" or "AEJEA Jebel Ali". */
  label: string;
  status: GeoImportRowStatus;
  /** Why an error row is skipped. */
  message: string | null;
  /** Fields an update changes, e.g. ["city", "name"]. */
  changes: string[];
}

export interface GeoImportResultDto {
  kind: GeoImportKind;
  /** True: nothing was saved (a check before importing). */
  dryRun: boolean;
  /** The worksheet that was read (xlsx), or null for CSV. */
  sheet: string | null;
  totalRows: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Rows skipped because of an error; the others are imported. */
  errors: number;
  /** Currencies the country import adds. */
  currenciesCreated: number;
  /** Active records in FLUX the file does not mention (left unchanged). */
  notInFile: number;
  /** Errors first, then new and changed rows; at most ROW_LIMIT of them. */
  rows: GeoImportRowDto[];
  rowsTruncated: boolean;
}

/** Most row results an import returns (the counts are always complete). */
export const GEO_IMPORT_ROW_LIMIT = 1000;
