import { OAuthService } from './oauth.service';
import { PasswordService } from './password.service';
import { AvatarStorageModule } from '../uploads/avatar-storage.module';
import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Module({
  imports: [AvatarStorageModule],
  controllers: [AuthController],
  providers: [OAuthService, PasswordService, AuthService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
