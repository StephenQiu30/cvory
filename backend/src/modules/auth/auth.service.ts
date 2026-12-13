import { Injectable } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { type ApiSchemas, generateId, throwHttpError } from '../../common';
import { parsePositiveIntEnv } from '../../config';
import { MailService, PrismaService, RedisService } from '../../core';
import type { AuthClaims, TokenType } from './auth.types';

const OTP_CODE_MIN = 100000;
const OTP_CODE_MAX = 1000000;
const OTP_EXPIRES_SECONDS = 600;
const OTP_RETRY_AFTER_SECONDS = 60;
const MIN_JWT_SECRET_LENGTH = 16;
const DEFAULT_ACCESS_EXPIRES_MINUTES = 15;
const DEFAULT_REFRESH_EXPIRES_DAYS = 14;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_DAY = 86400;

const RESERVE_OTP_LUA = `
if redis.call('exists', KEYS[1]) == 1 then return 0 end
for _,i in ipairs({5,2}) do
  local n=redis.call('incr',KEYS[i])
  if n==1 then redis.call('expire',KEYS[i],3600) end
  if n>(i==5 and 20 or 10) then return 0 end
end
redis.call('set',KEYS[1],'1','EX',60)
redis.call('set',KEYS[3],ARGV[1],'EX',600)
redis.call('del',KEYS[4])
return 1`;

const RELEASE_OTP_LUA =
  "if redis.call('get',KEYS[1])==ARGV[1] then redis.call('del',KEYS[1],KEYS[2]) end";

const VERIFY_OTP_LUA = `
local hash=redis.call('get',KEYS[1])
if not hash then return 0 end
if hash==ARGV[1] then redis.call('del',KEYS[1],KEYS[2]);return 1 end
local n=redis.call('incr',KEYS[2])
if n==1 then redis.call('expire',KEYS[2],600) end
if n>=5 then redis.call('del',KEYS[1],KEYS[2]);return -2 end
return -1`;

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

/**
 * Handles email OTP issuance/verification and JWT session lifecycle.
 */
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
    private readonly mailService: MailService
  ) {}

  async sendOtp(
    email: string,
    clientIp: string
  ): Promise<ApiSchemas['SendOtpResponse']> {
    const normalizedEmail = email.trim().toLowerCase();
    const code = String(randomInt(OTP_CODE_MIN, OTP_CODE_MAX));
    const cooldownKey = `cvory:otp:cooldown:${normalizedEmail}`;
    const hourlyKey = `cvory:otp:hourly:${normalizedEmail}`;
    const codeKey = `cvory:otp:code:${normalizedEmail}`;
    const attemptsKey = `cvory:otp:attempts:${normalizedEmail}`;
    const ipKey = `cvory:otp:ip:${clientIp}`;
    const codeHash = this.digestOtp(normalizedEmail, code);

    // Reserve all three limits together. A failed send releases only its own code.
    const reserved = await this.redis.eval(
      RESERVE_OTP_LUA,
      5,
      cooldownKey,
      hourlyKey,
      codeKey,
      attemptsKey,
      ipKey,
      codeHash
    );
    if (!reserved) {
      throwHttpError(429, '发送过于频繁，请稍后再试');
    }

    try {
      await this.mailService.send(normalizedEmail, code);
    } catch (error) {
      await this.redis.eval(RELEASE_OTP_LUA, 2, codeKey, cooldownKey, codeHash);
      throw error;
    }

    return {
      sent: true,
      expires_in_seconds: OTP_EXPIRES_SECONDS,
      retry_after_seconds: OTP_RETRY_AFTER_SECONDS,
    };
  }

  async verifyOtp(
    email: string,
    code: string
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await this.redis.eval(
      VERIFY_OTP_LUA,
      2,
      `cvory:otp:code:${normalizedEmail}`,
      `cvory:otp:attempts:${normalizedEmail}`,
      this.digestOtp(normalizedEmail, code)
    );
    if (result !== 1) {
      let message = '验证码已过期或不存在，请重新获取';
      if (result === -1) {
        message = '验证码不正确，请重新输入';
      } else if (result === -2) {
        message = '验证码错误次数过多，请重新获取';
      }
      throwHttpError(400, message);
    }

    const now = new Date();
    const user = await this.prisma.user.upsert({
      where: { email: normalizedEmail },
      create: {
        email: normalizedEmail,
        id: generateId(),
        created_at: now,
        last_login_at: now,
      },
      update: { last_login_at: now },
    });
    return this.issueTokens(user);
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
    return claims;
  }

  async refreshSession(
    refreshToken: string
  ): Promise<ApiSchemas['AuthTokensResponse']> {
    const claims = this.decodeToken(refreshToken, 'refresh');
    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
    });
    if (!user || !(await this.revokeClaims(claims))) {
      throwHttpError(401, '刷新令牌已失效，请重新验证邮箱');
    }
    return this.issueTokens(user);
  }

  async logout(
    claims: AuthClaims,
    refreshToken?: string | null
  ): Promise<ApiSchemas['LogoutResponse']> {
    await this.revokeClaims(claims);
    if (refreshToken) {
      let refreshClaims: AuthClaims;
      try {
        refreshClaims = this.decodeToken(refreshToken, 'refresh');
      } catch {
        return { logged_out: true };
      }
      if (refreshClaims.sub === claims.sub) {
        await this.revokeClaims(refreshClaims);
      }
    }
    return { logged_out: true };
  }

  private digestOtp(email: string, code: string): string {
    return createHash('sha256')
      .update([email, code, this.secrets.access].join(':'))
      .digest('hex');
  }

  private issueTokens(
    user: ApiSchemas['AuthUserResponse']
  ): ApiSchemas['AuthTokensResponse'] {
    const signToken = (type: TokenType): string => {
      const tokenPayload: Omit<AuthClaims, 'exp'> = {
        sub: user.id,
        email: user.email,
        type,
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
      user: { id: user.id, email: user.email },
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
