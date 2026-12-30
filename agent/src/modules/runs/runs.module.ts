import { QueueService } from './queue.service.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../core/database/database.module.js';
import { RunsService } from './runs.service.js';
@Module({
  imports: [DatabaseModule],
  providers: [RunsService, QueueService],
  exports: [RunsService, QueueService],
})
export class RunsModule {}
