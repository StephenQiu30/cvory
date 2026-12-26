import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { ExportsModule } from '../exports';
import { UploadsModule } from '../uploads';
import { AdminGuard } from './access';
import { UsersController } from './users.controller';
import { PlatformController } from './platform.controller';
import { SystemController } from './system.controller';

@Module({
  imports: [AuthModule, UploadsModule, ExportsModule],
  controllers: [UsersController, PlatformController, SystemController],
  providers: [AdminGuard],
})
export class AdminModule {}
