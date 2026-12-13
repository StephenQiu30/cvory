import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService, RedisService } from '../../core';

export interface LivenessStatus {
  status: 'ok';
  contract_version: number;
}

export interface ReadinessStatus {
  status: 'ready';
  postgres: 'up';
  redis: 'up';
}

/**
 * Provides liveness and dependency readiness checks for the API process.
 */
@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  getLiveness(): LivenessStatus {
    return { status: 'ok', contract_version: 1 };
  }

  async checkReadiness(): Promise<ReadinessStatus> {
    const [dbResult, cacheResult] = await Promise.allSettled([
      this.prisma.user.findFirst({ select: { id: true } }),
      this.redis.ping(),
    ]);
    const postgres = dbResult.status === 'fulfilled' ? 'up' : 'down';
    const redis = cacheResult.status === 'fulfilled' ? 'up' : 'down';
    if (postgres === 'down' || redis === 'down') {
      throw new ServiceUnavailableException({
        status: 'degraded',
        postgres,
        redis,
      });
    }
    return { status: 'ready', postgres, redis };
  }
}
