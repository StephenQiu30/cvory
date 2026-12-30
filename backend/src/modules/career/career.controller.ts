import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type ApiSchemas,
  ContractBody,
  type ResumeSnapshot,
} from '../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../auth';
import { DocumentsService } from './documents.service';
import { RecordsService } from './records.service';

@Controller('career')
@UseGuards(JwtAuthGuard)
export class CareerController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly records: RecordsService
  ) {}

  @Get('documents/:id')
  @Header('Cache-Control', 'no-store')
  document(
    @CurrentUser() user: AuthClaims,
    @Param('id') id: string
  ): Promise<ApiSchemas['CareerDocument']> {
    return this.documents.read(user.sub, id);
  }

  @Post('copies')
  copy(
    @CurrentUser() user: AuthClaims,
    @ContractBody('CareerCopy') body: ApiSchemas['CareerCopy']
  ): Promise<ApiSchemas['CareerDocument']> {
    return this.documents.copy(user.sub, body);
  }

  @Patch('copies/:id')
  edit(
    @CurrentUser() user: AuthClaims,
    @Param('id') id: string,
    @ContractBody('CareerEdit') body: ApiSchemas['CareerEdit']
  ): Promise<ApiSchemas['CareerDocument']> {
    return this.documents.edit(user.sub, id, body);
  }

  @Get('records')
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: AuthClaims): Promise<ApiSchemas['CareerRecords']> {
    return this.records.list(user.sub);
  }

  @Post('records')
  save(
    @CurrentUser() user: AuthClaims,
    @ContractBody('CareerCreate') body: ApiSchemas['CareerCreate']
  ): Promise<ApiSchemas['CareerRecord']> {
    return this.records.save(user.sub, body);
  }

  @Get('records/:id/attachment')
  @Header('Cache-Control', 'no-store')
  attachment(
    @CurrentUser() user: AuthClaims,
    @Param('id', ParseUUIDPipe) id: string
  ): Promise<ResumeSnapshot> {
    return this.records.attachment(user.sub, id);
  }

  @Patch('records/:id')
  update(
    @CurrentUser() user: AuthClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @ContractBody('CareerUpdate') body: ApiSchemas['CareerUpdate']
  ): Promise<ApiSchemas['CareerRecord']> {
    return this.records.update(user.sub, id, body);
  }

  @Delete('records/:id')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expected_version') version: string
  ): Promise<void> {
    return this.records.delete(user.sub, id, version);
  }
}
