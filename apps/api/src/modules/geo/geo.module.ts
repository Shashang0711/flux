import { Module } from '@nestjs/common';
import { GeoOptionsController } from './geo-options.controller';
import { GeoController } from './geo.controller';
import { GeoService } from './geo.service';

/** Countries, currencies and ports (M24). */
@Module({
  controllers: [GeoController, GeoOptionsController],
  providers: [GeoService],
})
export class GeoModule {}
