import { Module } from '@nestjs/common';
import { RunsModule } from '../runs/index.js';
import { ExecutionService } from './execution.service.js';
@Module({
  imports: [RunsModule],
  providers: [ExecutionService],
})
export class ExecutionModule {}
