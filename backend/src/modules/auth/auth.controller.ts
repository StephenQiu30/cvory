import { Controller, Get, Ip, HttpCode, Post, UseGuards } from '@nestjs/common';
import { type ApiSchemas, ContractBody } from '../../common';
import { OAuthService } from './oauth.service';
import { AuthService } from './auth.service';
import type { AuthClaims } from './auth.types';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauth: OAuthService
  ) {}

  @Post('oauth/start')
  @HttpCode(200)
  start(
    @Ip() ip: string,
    @ContractBody('OAuthStart') body: ApiSchemas['OAuthStart']
  ): Promise<ApiSchemas['OAuthChallenge']> {
    return this.oauth.start(body.provider, ip);
  }

  @Post('oauth/exchange')
  @HttpCode(200)
  login(
    @ContractBody('OAuthExchange') body: ApiSchemas['OAuthExchange']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.authService.login(body);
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
    return {
      id: claims.sub,
      email: claims.email,
      role: claims.role,
      provider: claims.provider,
    };
  }
}
