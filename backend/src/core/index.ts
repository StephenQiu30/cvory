export { CacheModule } from './cache/cache.module';
export { RedisService } from './cache/redis.service';
export { CoreModule } from './core.module';
export { DatabaseModule } from './database/database.module';
export { PrismaService } from './database/prisma.service';
export { platformFeatures, requireFeature } from './platform-settings';
export { createKafka } from './kafka/client';
