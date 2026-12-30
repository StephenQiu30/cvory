import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { RunsService } from '../runs/index.js';
@Controller('health')
export class HealthController {
  constructor(private readonly runs: RunsService) {}
  @Get('live')
  live(): { status: string } {
    return { status: 'ok' };
  }
  @Get('ready')
  async ready(): Promise<{ status: string }> {
    try {
      await this.runs.checkSchema();
    } catch {
      throw new ServiceUnavailableException('Agent database unavailable');
    }
    return { status: 'ready' };
  }
}
