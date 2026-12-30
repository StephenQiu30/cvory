import { Module } from '@nestjs/common';
import { ExecutionModule } from './modules/execution/index.js';
@Module({ imports: [ExecutionModule] })
export class WorkerModule {}
