import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
@Injectable()
export class RunsService {
  constructor(private readonly database: PrismaService) {}
  async checkSchema(): Promise<void> {
    await this.database.$transaction([
      this.database.run.findFirst({ select: { id: true } }),
      this.database.runEvent.findFirst({ select: { seq: true } }),
      this.database.payload.findFirst({ select: { runId: true } }),
      this.database.invocation.findFirst({ select: { seq: true } }),
      this.database.budget.findFirst({ select: { period: true } }),
    ]);
  }
}
