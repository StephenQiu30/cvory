import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type ApiSchemas,
  ContractBody,
  throwHttpError,
  validateResumeContent,
} from '../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../auth';
import type { ResumeDetailRecord } from './resume.mapper';
import {
  type ClaimResumeResult,
  type DeleteResumeResult,
  type ResumeListResult,
  ResumesService,
  type ShareStateResult,
} from './resumes.service';

@Controller('resumes')
@UseGuards(JwtAuthGuard)
export class ResumesController {
  constructor(private readonly resumesService: ResumesService) {}

  @Get()
  list(@CurrentUser() user: AuthClaims): Promise<ResumeListResult> {
    return this.resumesService.listByOwner(user.sub);
  }

  @Post()
  create(
    @CurrentUser() user: AuthClaims,
    @ContractBody('CreateResumeRequest') body: ApiSchemas['CreateResumeRequest']
  ): Promise<ResumeDetailRecord> {
    return this.resumesService.create(user.sub, {
      ...body,
      content: body.content ?? validateResumeContent({}),
    });
  }

  @Post('claim')
  @HttpCode(200)
  claim(
    @CurrentUser() user: AuthClaims,
    @ContractBody('ClaimResumeRequest') body: ApiSchemas['ClaimResumeRequest']
  ): Promise<ClaimResumeResult> {
    return this.resumesService.claim(user.sub, body);
  }

  @Get(':id')
  getOne(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string
  ): Promise<ResumeDetailRecord> {
    return this.resumesService.getDetail(user.sub, resumeId);
  }

  @Put(':id')
  save(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string,
    @ContractBody('SaveResumeRequest') body: ApiSchemas['SaveResumeRequest']
  ): Promise<ResumeDetailRecord> {
    return this.resumesService.save(user.sub, resumeId, body);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string,
    @Query('expected_version') expected: unknown
  ): Promise<DeleteResumeResult> {
    if (
      typeof expected !== 'string' ||
      !/^[1-9]\d{0,9}$/.test(expected) ||
      Number(expected) > 2147483647
    )
      throwHttpError(422, '请刷新列表后重新确认删除');
    return this.resumesService.softDelete(user.sub, resumeId, Number(expected));
  }

  @Post(':id/duplicate')
  duplicate(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string,
    @ContractBody('DuplicateResumeRequest')
    body: ApiSchemas['DuplicateResumeRequest']
  ): Promise<ResumeDetailRecord> {
    return this.resumesService.duplicate(user.sub, resumeId, body.title);
  }

  @Patch(':id/share')
  toggleShare(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string,
    @ContractBody('ToggleShareRequest') body: ApiSchemas['ToggleShareRequest']
  ): Promise<ShareStateResult> {
    return this.resumesService.toggleShare(user.sub, resumeId, body.enabled);
  }
}
