import { Module } from '@nestjs/common';
import { CacheModule } from './cache/cache.module';
import { DatabaseModule } from './database/database.module';
import { MailModule } from './mail/mail.module';

/**
 * Aggregates application-wide stateful infrastructure modules.
 */
@Module({
  imports: [DatabaseModule, CacheModule, MailModule],
  exports: [DatabaseModule, CacheModule, MailModule],
})
export class CoreModule {}
