import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma, type Country, type Currency, type Port } from '@prisma/client';
import type {
  AuditAction,
  CountryDto,
  CountryInput,
  CountryOptionDto,
  CountryListQuery,
  CurrencyDto,
  CurrencyInput,
  GeoImportKind,
  GeoImportQuery,
  GeoImportResultDto,
  PageQuery,
  PortDto,
  PortInput,
  PortListQuery,
  PortOptionsQuery,
  UpdateCountryRequest,
  UpdateCurrencyRequest,
  UpdatePortRequest,
} from '@flux/shared';
import { AppException } from '../../common/errors/app.exception';
import { Paginated, toSkipTake } from '../../common/pagination/pagination';
import { PrismaService } from '../../database/prisma.service';
import { fieldChanges, recordAudit } from '../audit/audit';
import type { AuthUser } from '../auth/auth.types';
import {
  RowError,
  applyCountries,
  applyPorts,
  phoneCode,
  planCountries,
  planPorts,
} from './geo-import';
import { readSpreadsheet } from './spreadsheet';

/** Large imports (the full port list) take a few seconds; allow well over that. */
const IMPORT_TRANSACTION = { maxWait: 10_000, timeout: 120_000 };

type CountryRow = Country & { currency: Currency | null; _count: { ports: number } };
type PortRow = Port & { country: Pick<Country, 'id' | 'code' | 'name'> };

