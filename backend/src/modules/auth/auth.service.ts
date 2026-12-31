import { AvatarsService } from '../uploads/avatars.service';
import { Injectable } from '@nestjs/common';
import { OAuthService } from './oauth.service';
import { PasswordService } from './password.service';
import type { User } from '../../generated/prisma/client';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { type ApiSchemas, generateId, throwHttpError } from '../../common';
import { parsePositiveIntEnv } from '../../config';
import { PrismaService, RedisService, requireFeature } from '../../core';
import type { AuthClaims, TokenType } from './auth.types';

const MIN_JWT_SECRET_LENGTH = 16;
const DEFAULT_ACCESS_EXPIRES_MINUTES = 15;
const DEFAULT_REFRESH_EXPIRES_DAYS = 14;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_DAY = 86400;

function buildRevokedKey(jti: string): string {
  return `cvory:jwt:blacklist:${jti}`;
}

function resolveJwtSecret(kind: TokenType): string {
  const envKey = `JWT_${kind.toUpperCase()}_SECRET`;
  const isProduction = process.env.APP_ENV === 'production';
  const fallback = isProduction
    ? ''
    : `dev-${kind}-secret-key-at-least-32-chars`;
  const value = process.env[envKey] ?? fallback;
  if (
    value.length < MIN_JWT_SECRET_LENGTH ||
    (isProduction && value.startsWith('change-me'))
  ) {
    throw new Error(`Configure JWT ${kind} secret`);
  }
  return value;
}

@Injectable()
export class AuthService {
  private readonly secrets: Record<TokenType, string> = {
    access: resolveJwtSecret('access'),
    refresh: resolveJwtSecret('refresh'),
  };

  private readonly ttlSeconds: Record<TokenType, number> = {
    access:
      parsePositiveIntEnv(
        'JWT_ACCESS_EXPIRES_MINUTES',
        DEFAULT_ACCESS_EXPIRES_MINUTES
      ) * SECONDS_PER_MINUTE,
    refresh:
      parsePositiveIntEnv(
        'JWT_REFRESH_EXPIRES_DAYS',
        DEFAULT_REFRESH_EXPIRES_DAYS
      ) * SECONDS_PER_DAY,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly oauth: OAuthService,
    private readonly password: PasswordService,
    private readonly avatars: AvatarsService
  ) {}

  async registerPassword(
    body: ApiSchemas['PasswordCredentials'],
    ip: string
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.issueTokens(await this.password.register(body, ip));
  }

  async loginPassword(
    body: ApiSchemas['PasswordCredentials'],
    ip: string
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    return this.issueTokens(await this.password.login(body, ip));
  }

