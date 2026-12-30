import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CareerModule } from '../career';
import { AgentController, WorkerController } from './agent.controller';
import { AgentClient } from './agent.client';
import { GrantsService } from './grants.service';

@Module({
  imports: [AuthModule, CareerModule],
  controllers: [AgentController, WorkerController],
  providers: [AgentClient, GrantsService],
})
export class AgentModule {}
