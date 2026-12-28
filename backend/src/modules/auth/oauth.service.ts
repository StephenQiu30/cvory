import { Injectable, HttpException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { type ApiSchemas, throwHttpError } from '../../common';
import { RedisService } from '../../core';
import { frontendOrigins } from '../../config';

interface Profile {
  identity: string;
  email: string;
}
type Provider = ApiSchemas['OAuthStart']['provider'];
const providers = {
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    scope: 'user:email',
  },
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email',
  },
};
const random = () => randomBytes(32).toString('base64url');
const digest = (value: string) =>
  createHash('sha256').update(value).digest('base64url');

export function isOAuthConfigured(provider: Provider): boolean {
  const prefix = provider.toUpperCase();
  return Boolean(
    process.env[`${prefix}_CLIENT_ID`]?.trim() &&
    process.env[`${prefix}_CLIENT_SECRET`]?.trim()
  );
}

function config(provider: Provider) {
  const prefix = provider.toUpperCase();
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  if (!isOAuthConfigured(provider) || !clientId || !clientSecret)
    throwHttpError(503, '此登录方式尚未配置');
  const redirectUri = new URL(
    '/auth/callback',
    process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:3000'
  ).href;
  return {
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
  };
}

async function json<T = Record<string, unknown>>(
  url: string,
  init: RequestInit
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Provider request failed');
  return response.json() as Promise<T>;
}

@Injectable()
export class OAuthService {
  constructor(private readonly redis: RedisService) {}
  async start(
    provider: Provider,
    ip: string,
    origin?: string
  ): Promise<ApiSchemas['OAuthChallenge']> {
    const configured = process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:3000';
    const origins = frontendOrigins(configured);
    if (origin && !origins.includes(origin))
      throwHttpError(400, '登录来源无效');
    const settings = config(provider);
    const key = `cvory:oauth:rate:${digest(ip)}`;
    const count = await this.redis.eval(
      "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],60) end; return n",
      1,
      key
    );
    if (typeof count !== 'number' || count > 60)
      throwHttpError(429, '请求频繁，请稍后再试');
    // On loopback reserve one character for the initiating host. The remaining
    // 250 random bits and the host marker are bound to the one-time proof.
    const nonce = random();
    const state =
      origins.length === 1
        ? nonce
        : (new URL(origin ?? configured).hostname === 'localhost' ? 'L' : 'I') +
          nonce.slice(1);
    const proof = random();
    const verifier = random();
    const { authorize, scope } = providers[provider];
    const url = new URL(authorize);
    url.search = new URLSearchParams({
      client_id: settings.client_id,
      redirect_uri: settings.redirect_uri,
      response_type: 'code',
      scope,
      state,
      code_challenge: digest(verifier),
      code_challenge_method: 'S256',
    }).toString();
    // Only the initiating dialog holds proof. It never travels through the provider.
    await this.redis.set(
      `cvory:oauth:${digest(state + proof)}`,
      JSON.stringify({
        provider,
        verifier,
        redirectUri: settings.redirect_uri,
      }),
      'EX',
      300
    );
    return { url: url.href, state, proof };
  }

  async exchange({
    state,
    proof,
    code,
  }: ApiSchemas['OAuthExchange']): Promise<Profile> {
    const stored = await this.redis.getdel(
      `cvory:oauth:${digest(state + proof)}`
    );
    if (!stored) throwHttpError(400, '授权已失效，请重新登录');
    const { provider, verifier, redirectUri } = JSON.parse(stored) as {
      provider: Provider;
      verifier: string;
      redirectUri: string;
    };
    try {
      return await this.profile(provider, code, verifier, redirectUri);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throwHttpError(503, '暂时无法完成授权，请重试');
    }
  }

  async profile(
    provider: Provider,
    code: string,
    verifier: string,
    redirectUri: string
  ): Promise<Profile> {
    const token = await json(providers[provider].token, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        ...config(provider),
        redirect_uri: redirectUri,
        code,
        code_verifier: verifier,
        grant_type: 'authorization_code',
      }),
    });
    if (typeof token.access_token !== 'string' || !token.access_token)
      throwHttpError(400, '授权无效，请重试');
    const headers = {
      Authorization: `Bearer ${token.access_token}`,
      Accept: 'application/json',
      'User-Agent': 'CVory',
    };
    let subject: unknown;
    let email: unknown;
    if (provider === 'google') {
      const data = await json(
        'https://openidconnect.googleapis.com/v1/userinfo',
        { headers }
      );
      subject = data.sub;
      if (data.email_verified === true) email = data.email;
    } else {
      const [user, emails] = await Promise.all([
        json('https://api.github.com/user', { headers }),
        json<Array<Record<string, unknown>>>(
          'https://api.github.com/user/emails',
          { headers }
        ),
      ]);
      if (
        typeof user.id === 'number' &&
        Number.isSafeInteger(user.id) &&
        user.id > 0
      )
        subject = String(user.id);
      email = emails.find(
        (entry) => entry.primary === true && entry.verified === true
      )?.email;
    }
    if (
      typeof subject !== 'string' ||
      !subject ||
      subject.length > 245 ||
      typeof email !== 'string' ||
      email.length > 255 ||
      !/^\S+@\S+$/.test(email)
    )
      throwHttpError(400, '请先在第三方账号验证主邮箱');
    return { identity: `${provider}:${subject}`, email: email.toLowerCase() };
  }
}
