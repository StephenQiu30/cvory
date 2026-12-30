import {
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type ApiSchemas, ContractBody } from '../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../auth';
import { GrantsService } from './grants.service';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(private readonly grants: GrantsService) {}

  @Post('consents')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  preview(
    @CurrentUser() user: AuthClaims,
    @ContractBody('AgentInput') body: ApiSchemas['AgentInput']
  ): Promise<ApiSchemas['AgentConsent']> {
    return this.grants.preview(user, body);
  }

  @Post('runs')
  @HttpCode(202)
  submit(
    @CurrentUser() user: AuthClaims,
    @ContractBody('AgentSubmit') body: ApiSchemas['AgentSubmit']
  ): Promise<ApiSchemas['AgentRun']> {
    return this.grants.submit(user, body);
  }

  @Get('runs')
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: AuthClaims): Promise<ApiSchemas['AgentRunList']> {
    return this.grants.list(user);
  }

  @Get('runs/:id')
  @Header('Cache-Control', 'no-store')
  read(
    @CurrentUser() user: AuthClaims,
    @Param('id', ParseUUIDPipe) id: string
  ): Promise<ApiSchemas['AgentRun']> {
    return this.grants.read(user.sub, id);
  }

  @Delete('runs/:id')
  @HttpCode(204)
  revoke(
    @CurrentUser() user: AuthClaims,
    @Param('id', ParseUUIDPipe) id: string
  ): Promise<void> {
    return this.grants.revoke(user.sub, id);
  }
}

@Controller('internal/agent')
export class WorkerController {
  constructor(private readonly grants: GrantsService) {}

  @Post('authorization')
  @HttpCode(204)
  authorize(@Headers('authorization') header?: string): Promise<void> {
    return this.grants.authorize(header);
  }
}
