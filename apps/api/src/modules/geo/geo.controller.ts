import {
  Body,
  Controller,
  Get,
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
  countryListQuerySchema,
  geoImportQuerySchema,
  geoStatusSchema,
  portListQuerySchema,
  type CountryDto,
  type CountryListQuery,
  type CurrencyDto,
  type GeoImportKind,
  type GeoImportQuery,
  type GeoImportResultDto,
  type GeoStatusRequest,
  type PageQuery,
  type PortDto,
  type PortListQuery,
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
 * Countries, currencies and ports, managed by the super admin. Imports take the spreadsheet's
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

  @Get('countries')
  countries(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(countryListQuerySchema.shape)))
    query: PageQuery & CountryListQuery,
  ): Promise<Paginated<CountryDto>> {
    return this.geo.countries(query);
  }

  @Patch('countries/:id')
  setCountryActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(geoStatusSchema)) body: GeoStatusRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<CountryDto> {
    return this.geo.setCountryActive(id, body.isActive, actor);
  }

  @Get('ports')
  ports(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(portListQuerySchema.shape)))
    query: PageQuery & PortListQuery,
  ): Promise<Paginated<PortDto>> {
    return this.geo.ports(query);
  }

  @Patch('ports/:id')
  setPortActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(geoStatusSchema)) body: GeoStatusRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<PortDto> {
    return this.geo.setPortActive(id, body.isActive, actor);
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
