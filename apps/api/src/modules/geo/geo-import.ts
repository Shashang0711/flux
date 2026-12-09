import type { Prisma } from '@prisma/client';
import {
  GEO_IMPORT_ROW_LIMIT,
  type GeoImportKind,
  type GeoImportResultDto,
  type GeoImportRowDto,
} from '@flux/shared';
import type { Sheet, SheetRow } from './spreadsheet';

/**
 * Country and port imports: each row is checked, matched with what FLUX already has, and becomes
 * a create, an update, unchanged, or an error (skipped). Planning only reads, so a dry run is a
 * plan that is not applied. Imports never delete or deactivate anything.
 *
 * No Nest dependencies: the seed uses the same code.
 */

type Tx = Prisma.TransactionClient;

/** Rows per bulk insert or update statement. */
const CHUNK = 2000;

const LIMITS = { countryName: 120, currencyName: 80, portName: 200, city: 120 } as const;

/** A problem with one row (or one form field): the message says what to fix. */
export class RowError extends Error {}

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

function text(value: string, field: string, max: number): string {
  const v = value.replace(/\s+/g, ' ').trim();
  if (v.length > max) throw new RowError(`${field} is longer than ${max} characters`);
  return v;
}

function required(value: string | undefined, field: string, max: number): string {
  const v = text(value ?? '', field, max);
  if (!v) throw new RowError(`${field} is required`);
  return v;
}

/** Optional column: undefined when the file has no such column (keep), null when blank (clear). */
function optional(
  row: SheetRow,
  key: string,
  field: string,
  max: number,
): string | null | undefined {
  if (!(key in row.values)) return undefined;
  return text(row.values[key]!, field, max) || null;
}

export function countryCode(value: string | undefined): string {
  const v = (value ?? '').trim().toUpperCase();
  if (!v) throw new RowError('Country Code is required');
  if (!/^[A-Z]{2}$/.test(v)) throw new RowError(`Country Code "${v}" is not two letters, e.g. AE`);
  return v;
}

/**
 * "+971", "971", "+1 684" and "+1-684" → "+971" / "+1-684"; several codes ("+1-809,1-829") are
 * joined with ", ". A lone "+" means none.
 */
export function phoneCode(value: string): string | null {
  const raw = value.trim();
  if (raw === '' || raw === '+') return null;
  const parts = raw
    .split(/[,;/]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const code = (p.startsWith('+') ? p : `+${p}`).replace(/\s+/g, '-').replace(/-+/g, '-');
      if (!/^\+\d{1,4}(-\d{1,4})?$/.test(code)) {
        throw new RowError(`Phone Code "${raw}" is not like +971 or +1-684`);
      }
      return code;
    });
  return parts.join(', ');
}

function changed<T extends object>(before: T, after: Partial<T>, labels: Record<string, string>) {
  return Object.entries(after)
    .filter(([key, value]) => before[key as keyof T] !== value)
    .map(([key]) => labels[key] ?? key);
}

/** The result as returned to the caller: counts plus the first rows worth showing. */
function result(
  kind: GeoImportKind,
  sheet: Sheet,
  rows: GeoImportRowDto[],
  unchanged: number,
  notInFile: number,
  currenciesCreated: number,
): GeoImportResultDto {
  const count = (status: GeoImportRowDto['status']) => rows.filter((r) => r.status === status);
  const errors = count('error');
  const shown = [...errors, ...rows.filter((r) => r.status !== 'error')];
  return {
    kind,
    dryRun: true,
    sheet: sheet.name,
    totalRows: sheet.rows.length,
    created: count('created').length,
    updated: count('updated').length,
    unchanged,
    errors: errors.length,
    currenciesCreated,
    notInFile,
    rows: shown.slice(0, GEO_IMPORT_ROW_LIMIT),
    rowsTruncated: shown.length > GEO_IMPORT_ROW_LIMIT,
  };
}

