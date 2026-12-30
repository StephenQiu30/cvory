import { Module } from '@nestjs/common';
import { RunsApiModule } from './modules/runs-api/index.js';
@Module({ imports: [RunsApiModule] })
export class AppModule {}
