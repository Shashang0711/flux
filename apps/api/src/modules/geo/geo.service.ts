import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Country, Currency, Port, Prisma } from '@prisma/client';
import type {
  CountryDto,
  CountryListQuery,
  CurrencyDto,
  GeoImportKind,
  GeoImportQuery,
  GeoImportResultDto,
  PageQuery,
  PortDto,
  PortListQuery,
} from '@flux/shared';
import { AppException } from '../../common/errors/app.exception';
import { Paginated, toSkipTake } from '../../common/pagination/pagination';
import { PrismaService } from '../../database/prisma.service';
import { recordAudit } from '../audit/audit';
import type { AuthUser } from '../auth/auth.types';
import { applyCountries, applyPorts, planCountries, planPorts } from './geo-import';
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

const status = (s: 'ACTIVE' | 'INACTIVE' | undefined) =>
  s === undefined ? {} : { isActive: s === 'ACTIVE' };

/**
 * Countries, currencies and ports (platform-wide master data), managed by the super admin through
 * the owner connection. Changes are audited as platform-level entries.
 */
@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  async currencies(): Promise<CurrencyDto[]> {
    const rows = await this.prisma.currency.findMany({
      orderBy: { code: 'asc' },
      include: { _count: { select: { countries: true } } },
    });
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      isActive: c.isActive,
      countryCount: c._count.countries,
    }));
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

  async setCountryActive(id: string, isActive: boolean, actor: AuthUser): Promise<CountryDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.country.findUnique({ where: { id } });
      if (!before) throw AppException.notFound('Country', id);
      const updated = await tx.country.update({
        where: { id },
        data: { isActive },
        include: { currency: true, _count: { select: { ports: true } } },
      });
      if (before.isActive !== isActive) {
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: isActive ? 'country.activated' : 'country.deactivated',
          entity: { type: 'country', id, label: `${updated.code} ${updated.name}` },
          changes: { isActive: { from: before.isActive, to: isActive } },
        });
      }
      return toCountryDto(updated);
    });
  }

  async setPortActive(id: string, isActive: boolean, actor: AuthUser): Promise<PortDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.port.findUnique({ where: { id } });
      if (!before) throw AppException.notFound('Port', id);
      const updated = await tx.port.update({
        where: { id },
        data: { isActive },
        include: { country: { select: { id: true, code: true, name: true } } },
      });
      if (before.isActive !== isActive) {
        await recordAudit(tx, {
          tenantId: null,
          actor,
          action: isActive ? 'port.activated' : 'port.deactivated',
          entity: {
            type: 'port',
            id,
            label: `${updated.code ? `${updated.code} ` : ''}${updated.name} (${updated.country.code})`,
          },
          changes: { isActive: { from: before.isActive, to: isActive } },
        });
      }
      return toPortDto(updated);
    });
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
