import {
  Controller,
  Get,
  Headers,
  Ip,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type ApiSchemas, ContractBody } from '../../common';
import { isOAuthConfigured, OAuthService } from './oauth.service';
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

  @Get('providers')
  providers(): ApiSchemas['AuthProviders'] {
    return {
      github: isOAuthConfigured('github'),
      google: isOAuthConfigured('google'),
    };
  }

  @Post('password/register')
  @HttpCode(200)
  registerPassword(
    @Ip() ip: string,
    @ContractBody('PasswordCredentials') body: ApiSchemas['PasswordCredentials']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.authService.registerPassword(body, ip);
  }

  @Post('password/login')
  @HttpCode(200)
  loginPassword(
    @Ip() ip: string,
    @ContractBody('PasswordCredentials') body: ApiSchemas['PasswordCredentials']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.authService.loginPassword(body, ip);
  }

  @Post('oauth/start')
  @HttpCode(200)
  start(
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
    @ContractBody('OAuthStart') body: ApiSchemas['OAuthStart']
  ): Promise<ApiSchemas['OAuthChallenge']> {
    return this.oauth.start(body.provider, ip, origin);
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
  @Patch('me')
  updateProfile(
    @CurrentUser() claims: AuthClaims,
    @ContractBody('UpdateProfile') body: ApiSchemas['UpdateProfile']
  ): Promise<ApiSchemas['AuthUserResponse']> {
    return this.authService.updateProfile(claims, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getCurrentUser(
    @CurrentUser() claims: AuthClaims
  ): ApiSchemas['AuthUserResponse'] {
    return {
      id: claims.sub,
      email: claims.email,
      display_name: claims.display_name,
      avatar_url: claims.avatar_url,
      role: claims.role,
      provider: claims.provider,
    };
  }
}
