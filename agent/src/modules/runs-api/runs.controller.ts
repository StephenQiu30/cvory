import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { ModelConfig } from '../../config/model.config.js';
import { RunsService, type Submission, type RunResult } from '../runs/index.js';
import { BackendGuard } from './backend.guard.js';
import { AgentSubject, BackendScope } from './backend.decorator.js';
import { SubmissionPipe } from './submission.pipe.js';

@Controller('internal/v1')
@UseGuards(BackendGuard)
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Get('policy')
  @BackendScope('policy')
  @Header('Cache-Control', 'no-store')
  policy(): Promise<ModelConfig['policy']> {
    return this.runs.policy();
  }

  @Post('runs')
  @BackendScope('submit')
  @HttpCode(202)
  submit(
    @AgentSubject() subject: string,
    @Body(SubmissionPipe) body: Submission
  ): Promise<RunResult> {
    return this.runs.create(subject, body);
  }

  @Get('runs/:id')
  @BackendScope('read')
  @Header('Cache-Control', 'no-store')
  read(
    @Param('id', ParseUUIDPipe) id: string,
    @AgentSubject() subject: string
  ): Promise<RunResult> {
    return this.runs.read(subject, id);
  }

  @Delete('runs/:id')
  @BackendScope('revoke')
  @HttpCode(204)
  revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @AgentSubject() subject: string
  ): Promise<void> {
    return this.runs.revoke(subject, id);
  }
}
