import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { type ApiSchemas, generateId, throwHttpError } from '../../common';
import { PrismaService, RedisService, requireFeature } from '../../core';
import type { User } from '../../generated/prisma/client';

const N = 131072;
const MAX_DERIVATIONS = 2;
const DUMMY_HASH = `scrypt-v1$${'00'.repeat(16)}$${'00'.repeat(64)}`;

let derivations = 0;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  if (derivations >= MAX_DERIVATIONS)
    throwHttpError(503, '登录服务繁忙，请稍后重试');
  derivations++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(
        password,
        salt,
        64,
        { N, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
        (error, key) => {
          if (error) reject(error);
          else resolve(key);
        }
      );
    });
  } finally {
    derivations--;
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  const match = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(hash);
  const [, salt, expected] = match ?? DUMMY_HASH.split('$');
  const key = await derive(password, Buffer.from(salt, 'hex'));
  return !!match && timingSafeEqual(key, Buffer.from(expected, 'hex'));
}

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class PasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  private async limit(
    key: string,
    seconds: number,
    max: number
  ): Promise<void> {
    const count = await this.redis.eval(
      "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],ARGV[1]) end; return n",
      1,
      `cvory:password:rate:${digest(key)}`,
      seconds
    );
    if (typeof count !== 'number' || count > max)
      throwHttpError(429, '请求频繁，请稍后再试');
  }

  async register(
    body: ApiSchemas['PasswordCredentials'],
    ip: string
  ): Promise<User> {
    await this.limit(`register:${ip}`, 600, 15);
    const email = body.email.trim().toLowerCase();
    const passwordHash = await hashPassword(body.password);
    const id = generateId();
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await requireFeature(tx, 'registration');
        const user = await tx.user.create({
          data: {
            id,
            identity: `password:${id}`,
            email,
            password_hash: passwordHash,
            created_at: now,
            last_login_at: now,
          },
        });
        await tx.adminEvent.create({
          data: {
            category: 'auth',
            action: 'register',
            actor: user.email,
            target: 'password',
            endpoint: 'POST /api/auth/password/register',
          },
        });
        return user;
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002')
        throwHttpError(409, '无法创建账号，请使用原登录方式或更换邮箱');
      throw error;
    }
  }

  async login(
    body: ApiSchemas['PasswordCredentials'],
    ip: string
  ): Promise<User> {
    const email = body.email.trim().toLowerCase();
    await this.limit(`login-ip:${ip}`, 300, 30);
    await this.limit(`login-email:${email}`, 900, 15);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const hash = user?.identity?.startsWith('password:')
      ? user.password_hash
      : null;
    const valid = await verifyPassword(body.password, hash ?? DUMMY_HASH);
    if (!user || !hash || !valid || user.disabled)
      throwHttpError(401, '邮箱或密码错误，或账号已停用');
    const current = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          disabled: false,
          session_version: user.session_version,
          password_hash: hash,
        },
        data: { last_login_at: new Date() },
      });
      if (!updated.count) throwHttpError(401, '邮箱或密码错误，或账号已停用');
      await tx.adminEvent.create({
        data: {
          category: 'auth',
          action: 'login',
          actor: user.email,
          target: 'password',
          endpoint: 'POST /api/auth/password/login',
        },
      });
      return tx.user.findUniqueOrThrow({ where: { id: user.id } });
    });
    await this.redis.del(
      `cvory:password:rate:${digest(`login-email:${email}`)}`
    );
    return current;
  }
}
