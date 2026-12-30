import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../core/database/database.module.js';
import { RunsService } from './runs.service.js';
@Module({
  imports: [DatabaseModule],
  providers: [RunsService],
  exports: [RunsService],
})
export class RunsModule {}
