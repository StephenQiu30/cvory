import { Module } from '@nestjs/common';
import { RunsController } from './runs.controller.js';
import { BackendGuard } from './backend.guard.js';
import { SubmissionPipe } from './submission.pipe.js';
import { RunsModule } from '../runs/index.js';
import { HealthController } from './health.controller.js';
@Module({
  imports: [RunsModule],
  controllers: [HealthController, RunsController],
  providers: [BackendGuard, SubmissionPipe],
})
export class RunsApiModule {}
