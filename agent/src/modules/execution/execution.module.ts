import { PiService } from './pi.service.js';
import { Module } from '@nestjs/common';
import { RunsModule } from '../runs/index.js';
import { ExecutionService } from './execution.service.js';
@Module({
  imports: [RunsModule],
  providers: [ExecutionService, PiService],
})
export class ExecutionModule {}
