import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { ResumesModule } from '../resumes';
import { CareerController } from './career.controller';
import { DocumentsService } from './documents.service';
import { RecordsService } from './records.service';
import { BossAdapter } from './boss/adapter';
import { BossController } from './boss/boss.controller';
import { BossConnectionService } from './boss/connection.service';
import { BossDiscovery } from './boss/discovery.service';
import { BossReviewService } from './boss/review.service';
import { BossDispatch } from './boss/dispatch.service';
import { BossReceipts } from './boss/receipt.service';
import { BossWorker } from './boss/worker';

@Module({
  imports: [AuthModule, ResumesModule],
  controllers: [CareerController, BossController],
  providers: [
    DocumentsService,
    RecordsService,
    BossAdapter,
    BossConnectionService,
    BossDiscovery,
    BossReviewService,
    BossDispatch,
    BossReceipts,
    BossWorker,
  ],
  exports: [DocumentsService],
})
export class CareerModule {}
