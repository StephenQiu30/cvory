import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { OPENAPI_SPECIFICATION, type OpenApiSpecification } from '../../common';
import {
  HealthService,
  type LivenessStatus,
  type ReadinessStatus,
} from './health.service';

const REDOC_HTML =
  '<!doctype html><meta charset="utf-8"><redoc spec-url="/api/openapi.json"></redoc><script type="module" src="/api/redoc.js"></script>';

const moduleRequire = createRequire(__filename);
const REDOC_ROOT = dirname(moduleRequire.resolve('redoc'));

@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  getHealth(): LivenessStatus {
    return this.healthService.getLiveness();
  }

  @Get('health/ready')
  async getReadiness(): Promise<ReadinessStatus> {
    return this.healthService.checkReadiness();
  }

  @Get('openapi.json')
  getOpenApiSpec(): OpenApiSpecification {
    return OPENAPI_SPECIFICATION;
  }

  @Get('redoc')
  getRedocHtml(@Res() res: Response): void {
    res.type('html').send(REDOC_HTML);
  }

  @Get('redoc.js')
  getRedocScript(@Res() res: Response): void {
    res.sendFile('redoc.standalone.js', { root: REDOC_ROOT });
  }
}
