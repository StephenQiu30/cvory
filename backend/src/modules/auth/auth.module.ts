import { AdminController, AdminGuard } from './admin.controller';
import { OAuthService } from './oauth.service';
import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Module({
  controllers: [AdminController, AuthController],
  providers: [OAuthService, AdminGuard, AuthService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
