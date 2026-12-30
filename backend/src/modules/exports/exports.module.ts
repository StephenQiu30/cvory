import { RenderStats } from './render-stats.service';
import { RenderMetrics } from './render-metrics.service';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { ResumesModule } from '../resumes';
import { UploadsModule } from '../uploads';
import { ExportsController } from './exports.controller';
import { RenderService } from './render.service';

@Module({
  imports: [AuthModule, ResumesModule, UploadsModule],
  controllers: [ExportsController],
  providers: [RenderService, RenderMetrics, RenderStats],
  exports: [RenderService, RenderStats],
})
export class ExportsModule {}
