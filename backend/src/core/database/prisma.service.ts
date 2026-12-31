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
        // Keep adapter timestamp parameters and PostgreSQL lease/expiry comparisons in UTC.
        options: '-c timezone=UTC',
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async checkPlatformSchema(): Promise<void> {
    // Detect incomplete deployments even when the new tables are empty.
    await this.$transaction([
      this.user.findFirst({
        select: {
          id: true,
          identity: true,
          display_name: true,
          avatar_key: true,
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
      this.resume.findFirst({ select: { career_origin_id: true } }),
      this.agentGrant.findFirst({
        select: {
          policy_revision: true,
          session_id: true,
          revoked_at: true,
          cleared_at: true,
          expires_at: true,
        },
      }),
      this.careerRecord.findFirst({
        select: {
          version: true,
          agreements: true,
          has_attachment: true,
          receipt_key: true,
          expires_at: true,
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
