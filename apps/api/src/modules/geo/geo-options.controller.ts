import { Controller, Get, Query } from '@nestjs/common';
import {
  portOptionsQuerySchema,
  type CountryOptionDto,
  type PageQuery,
  type PortDto,
  type PortOptionsQuery,
} from '@flux/shared';
import { Paginated, pageQuerySchema } from '../../common/pagination/pagination';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { GeoService } from './geo.service';

/**
 * Countries and ports as every signed-in user sees them: active rows only, for dropdowns in
 * organisation forms (a vessel's flag and port of registry). Managed under /platform.
 */
@Controller('geo')
export class GeoOptionsController {
  constructor(private readonly geo: GeoService) {}

  @Get('countries')
  countries(): Promise<CountryOptionDto[]> {
    return this.geo.activeCountryOptions();
  }

  /** `?countryId=` limits the list to one country; `q` searches code, name and city. */
  @Get('ports')
  ports(
    @Query(new ZodValidationPipe(pageQuerySchema.extend(portOptionsQuerySchema.shape)))
    query: PageQuery & PortOptionsQuery,
  ): Promise<Paginated<PortDto>> {
    return this.geo.portOptions(query);
  }
}
