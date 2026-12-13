import { Controller, Get, HttpCode, Ip, Post, UseGuards } from '@nestjs/common';
import { type ApiSchemas, ContractBody } from '../../common';
import { AuthService } from './auth.service';
import type { AuthClaims } from './auth.types';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('otp/send')
  @HttpCode(200)
  sendOtp(
    @Ip() clientIp: string,
    @ContractBody('SendOtpRequest') body: ApiSchemas['SendOtpRequest']
  ): Promise<ApiSchemas['SendOtpResponse']> {
    return this.authService.sendOtp(body.email, clientIp);
  }

  @Post('otp/verify')
  @HttpCode(200)
  verifyOtp(
    @ContractBody('VerifyOtpRequest') body: ApiSchemas['VerifyOtpRequest']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.authService.verifyOtp(body.email, body.code);
  }

  @Post('refresh')
  @HttpCode(200)
  refreshSession(
    @ContractBody('RefreshTokenRequest') body: ApiSchemas['RefreshTokenRequest']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.authService.refreshSession(body.refresh_token);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(200)
  logout(
    @CurrentUser() claims: AuthClaims,
    @ContractBody('LogoutRequest') body: ApiSchemas['LogoutRequest']
  ): Promise<ApiSchemas['LogoutResponse']> {
    return this.authService.logout(claims, body.refresh_token);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getCurrentUser(
    @CurrentUser() claims: AuthClaims
  ): ApiSchemas['AuthUserResponse'] {
    return { id: claims.sub, email: claims.email };
  }
}
