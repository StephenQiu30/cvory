import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { AvatarStorageModule } from './avatar-storage.module';
import { UploadsController } from './uploads.controller';

@Module({
  imports: [AuthModule, AvatarStorageModule],
  controllers: [UploadsController],
  exports: [AvatarStorageModule],
})
export class UploadsModule {}