function toCountryDto(c: CountryRow): CountryDto {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    phoneCode: c.phoneCode,
    currency: c.currency ? { code: c.currency.code, name: c.currency.name } : null,
    isActive: c.isActive,
    portCount: c._count.ports,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function toPortDto(p: PortRow): PortDto {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    city: p.city,
    country: p.country,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

type Tx = Prisma.TransactionClient;

const CURRENCY_INCLUDE = { _count: { select: { countries: true } } } as const;
const COUNTRY_INCLUDE = { currency: true, _count: { select: { ports: true } } } as const;
const PORT_INCLUDE = { country: { select: { id: true, code: true, name: true } } } as const;

type CurrencyRow = Currency & { _count: { countries: number } };

function toCurrencyDto(c: CurrencyRow): CurrencyDto {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    isActive: c.isActive,
    countryCount: c._count.countries,
  };
}

// What the audit log records: the currency and country by code rather than by id.
const CURRENCY_AUDITED = ['code', 'name', 'isActive'] as const;
const COUNTRY_AUDITED = ['code', 'name', 'phoneCode', 'currency', 'isActive'] as const;
const PORT_AUDITED = ['code', 'name', 'city', 'country', 'isActive'] as const;

const currencySnapshot = (c: Currency) => ({ code: c.code, name: c.name, isActive: c.isActive });
const countrySnapshot = (c: CountryRow) => ({
  code: c.code,
  name: c.name,
  phoneCode: c.phoneCode,
  currency: c.currency?.code ?? null,
  isActive: c.isActive,
});
const portSnapshot = (p: PortRow) => ({
  code: p.code,
  name: p.name,
  city: p.city,
  country: p.country.code,
  isActive: p.isActive,
});

const currencyLabel = (c: Currency) => `${c.code} ${c.name}`;
const countryLabel = (c: Country) => `${c.code} ${c.name}`;
const portLabel = (p: PortRow) => `${p.code ? `${p.code} ` : ''}${p.name} (${p.country.code})`;

/** activated/deactivated when the status changed (like the reference data), else updated. */
function updateAction(
  entity: 'currency' | 'country' | 'port',
  changes: Record<string, unknown>,
  isActive: boolean,
): AuditAction {
  if (changes.isActive) return `${entity}.${isActive ? 'activated' : 'deactivated'}`;
  return `${entity}.updated`;
}

function fieldError(path: string, message: string): AppException {
  return AppException.badRequest(message, { fields: [{ path, message }] });
}

function taken(path: string, message: string): AppException {
  return AppException.conflict(message, { fields: [{ path, message }] });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Another row still refers to it (a foreign key). */
function isInUse(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

const IN_USE = (what: string) =>
  AppException.conflict(`This ${what} is used by other records. Deactivate it instead.`);

/** Same rules as the import: "+971", "971" and "+1 684" become "+971" and "+1-684". */
function normalisePhone(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) return value;
  try {
    return phoneCode(value);
  } catch (error) {
    if (error instanceof RowError) throw fieldError('phoneCode', error.message);
    throw error;
  }
}

/** The currency's id; undefined keeps the current one, null clears it. */
async function currencyIdFor(tx: Tx, code: string | null | undefined) {
  if (code === undefined || code === null) return code;
  const currency = await tx.currency.findUnique({ where: { code }, select: { id: true } });
  if (!currency) {
    throw fieldError('currencyCode', `FLUX has no currency ${code}. Add it on the Currencies tab.`);
  }
  return currency.id;
}

async function countryFor(tx: Tx, code: string) {
  const country = await tx.country.findUnique({
    where: { code },
    select: { id: true, code: true, name: true },
  });
  if (!country) throw fieldError('countryCode', `FLUX has no country ${code}`);
  return country;
}

/** A UN/LOCODE starts with its country's code (AEJEA is in AE). */
function checkPortCode(code: string | null, country: string): void {
  if (code && !code.startsWith(country)) {
    throw fieldError('code', `A port in ${country} has a code starting with ${country}`);
  }
}

const status = (s: 'ACTIVE' | 'INACTIVE' | undefined) =>
  s === undefined ? {} : { isActive: s === 'ACTIVE' };

/**
 * Countries, currencies and ports (platform-wide master data), managed by the super admin through
 * the owner connection: one at a time or by spreadsheet import. Changes are audited as
 * platform-level entries. Deleting is refused while other rows use the record.
 */
@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  async currencies(): Promise<CurrencyDto[]> {
    const rows = await this.prisma.currency.findMany({
      orderBy: { code: 'asc' },
      include: CURRENCY_INCLUDE,
    });
    return rows.map(toCurrencyDto);
  }

  async countries(query: PageQuery & CountryListQuery): Promise<Paginated<CountryDto>> {
    const q = query.q;
    const where: Prisma.CountryWhereInput = {
      ...status(query.status),
      ...(q && {
        OR: [
          { code: { equals: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
          { currency: { code: { equals: q, mode: 'insensitive' } } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.country.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        include: { currency: true, _count: { select: { ports: true } } },
        ...toSkipTake(query),
      }),
      this.prisma.country.count({ where }),
    ]);
    return new Paginated(rows.map(toCountryDto), total, query);
  }

  async ports(query: PageQuery & PortListQuery): Promise<Paginated<PortDto>> {
    const q = query.q;
    const where: Prisma.PortWhereInput = {
      ...status(query.status),
      ...(query.country && { country: { code: query.country } }),
      ...(q && {
        OR: [
          { code: { equals: q.replace(/\s+/g, ''), mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
          { city: { contains: q, mode: 'insensitive' } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.port.findMany({
        where,
        orderBy: [{ name: 'asc' }, { code: 'asc' }, { id: 'asc' }],
        include: { country: { select: { id: true, code: true, name: true } } },
        ...toSkipTake(query),
      }),
      this.prisma.port.count({ where }),
    ]);
    return new Paginated(rows.map(toPortDto), total, query);
  }

  /** Every country, for pickers (e.g. the port form). */
  countryOptions(): Promise<CountryOptionDto[]> {
    return this.prisma.country.findMany({
      select: { id: true, code: true, name: true, isActive: true },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
    });
  }

  /** Active countries, for organisation forms (e.g. a vessel's flag). */
  activeCountryOptions(): Promise<CountryOptionDto[]> {
    return this.prisma.country.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, isActive: true },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
    });
  }

  /** Active ports of active countries, searched and paged, for organisation forms. */
  async portOptions(query: PageQuery & PortOptionsQuery): Promise<Paginated<PortDto>> {
    const q = query.q;
    const where: Prisma.PortWhereInput = {
      isActive: true,
      country: { isActive: true, ...(query.countryId && { id: query.countryId }) },
      ...(q && {
        OR: [
          { code: { equals: q.replace(/\s+/g, ''), mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
          { city: { contains: q, mode: 'insensitive' } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.port.findMany({
        where,
        orderBy: [{ name: 'asc' }, { code: 'asc' }, { id: 'asc' }],
        include: { country: { select: { id: true, code: true, name: true } } },
        ...toSkipTake(query),
      }),
      this.prisma.port.count({ where }),
    ]);
    return new Paginated(rows.map(toPortDto), total, query);
  }

  // ─── Currencies ──────────────────────────────────────────────────────────

  async createCurrency(input: CurrencyInput, actor: AuthUser): Promise<CurrencyDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.currency.create({
          data: { code: input.code, name: input.name, isActive: input.isActive ?? true },
          include: CURRENCY_INCLUDE,
        });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'currency.created',
          entity: { type: 'currency', id: created.id, label: currencyLabel(created) },
          changes: fieldChanges(null, currencySnapshot(created), CURRENCY_AUDITED),
        });
        return toCurrencyDto(created);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Currency ${input.code} already exists`);
      throw error;
    }
  }

  async updateCurrency(
    id: string,
    input: UpdateCurrencyRequest,
    actor: AuthUser,
  ): Promise<CurrencyDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await tx.currency.findUnique({ where: { id }, include: CURRENCY_INCLUDE });
        if (!before) throw AppException.notFound('Currency', id);
        const updated = await tx.currency.update({
          where: { id },
          data: { code: input.code, name: input.name, isActive: input.isActive },
          include: CURRENCY_INCLUDE,
        });
        const changes = fieldChanges(
          currencySnapshot(before),
          currencySnapshot(updated),
          CURRENCY_AUDITED,
        );
        if (Object.keys(changes).length > 0) {
          await recordAudit(tx, {
            tenantId: null,
            actor,
            action: updateAction('currency', changes, updated.isActive),
            entity: { type: 'currency', id, label: currencyLabel(updated) },
            changes,
          });
        }
        return toCurrencyDto(updated);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Currency ${input.code} already exists`);
      throw error;
    }
  }

  /** Refused while countries use it. */
  async deleteCurrency(id: string, actor: AuthUser): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const currency = await tx.currency.findUnique({ where: { id }, include: CURRENCY_INCLUDE });
        if (!currency) throw AppException.notFound('Currency', id);
        const used = currency._count.countries;
        if (used > 0) {
          throw AppException.conflict(
            `${used === 1 ? '1 country uses' : `${used} countries use`} ${currency.code}. Give ${used === 1 ? 'it' : 'them'} another currency first, or deactivate ${currency.code} instead.`,
          );
        }
        await tx.currency.delete({ where: { id } });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'currency.deleted',
          entity: { type: 'currency', id, label: currencyLabel(currency) },
          changes: { code: { from: currency.code, to: null } },
        });
      });
    } catch (error) {
      if (isInUse(error)) throw IN_USE('currency');
      throw error;
    }
  }

  // ─── Countries ───────────────────────────────────────────────────────────

  async createCountry(input: CountryInput, actor: AuthUser): Promise<CountryDto> {
    const phone = normalisePhone(input.phoneCode);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.country.create({
          data: {
            code: input.code,
            name: input.name,
            phoneCode: phone ?? null,
            currencyId: (await currencyIdFor(tx, input.currencyCode)) ?? null,
            isActive: input.isActive ?? true,
          },
          include: COUNTRY_INCLUDE,
        });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'country.created',
          entity: { type: 'country', id: created.id, label: countryLabel(created) },
          changes: fieldChanges(null, countrySnapshot(created), COUNTRY_AUDITED),
        });
        return toCountryDto(created);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Country ${input.code} already exists`);
      throw error;
    }
  }

  /** Any subset of the fields; `{ isActive }` alone activates or deactivates. */
  async updateCountry(
    id: string,
    input: UpdateCountryRequest,
    actor: AuthUser,
  ): Promise<CountryDto> {
    const phone = normalisePhone(input.phoneCode);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await tx.country.findUnique({ where: { id }, include: COUNTRY_INCLUDE });
        if (!before) throw AppException.notFound('Country', id);
        const code = input.code ?? before.code;
        if (code !== before.code && before._count.ports > 0) {
          // Port codes start with the country code, so they would no longer match.
          throw fieldError(
            'code',
            `${before.name} has ports whose codes start with ${before.code}; its code cannot change`,
          );
        }
        const updated = await tx.country.update({
          where: { id },
          data: {
            code: input.code,
            name: input.name,
            phoneCode: phone,
            currencyId: await currencyIdFor(tx, input.currencyCode),
            isActive: input.isActive,
          },
          include: COUNTRY_INCLUDE,
        });
        const changes = fieldChanges(
          countrySnapshot(before),
          countrySnapshot(updated),
          COUNTRY_AUDITED,
        );
        if (Object.keys(changes).length > 0) {
          await recordAudit(tx, {
            tenantId: null,
            actor,
            action: updateAction('country', changes, updated.isActive),
            entity: { type: 'country', id, label: countryLabel(updated) },
            changes,
          });
        }
        return toCountryDto(updated);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Country ${input.code} already exists`);
      throw error;
    }
  }

  /** Refused while it has ports. */
  async deleteCountry(id: string, actor: AuthUser): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const country = await tx.country.findUnique({ where: { id }, include: COUNTRY_INCLUDE });
        if (!country) throw AppException.notFound('Country', id);
        const ports = country._count.ports;
        if (ports > 0) {
          throw AppException.conflict(
            `${country.name} has ${ports === 1 ? '1 port' : `${ports.toLocaleString('en')} ports`}. Delete ${ports === 1 ? 'it' : 'them'} first, or deactivate the country instead.`,
          );
        }
        await tx.country.delete({ where: { id } });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'country.deleted',
          entity: { type: 'country', id, label: countryLabel(country) },
          changes: { code: { from: country.code, to: null } },
        });
      });
    } catch (error) {
      if (isInUse(error)) throw IN_USE('country');
      throw error;
    }
  }

  // ─── Ports ───────────────────────────────────────────────────────────────

  async createPort(input: PortInput, actor: AuthUser): Promise<PortDto> {
    const code = input.code ?? null;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const country = await countryFor(tx, input.countryCode);
        checkPortCode(code, country.code);
        const created = await tx.port.create({
          data: {
            code,
            name: input.name,
            city: input.city ?? null,
            countryId: country.id,
            isActive: input.isActive ?? true,
          },
          include: PORT_INCLUDE,
        });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'port.created',
          entity: { type: 'port', id: created.id, label: portLabel(created) },
          changes: fieldChanges(null, portSnapshot(created), PORT_AUDITED),
        });
        return toPortDto(created);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Port ${code} already exists`);
      throw error;
    }
  }

  /** Any subset of the fields; `{ isActive }` alone activates or deactivates. */
  async updatePort(id: string, input: UpdatePortRequest, actor: AuthUser): Promise<PortDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await tx.port.findUnique({ where: { id }, include: PORT_INCLUDE });
        if (!before) throw AppException.notFound('Port', id);
        const country =
          input.countryCode === undefined || input.countryCode === before.country.code
            ? before.country
            : await countryFor(tx, input.countryCode);
        checkPortCode(input.code === undefined ? before.code : input.code, country.code);
        const updated = await tx.port.update({
          where: { id },
          data: {
            code: input.code,
            name: input.name,
            city: input.city,
            countryId: country.id,
            isActive: input.isActive,
          },
          include: PORT_INCLUDE,
        });
        const changes = fieldChanges(portSnapshot(before), portSnapshot(updated), PORT_AUDITED);
        if (Object.keys(changes).length > 0) {
          await recordAudit(tx, {
            tenantId: null,
            actor,
            action: updateAction('port', changes, updated.isActive),
            entity: { type: 'port', id, label: portLabel(updated) },
            changes,
          });
        }
        return toPortDto(updated);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw taken('code', `Port ${input.code} already exists`);
      throw error;
    }
  }

  async deletePort(id: string, actor: AuthUser): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const port = await tx.port.findUnique({ where: { id }, include: PORT_INCLUDE });
        if (!port) throw AppException.notFound('Port', id);
        await tx.port.delete({ where: { id } });
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: 'port.deleted',
          entity: { type: 'port', id, label: portLabel(port) },
          changes: {
            ...(port.code && { code: { from: port.code, to: null } }),
            name: { from: port.name, to: null },
          },
        });
      });
    } catch (error) {
      if (isInUse(error)) throw IN_USE('port');
      throw error;
    }
  }

  /**
   * Checks (dry run) or imports a spreadsheet. Rows with errors are skipped and reported; the
   * others are created or updated in one transaction. Nothing is deleted or deactivated.
   */
  async import(
    kind: GeoImportKind,
    file: Buffer,
    query: GeoImportQuery,
    actor: AuthUser,
  ): Promise<GeoImportResultDto> {
    const sheet = await readSpreadsheet(file, kind);
    if (sheet.rows.length === 0) throw AppException.badRequest('The file has no data rows');

    if (query.dryRun) {
      const plan =
        kind === 'countries'
          ? await planCountries(this.prisma, sheet)
          : await planPorts(this.prisma, sheet);
      return plan.result;
    }

    return this.prisma.$transaction(async (tx) => {
      // One import at a time, so two cannot both create the same new port.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('flux:geo-import'))`;
      let result: GeoImportResultDto;
      if (kind === 'countries') {
        const plan = await planCountries(tx, sheet);
        await applyCountries(tx, plan);
        result = plan.result;
      } else {
        const plan = await planPorts(tx, sheet);
        await applyPorts(tx, plan);
        result = plan.result;
      }
      result = { ...result, dryRun: false };
      if (result.created + result.updated > 0) {
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: kind === 'countries' ? 'country.imported' : 'port.imported',
          entity: {
            type: 'geo-import',
            id: randomUUID(),
            label: `${kind === 'countries' ? 'Countries' : 'Ports'} from ${query.name ?? 'a spreadsheet'}`,
          },
          changes: {
            rows: { from: null, to: result.totalRows },
            created: { from: null, to: result.created },
            updated: { from: null, to: result.updated },
            unchanged: { from: null, to: result.unchanged },
            skipped: { from: null, to: result.errors },
            ...(kind === 'countries' && {
              currenciesCreated: { from: null, to: result.currenciesCreated },
            }),
          },
        });
      }
      return result;
    }, IMPORT_TRANSACTION);
  }
}
