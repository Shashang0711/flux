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
  Query,
  Req,
} from '@nestjs/common';
import {
  ErrorCode,
  GEO_IMPORT_KINDS,
  MAX_GEO_IMPORT_BYTES,
  countryInputSchema,
  countryListQuerySchema,
  currencyInputSchema,
  geoImportQuerySchema,
  portInputSchema,
  portListQuerySchema,
  updateCountrySchema,
  updateCurrencySchema,
  updatePortSchema,
  type CountryDto,
  type CountryInput,
  type CountryListQuery,
  type CountryOptionDto,
  type CurrencyDto,
  type CurrencyInput,
  type GeoImportKind,
  type GeoImportQuery,
  type GeoImportResultDto,
  type PageQuery,
  type PortDto,
  type PortInput,
  type PortListQuery,
  type UpdateCountryRequest,
  type UpdateCurrencyRequest,
  type UpdatePortRequest,
} from '@flux/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception';
import { readBody } from '../../common/http/read-body';
import { Paginated, pageQuerySchema } from '../../common/pagination/pagination';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePlatformAdmin } from '../auth/decorators';
import { GeoService } from './geo.service';

const kindParam = new ZodValidationPipe(z.enum(GEO_IMPORT_KINDS));

/**
 * Countries, currencies and ports, managed by the super admin: added, edited and deleted one at a
 * time, or imported from a spreadsheet. Imports take the spreadsheet's
 * bytes as the request body (application/octet-stream): `?dryRun=true` (default) only checks,
 * `?dryRun=false` saves.
 */
@Controller('platform')
@RequirePlatformAdmin()
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('currencies')
  currencies(): Promise<CurrencyDto[]> {
    return this.geo.currencies();
  }

  @Post('currencies')
  createCurrency(
    @Body(new ZodValidationPipe(currencyInputSchema)) body: CurrencyInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<CurrencyDto> {
    return this.geo.createCurrency(body, actor);
  }

  @Patch('currencies/:id')
  updateCurrency(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCurrencySchema)) body: UpdateCurrencyRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<CurrencyDto> {
    return this.geo.updateCurrency(id, body, actor);
  }

  @Delete('currencies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCurrency(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.geo.deleteCurrency(id, actor);
  }

  @Get('countries')
  countries(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(countryListQuerySchema.shape)))
    query: PageQuery & CountryListQuery,
  ): Promise<Paginated<CountryDto>> {
    return this.geo.countries(query);
  }

  /** Every country's code and name, for pickers. */
  @Get('countries/options')
  countryOptions(): Promise<CountryOptionDto[]> {
    return this.geo.countryOptions();
  }

  @Post('countries')
  createCountry(
    @Body(new ZodValidationPipe(countryInputSchema)) body: CountryInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<CountryDto> {
    return this.geo.createCountry(body, actor);
  }

  @Patch('countries/:id')
  updateCountry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCountrySchema)) body: UpdateCountryRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<CountryDto> {
    return this.geo.updateCountry(id, body, actor);
  }

  @Delete('countries/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCountry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.geo.deleteCountry(id, actor);
  }

  @Get('ports')
  ports(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(portListQuerySchema.shape)))
    query: PageQuery & PortListQuery,
  ): Promise<Paginated<PortDto>> {
    return this.geo.ports(query);
  }

  @Post('ports')
  createPort(
    @Body(new ZodValidationPipe(portInputSchema)) body: PortInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<PortDto> {
    return this.geo.createPort(body, actor);
  }

  @Patch('ports/:id')
  updatePort(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updatePortSchema)) body: UpdatePortRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<PortDto> {
    return this.geo.updatePort(id, body, actor);
  }

  @Delete('ports/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePort(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.geo.deletePort(id, actor);
  }

  @Post('geo-imports/:kind')
  async import(
    @Param('kind', kindParam) kind: GeoImportKind,
    @Query(new ZodValidationPipe(geoImportQuerySchema)) query: GeoImportQuery,
    @Req() req: Request,
    @CurrentUser() actor: AuthUser,
  ): Promise<GeoImportResultDto> {
    const file = await readBody(
      req,
      MAX_GEO_IMPORT_BYTES,
      () =>
        new AppException(
          HttpStatus.PAYLOAD_TOO_LARGE,
          ErrorCode.PAYLOAD_TOO_LARGE,
          `Import files can be at most ${MAX_GEO_IMPORT_BYTES / 1024 / 1024} MB`,
        ),
    );
    return this.geo.import(kind, file, query, actor);
  }
}