/** Each record once per file: a later row for the same one is an error naming the earlier row. */
class Claims {
  private readonly rows = new Map<string, number>();

  claim(key: string, row: number, message: (earlier: number) => string): void {
    const earlier = this.rows.get(key);
    if (earlier !== undefined) throw new RowError(message(earlier));
    this.rows.set(key, row);
  }
}

// ─── Countries ──────────────────────────────────────────────────────────────

interface CountryValues {
  code: string;
  name: string;
  phoneCode?: string | null;
  /** Currency code; null clears the currency. */
  currencyCode?: string | null;
}

export interface CountryPlan {
  result: GeoImportResultDto;
  currencyCreates: { code: string; name: string }[];
  currencyRenames: { id: string; name: string }[];
  creates: CountryValues[];
  updates: (CountryValues & { id: string })[];
}

export async function planCountries(tx: Tx, sheet: Sheet): Promise<CountryPlan> {
  const [countries, currencies] = await Promise.all([
    tx.country.findMany({ include: { currency: { select: { code: true } } } }),
    tx.currency.findMany(),
  ]);
  const byCode = new Map(countries.map((c) => [c.code, c]));
  const currencyByCode = new Map(currencies.map((c) => [c.code, c]));
  /** Currency names as the file sets them (the first row naming a currency wins). */
  const currencyNames = new Map<string, { name: string; row: number }>();

  const plan: Omit<CountryPlan, 'result'> = {
    currencyCreates: [],
    currencyRenames: [],
    creates: [],
    updates: [],
  };
  const rows: GeoImportRowDto[] = [];
  const claims = new Claims();
  const touched = new Set<string>();
  let unchanged = 0;

  for (const row of sheet.rows) {
    const label = `${row.values.code ?? ''} ${row.values.name ?? ''}`.trim();
    try {
      const code = countryCode(row.values.code);
      const before = byCode.get(code);
      // In the file, even if the row is skipped: not counted as missing from it.
      if (before) touched.add(before.id);
      const name = required(row.values.name, 'Country Name', LIMITS.countryName);
      const phone = 'phoneCode' in row.values ? phoneCode(row.values.phoneCode!) : undefined;

      let currency: string | null | undefined;
      const currencyChanges: string[] = [];
      if ('currencyCode' in row.values) {
        const raw = row.values.currencyCode!.trim().toUpperCase();
        const currencyName = optional(row, 'currencyName', 'Currency Name', LIMITS.currencyName);
        if (!raw) {
          if (currencyName) throw new RowError('Currency Name is given without a Currency Code');
          currency = null;
        } else {
          if (/[,;/\s]/.test(raw)) throw new RowError('Give one currency per country');
          if (!/^[A-Z]{3}$/.test(raw)) {
            throw new RowError(`Currency Code "${raw}" is not three letters, e.g. AED`);
          }
          const existing = currencyByCode.get(raw);
          const named = currencyNames.get(raw);
          if (currencyName && named && named.name !== currencyName) {
            throw new RowError(`Currency ${raw} is named "${named.name}" in row ${named.row}`);
          }
          if (!existing && !currencyName && !named) {
            throw new RowError(`Currency ${raw} is new to FLUX: add its Currency Name`);
          }
          if (currencyName && !named) {
            currencyNames.set(raw, { name: currencyName, row: row.row });
            if (!existing) plan.currencyCreates.push({ code: raw, name: currencyName });
            else if (existing.name !== currencyName) {
              plan.currencyRenames.push({ id: existing.id, name: currencyName });
              currencyChanges.push('currency name');
            }
          }
          currency = raw;
        }
      }

      claims.claim(code, row.row, (n) => `Country ${code} is also in row ${n}`);
      const values: CountryValues = { code, name };
      if (phone !== undefined) values.phoneCode = phone;
      if (currency !== undefined) values.currencyCode = currency;

      if (!before) {
        plan.creates.push(values);
        rows.push({
          row: row.row,
          label: `${code} ${name}`,
          status: 'created',
          message: null,
          changes: [],
        });
        continue;
      }
      const changes = [
        ...changed(
          {
            name: before.name,
            phoneCode: before.phoneCode,
            currencyCode: before.currency?.code ?? null,
          },
          {
            name,
            ...(phone !== undefined && { phoneCode: phone }),
            ...(currency !== undefined && { currencyCode: currency }),
          },
          { name: 'name', phoneCode: 'phone code', currencyCode: 'currency' },
        ),
        ...currencyChanges,
      ];
      if (changes.length === 0) {
        unchanged++;
        continue;
      }
      plan.updates.push({ ...values, id: before.id });
      rows.push({
        row: row.row,
        label: `${code} ${name}`,
        status: 'updated',
        message: null,
        changes,
      });
    } catch (error) {
      if (!(error instanceof RowError)) throw error;
      rows.push({ row: row.row, label, status: 'error', message: error.message, changes: [] });
    }
  }

  const notInFile = countries.filter((c) => c.isActive && !touched.has(c.id)).length;
  return {
    ...plan,
    result: result('countries', sheet, rows, unchanged, notInFile, plan.currencyCreates.length),
  };
}

