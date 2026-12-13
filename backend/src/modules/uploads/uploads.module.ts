import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { AvatarsService } from './avatars.service';
import { UploadsController } from './uploads.controller';

@Module({
  imports: [AuthModule],
  controllers: [UploadsController],
  providers: [AvatarsService],
  exports: [AvatarsService],
})
export class UploadsModule {}
