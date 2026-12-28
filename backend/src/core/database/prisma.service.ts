import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveDatabaseUrl } from '../../config';
import { PrismaClient } from '../../generated/prisma/client';

const CONNECTION_TIMEOUT_MS = 3000;

/**
 * Managed Prisma ORM client connected to PostgreSQL.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: resolveDatabaseUrl(),
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async checkPlatformSchema(): Promise<void> {
    // Check the columns required by login and feature gates even on an empty database.
    await this.$transaction([
      this.user.findFirst({
        select: {
          id: true,
          identity: true,
          display_name: true,
          password_hash: true,
          role: true,
          disabled: true,
          session_version: true,
        },
      }),
      this.adminEvent.findFirst({
        select: {
          category: true,
          status: true,
          endpoint: true,
          duration_ms: true,
        },
      }),
      this.platformSetting.findFirst({
        select: { key: true, enabled: true, revision: true },
      }),
    ]);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
