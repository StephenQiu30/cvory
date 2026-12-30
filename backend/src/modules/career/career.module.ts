import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { ResumesModule } from '../resumes';
import { CareerController } from './career.controller';
import { DocumentsService } from './documents.service';
import { RecordsService } from './records.service';

@Module({
  imports: [AuthModule, ResumesModule],
  controllers: [CareerController],
  providers: [DocumentsService, RecordsService],
  exports: [DocumentsService],
})
export class CareerModule {}
