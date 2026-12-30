import { Module } from '@nestjs/common';
import { CoreModule } from './core';
import { AdminModule } from './modules/admin';
import { AgentModule } from './modules/agent';
import { CareerModule } from './modules/career';
import { AuthModule } from './modules/auth';
import { ExportsModule } from './modules/exports';
import { HealthModule } from './modules/health';
import { ImportsModule } from './modules/imports';
import { ResumesModule } from './modules/resumes';
import { ShareModule } from './modules/share';
import { UploadsModule } from './modules/uploads';

@Module({
  imports: [
    CoreModule,
    HealthModule,
    AuthModule,
    AdminModule,
    CareerModule,
    AgentModule,
    ResumesModule,
    ShareModule,
    UploadsModule,
    ImportsModule,
    ExportsModule,
  ],
})
export class AppModule {}