  async login(
    body: ApiSchemas['OAuthExchange']
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    const { identity, email } = await this.oauth.exchange(body);
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({
          where: { identity },
          select: { id: true },
        });
        if (!existing) {
          await requireFeature(tx, 'registration');
        }
        const user = await tx.user.upsert({
          where: { identity },
          create: {
            identity,
            email,
            id: generateId(),
            created_at: now,
            last_login_at: now,
          },
          update: { email, last_login_at: now },
        });
        if (user.disabled) throwHttpError(403, '账号已停用');
        await tx.adminEvent.create({
          data: {
            category: 'auth',
            action: existing ? 'login' : 'register',
            actor: user.email,
            target: identity.startsWith('github:') ? 'github' : 'google',
            endpoint: 'POST /api/auth/oauth/exchange',
          },
        });
        return this.issueTokens(user);
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') {
        // Only disclose the original method after the provider verified this email.
        const owner = await this.prisma.user.findUnique({
          where: { email },
          select: { identity: true },
        });
        if (owner?.identity?.startsWith('github:'))
          throwHttpError(400, '该邮箱已绑定 GitHub');
        if (owner?.identity?.startsWith('google:'))
          throwHttpError(400, '该邮箱已绑定 Google');
        if (owner?.identity?.startsWith('password:'))
          throwHttpError(400, '该邮箱已注册密码账号');
        throwHttpError(400, '邮箱已被使用，请换用原账号或联系管理员');
      }
      throw error;
    }
  }

  async sessionRevoked(sessionId: string): Promise<boolean> {
    return Boolean(await this.redis.exists(buildRevokedKey(sessionId)));
  }

  private async current(claims: AuthClaims) {
    if (await this.sessionRevoked(claims.sid)) {
      throwHttpError(401, '本次登录已退出');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
    });
    if (
      !user?.identity ||
      user.disabled ||
      user.session_version !== claims.version
    )
      throwHttpError(401, '会话已失效，请重新登录');
    return user;
  }

  decodeToken(token: string, expectedType: TokenType): AuthClaims {
    try {
      const payload = jwt.verify(token, this.secrets[expectedType], {
        algorithms: ['HS256'],
      });
      if (
        typeof payload !== 'string' &&
        payload.type === expectedType &&
        typeof payload.sub === 'string' &&
        typeof payload.email === 'string' &&
        typeof payload.sid === 'string' &&
        typeof payload.jti === 'string' &&
        typeof payload.exp === 'number'
      ) {
        return payload as AuthClaims;
      }
    } catch {
      // Fall through to unified 401 error below.
    }
    throwHttpError(401, '令牌无效或已过期');
  }

  async verifyAccessToken(token: string): Promise<AuthClaims> {
    const claims = this.decodeToken(token, 'access');
    const isRevoked = await this.redis.exists(buildRevokedKey(claims.jti));
    if (isRevoked) {
      throwHttpError(401, '访问令牌已失效，请重新登录');
    }
    const user = await this.current(claims);
    return {
      ...claims,
      role: user.role,
      email: user.email,
      display_name: user.display_name ?? undefined,
      avatar_url: user.avatar_key
        ? this.avatars.publicUrl(user.avatar_key)
        : undefined,
    };
  }

  async updateProfile(
    claims: AuthClaims,
    input: ApiSchemas['UpdateProfile']
  ): Promise<ApiSchemas['AuthUserResponse']> {
    const name = input.display_name.trim();
    if (input.avatar_key)
      await this.avatars.verifyAvatar(claims.sub, input.avatar_key);
    if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name))
      throwHttpError(422, '显示名称不能包含控制字符或换行');
    const user = await this.prisma.user.update({
      where: {
        id: claims.sub,
        disabled: false,
        session_version: claims.version,
      },
      data: {
        display_name: name || null,
        ...(input.avatar_key !== undefined
          ? { avatar_key: input.avatar_key || null }
          : {}),
      },
    });
    return this.profile(user);
  }

  private profile(user: User): ApiSchemas['AuthUserResponse'] {
    const provider = user.identity?.startsWith('github:')
      ? 'github'
      : user.identity?.startsWith('password:')
        ? 'password'
        : 'google';
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      provider,
      display_name: user.display_name ?? undefined,
      avatar_url: user.avatar_key
        ? this.avatars.publicUrl(user.avatar_key)
        : undefined,
    };
  }

  async refreshSession(
    refreshToken: string
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    const claims = this.decodeToken(refreshToken, 'refresh');
    const user = await this.current(claims);
    if (!(await this.revokeClaims(claims)))
      throwHttpError(401, '刷新令牌已失效，请重新登录');
    return this.issueTokens(user, claims.sid);
  }

  async logout(
    claims: AuthClaims,
    refreshToken?: string | null
  ): Promise<ApiSchemas['LogoutResponse']> {
    // Invalidate other access tokens issued by refresh within this login only.
    await this.redis.set(
      buildRevokedKey(claims.sid),
      '1',
      'EX',
      Math.max(this.ttlSeconds.access, this.ttlSeconds.refresh)
    );
    await this.prisma.agentGrant.updateMany({
      where: {
        user_id: claims.sub,
        session_id: claims.sid,
        revoked_at: null,
        expires_at: { gt: new Date() },
      },
      data: { revoked_at: new Date() },
    });
    if (refreshToken) {
      let refreshClaims: AuthClaims;
      try {
        refreshClaims = this.decodeToken(refreshToken, 'refresh');
      } catch {
        return { logged_out: true };
      }
      if (
        refreshClaims.sub === claims.sub &&
        refreshClaims.sid === claims.sid
      ) {
        await this.revokeClaims(refreshClaims);
      }
    }
    return { logged_out: true };
  }

  private issueTokens(
    user: User,
    sid: string = randomUUID()
  ): ApiSchemas['AuthTokensResponse'] {
    const profile = this.profile(user);
    const { provider } = profile;
    const signToken = (type: TokenType): string => {
      const tokenPayload: Omit<AuthClaims, 'exp'> = {
        sub: user.id,
        provider,
        role: user.role,
        version: user.session_version,
        email: user.email,
        type,
        sid,
        jti: randomUUID(),
      };
      return jwt.sign(tokenPayload, this.secrets[type], {
        algorithm: 'HS256',
        expiresIn: this.ttlSeconds[type],
      });
    };

    return {
      access_token: signToken('access'),
      refresh_token: signToken('refresh'),
      expires_in_seconds: this.ttlSeconds.access,
      user: profile,
    };
  }

  private async revokeClaims(claims: AuthClaims): Promise<string | null> {
    const remainingSeconds = Math.max(
      1,
      claims.exp - Math.floor(Date.now() / 1000)
    );
    return this.redis.set(
      buildRevokedKey(claims.jti),
      '1',
      'EX',
      remainingSeconds,
      'NX'
    );
  }
}