export async function applyCountries(tx: Tx, plan: CountryPlan): Promise<void> {
  if (plan.currencyCreates.length > 0) {
    await tx.currency.createMany({ data: plan.currencyCreates });
  }
  for (const { id, name } of plan.currencyRenames) {
    await tx.currency.update({ where: { id }, data: { name } });
  }
  const currencies = await tx.currency.findMany({ select: { id: true, code: true } });
  const currencyId = (code: string | null | undefined) =>
    code === undefined
      ? undefined
      : code === null
        ? null
        : currencies.find((c) => c.code === code)!.id;

  if (plan.creates.length > 0) {
    await tx.country.createMany({
      data: plan.creates.map((c) => ({
        code: c.code,
        name: c.name,
        phoneCode: c.phoneCode ?? null,
        currencyId: currencyId(c.currencyCode) ?? null,
      })),
    });
  }
  // A few hundred countries at most: one statement each is fine.
  for (const c of plan.updates) {
    await tx.country.update({
      where: { id: c.id },
      data: {
        name: c.name,
        ...(c.phoneCode !== undefined && { phoneCode: c.phoneCode }),
        ...(c.currencyCode !== undefined && { currencyId: currencyId(c.currencyCode) }),
      },
    });
  }
}

// ─── Ports ──────────────────────────────────────────────────────────────────

interface PortValues {
  code: string | null;
  name: string;
  city: string | null;
  countryId: string;
}

export interface PortPlan {
  result: GeoImportResultDto;
  creates: PortValues[];
  updates: (PortValues & { id: string })[];
}

export function portCode(value: string, country: string): string {
  const code = value.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{3}$/.test(code)) {
    throw new RowError(`Port Code "${value}" is not a UN/LOCODE (5 characters, e.g. AEJEA)`);
  }
  if (!code.startsWith(country)) {
    throw new RowError(`Port Code ${code} does not start with its Country Code ${country}`);
  }
  return code;
}

