import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { type ApiSchemas, ContractBody, throwHttpError } from '../../common';
import { platformFeatures, PrismaService, RedisService } from '../../core';
import { CurrentUser, JwtAuthGuard, type AuthClaims } from '../auth';
import { RenderService, RenderStats } from '../exports';
import { AvatarsService } from '../uploads';
import { AdminGuard, lockAdmin } from './access';
type Setting = ApiSchemas['PlatformSetting'];
type Check = ApiSchemas['ServiceCheck'];

async function probe(
  service: Check['service'],
  check: () => unknown
): Promise<Check> {
  const start = performance.now();
  try {
    await check();
    return {
      service,
      status: 'up',
      latency_ms: Math.round(performance.now() - start),
    };
  } catch {
    return {
      service,
      status: 'down',
      latency_ms: Math.round(performance.now() - start),
    };
  }
}
function oauth(service: 'github' | 'google'): Check {
  const name = service.toUpperCase();
  const configured =
    process.env[`${name}_CLIENT_ID`] && process.env[`${name}_CLIENT_SECRET`];
  return {
    service,
    status: configured ? 'configured' : 'missing',
    latency_ms: null,
  };
}

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class SystemController {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly avatars: AvatarsService,
    private readonly stats: RenderStats,
    private readonly render: RenderService
  ) {}

  @Get('system')
  async system(): Promise<ApiSchemas['SystemStatus']> {
    const [stored, postgres, redis, storage, print, kafka, chromium, counts] =
      await Promise.all([
        this.db.platformSetting.findMany(),
        probe('postgres', () => this.db.checkPlatformSchema()),
        probe('redis', () => this.redis.ping()),
        probe('storage', () => this.avatars.checkStorage()),
        probe('print', () => this.render.checkPrintPage()),
        probe('kafka', () => {
          this.stats.checkConsumer();
        }),
        probe('chromium', () => this.render.checkBrowser()),
        this.stats.current(),
      ]);
    const keys = Object.keys(platformFeatures) as Array<Setting['key']>;
    return {
      checks: [
        postgres,
        redis,
        storage,
        print,
        kafka,
        chromium,
        oauth('github'),
        oauth('google'),
      ],
      settings: keys.map((key) => {
        const current = stored.find((row) => row.key === key);
        return {
          key,
          enabled: current?.enabled ?? true,
          revision: current?.revision ?? 0,
        };
      }),
      checked_at: new Date().toISOString(),
      ...this.render.queue,
      ...counts,
    };
  }

  @Post('settings/update')
  @HttpCode(200)
  async change(
    @CurrentUser() claims: AuthClaims,
    @ContractBody('PlatformSetting') setting: Setting
  ): Promise<Setting> {
    const { key, revision, enabled } = setting;
    return this.db.$transaction(async (tx) => {
      const actor = await lockAdmin(tx, claims);
      // The first update must also be conditional when two administrators saw the default.
      if (!revision) {
        await tx.platformSetting.createMany({
          data: [{ key, enabled: true, revision: 0 }],
          skipDuplicates: true,
        });
      }
      const { count } = await tx.platformSetting.updateMany({
        where: { key, revision, enabled: !enabled },
        data: { enabled, revision: { increment: 1 } },
      });
      if (!count) {
        throwHttpError(409, '设置已变化，请刷新重试');
      }
      await tx.adminEvent.create({
        data: {
          actor,
          target: key,
          action: enabled ? 'feature_on' : 'feature_off',
          endpoint: 'POST /api/admin/settings/update',
        },
      });
      return { key, enabled, revision: revision + 1 };
    });
  }
}
