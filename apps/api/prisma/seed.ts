import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { emailSchema, passwordSchema, type GeoImportResultDto } from '@flux/shared';
import { hashPassword } from '../src/modules/auth/password';
import {
  applyCountries,
  applyPorts,
  planCountries,
  planPorts,
} from '../src/modules/geo/geo-import';
import { readSpreadsheet } from '../src/modules/geo/spreadsheet';

/**
 * Idempotent seed: running `npm run db:seed` repeatedly is always safe. Master types and their
 * default values are created once by the M21 migration (not here), so values the super admin
 * deletes are never recreated. Countries and ports are loaded from prisma/data only while their
 * tables are empty, so later imports and deactivations by the super admin are never undone.
 */
/** The first platform administrator. Tenants and their admins are created through the API. */
async function seedBootstrapAdmin(prisma: PrismaClient): Promise<void> {
  const { FLUX_ADMIN_EMAIL, FLUX_ADMIN_PASSWORD, FLUX_ADMIN_NAME } = process.env;
  if (!FLUX_ADMIN_EMAIL || !FLUX_ADMIN_PASSWORD) {
    console.log('Bootstrap admin skipped: set FLUX_ADMIN_EMAIL and FLUX_ADMIN_PASSWORD.');
    return;
  }
  const email = emailSchema.parse(FLUX_ADMIN_EMAIL);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Never overwrite an existing account's password or flags on re-seed.
    console.log(`Bootstrap admin ${email} already exists; left unchanged.`);
    return;
  }
  const password = passwordSchema.parse(FLUX_ADMIN_PASSWORD);
  await prisma.user.create({
    data: {
      email,
      name: FLUX_ADMIN_NAME?.trim() || 'Platform Administrator',
      passwordHash: await hashPassword(password),
      // Platform operator: belongs to no tenant and creates tenants and their admins.
      isPlatformAdmin: true,
    },
  });
  console.log(`Bootstrap admin ${email} created.`);
}

function report(what: string, result: GeoImportResultDto): void {
  console.log(
    `${what}: ${result.created} created` +
      (result.currenciesCreated ? ` (with ${result.currenciesCreated} currencies)` : '') +
      (result.errors ? `, ${result.errors} rows skipped` : ''),
  );
  for (const row of result.rows.filter((r) => r.status === 'error').slice(0, 20)) {
    console.log(`  row ${row.row} ${row.label}: ${row.message}`);
  }
}

/**
 * Countries (with their currencies) and ports: ISO 3166 / ISO 4217 and the UN/LOCODE port list,
 * loaded through the same code as Platform → Countries & ports → Import.
 */
async function seedGeo(prisma: PrismaClient): Promise<void> {
  const data = join(__dirname, 'data');
  const options = { maxWait: 10_000, timeout: 300_000 };
  if ((await prisma.country.count()) === 0) {
    const sheet = await readSpreadsheet(await readFile(join(data, 'countries.csv')), 'countries');
    await prisma.$transaction(async (tx) => {
      const plan = await planCountries(tx, sheet);
      await applyCountries(tx, plan);
      report('Countries', plan.result);
    }, options);
  } else {
    console.log('Countries already loaded; left unchanged.');
  }
  if ((await prisma.port.count()) === 0) {
    const sheet = await readSpreadsheet(await readFile(join(data, 'ports.csv')), 'ports');
    await prisma.$transaction(async (tx) => {
      const plan = await planPorts(tx, sheet);
      await applyPorts(tx, plan);
      report('Ports', plan.result);
    }, options);
  } else {
    console.log('Ports already loaded; left unchanged.');
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seedBootstrapAdmin(prisma);
    await seedGeo(prisma);
    console.log('Seed complete.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
