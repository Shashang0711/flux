import { Module } from '@nestjs/common';
import { GeoController } from './geo.controller';
import { GeoService } from './geo.service';

/** Countries, currencies and ports (M24). */
@Module({
  controllers: [GeoController],
  providers: [GeoService],
})
export class GeoModule {}
