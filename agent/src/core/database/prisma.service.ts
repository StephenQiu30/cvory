import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveDatabaseUrl } from '../../config/env.config.js';
import { PrismaClient } from '../../generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: resolveDatabaseUrl(),
        // Keep adapter timestamp parameters and PostgreSQL lease/expiry comparisons in UTC.
        options: '-c timezone=UTC',
        connectionTimeoutMillis: 3000,
        max: 5,
      }),
    });
  }
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