export async function planPorts(tx: Tx, sheet: Sheet): Promise<PortPlan> {
  const [countries, ports] = await Promise.all([
    tx.country.findMany({ select: { id: true, code: true } }),
    tx.port.findMany({
      select: { id: true, code: true, name: true, city: true, countryId: true, isActive: true },
    }),
  ]);
  const countryByCode = new Map(countries.map((c) => [c.code, c.id]));
  const byCode = new Map(ports.filter((p) => p.code).map((p) => [p.code!, p]));
  const nameKey = (countryId: string, name: string) => `${countryId}|${name.toLowerCase()}`;
  const byName = new Map<string, typeof ports>();
  for (const port of ports) {
    const key = nameKey(port.countryId, port.name);
    byName.set(key, [...(byName.get(key) ?? []), port]);
  }

  const plan: Omit<PortPlan, 'result'> = { creates: [], updates: [] };
  const rows: GeoImportRowDto[] = [];
  const claims = new Claims();
  const touched = new Set<string>();
  let unchanged = 0;

  for (const row of sheet.rows) {
    const label = [
      row.values.code,
      row.values.name,
      row.values.countryCode && `(${row.values.countryCode})`,
    ]
      .filter(Boolean)
      .join(' ');
    try {
      const country = countryCode(row.values.countryCode);
      const countryId = countryByCode.get(country);
      if (!countryId)
        throw new RowError(`Country ${country} is not in FLUX: import countries first`);
      const name = required(row.values.name, 'Port Name', LIMITS.portName);
      const code = row.values.code?.trim() ? portCode(row.values.code, country) : null;
      const city = optional(row, 'city', 'City', LIMITS.city);
      const rowLabel = `${code ? `${code} ` : ''}${name} (${country})`;

      // In FLUX: by code; a code-less row (or a new code) by country and name among ports
      // without a code. Several ports with that name need the code to say which.
      const sameName = byName.get(nameKey(countryId, name)) ?? [];
      let before = code ? byCode.get(code) : undefined;
      if (!before) {
        const candidates = code ? sameName.filter((p) => !p.code) : sameName;
        if (candidates.length > 1) {
          throw new RowError(
            `${candidates.length} ports in ${country} are named "${name}": add the Port Code to say which`,
          );
        }
        before = candidates[0];
      }
      // In the file, even if the row is skipped: not counted as missing from it.
      if (before) touched.add(before.id);

      // In the file: one row per code, or per country and name for rows without a code.
      if (code) claims.claim(`code:${code}`, row.row, (n) => `Port ${code} is also in row ${n}`);
      else {
        claims.claim(
          `name:${nameKey(countryId, name)}`,
          row.row,
          (n) => `"${name}" (${country}) is also in row ${n}: add Port Codes to tell them apart`,
        );
      }
      if (before) {
        const existing = before.code ? `${before.code} ${before.name}` : before.name;
        claims.claim(
          `id:${before.id}`,
          row.row,
          (n) => `Row ${n} already updates port ${existing}`,
        );
      }

      if (!before) {
        plan.creates.push({ code, name, city: city ?? null, countryId });
        rows.push({ row: row.row, label: rowLabel, status: 'created', message: null, changes: [] });
        continue;
      }
      const next: PortValues = {
        code: code ?? before.code,
        name,
        city: city === undefined ? before.city : city,
        countryId: before.countryId,
      };
      const changes = changed(before, next, { code: 'code', name: 'name', city: 'city' });
      if (changes.length === 0) {
        unchanged++;
        continue;
      }
      plan.updates.push({ ...next, id: before.id });
      rows.push({ row: row.row, label: rowLabel, status: 'updated', message: null, changes });
    } catch (error) {
      if (!(error instanceof RowError)) throw error;
      rows.push({ row: row.row, label, status: 'error', message: error.message, changes: [] });
    }
  }

  const notInFile = ports.filter((p) => p.isActive && !touched.has(p.id)).length;
  return { ...plan, result: result('ports', sheet, rows, unchanged, notInFile, 0) };
}

export async function applyPorts(tx: Tx, plan: PortPlan): Promise<void> {
  for (const data of chunks(plan.creates)) {
    await tx.port.createMany({ data });
  }
  // Re-imports can change thousands of rows: one UPDATE … FROM unnest(…) per chunk.
  for (const part of chunks(plan.updates)) {
    await tx.$executeRaw`
      UPDATE ports AS p
         SET code = v.code, name = v.name, city = v.city, updated_at = now()
        FROM unnest(
               ${part.map((u) => u.id)}::uuid[],
               ${part.map((u) => u.code)}::text[],
               ${part.map((u) => u.name)}::text[],
               ${part.map((u) => u.city)}::text[]
             ) AS v(id, code, name, city)
       WHERE p.id = v.id`;
  }
}
