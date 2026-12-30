import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { RunsService } from '../runs/index.js';
@Injectable()
export class ExecutionService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExecutionService.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;
  constructor(private readonly runs: RunsService) {}
  async onApplicationBootstrap(): Promise<void> {
    await this.runs.checkSchema();
    this.logger.log('Worker ready. Model execution disabled.');
    this.scheduleHeartbeat();
  }
  private scheduleHeartbeat(): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      void this.runs
        .checkSchema()
        .then(
          () => {
            this.logger.log('Worker heartbeat');
          },
          () => {
            this.logger.error('Agent database unavailable');
          }
        )
        .finally(() => {
          this.scheduleHeartbeat();
        });
    }, 30000);
  }
  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }
}
