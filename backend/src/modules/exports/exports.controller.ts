import {
  Controller,
  HttpCode,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ContractBody,
  type ResumeSnapshot,
  throwHttpError,
} from '../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../auth';
import { ResumesService } from '../resumes';
import { EXPORT_MEDIA_TYPES, type ExportFormat } from './exports.constants';
import { RenderService } from './render.service';

// Strip filesystem-forbidden and ASCII control characters from download filenames.
// eslint-disable-next-line no-control-regex
const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\x00-\x1f\x7f]+/g;
const TRIM_FILENAME_EDGES = /^[ ._]+|[ ._]+$/g;
const DEFAULT_EXPORT_BASENAME = 'cvory-resume';

function isExportFormat(value: string): value is ExportFormat {
  return value === 'pdf' || value === 'png' || value === 'docx';
}

@Controller()
export class ExportsController {
  constructor(
    private readonly resumesService: ResumesService,
    private readonly renderService: RenderService
  ) {}

  @Post('export/:format')
  @HttpCode(200)
  async exportSnapshot(
    @Param('format') format: string,
    @ContractBody('ExportSnapshotRequest') snapshot: ResumeSnapshot,
    @Res() res: Response
  ): Promise<void> {
    await this.sendRenderedDownload(snapshot, format, res);
  }

  @Post('resumes/:id/export/:format')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async exportSavedResume(
    @CurrentUser() user: AuthClaims,
    @Param('id') resumeId: string,
    @Param('format') format: string,
    @Res() res: Response
  ): Promise<void> {
    const snapshot = await this.resumesService.getBackupSnapshot(
      user.sub,
      resumeId
    );
    await this.sendRenderedDownload(snapshot, format, res);
  }

  private async sendRenderedDownload(
    snapshot: ResumeSnapshot,
    format: string,
    res: Response
  ): Promise<void> {
    if (!isExportFormat(format)) {
      throwHttpError(404, '格式不存在');
    }
    const { ext, data } = await this.renderService.render(snapshot, format);
    if (!data.length) {
      throwHttpError(500, '导出文件为空');
    }
    const safeTitle =
      snapshot.title
        .replace(INVALID_FILENAME_CHARS, '_')
        .replace(TRIM_FILENAME_EDGES, '') || DEFAULT_EXPORT_BASENAME;
    const encodedFilename = encodeURIComponent(`${safeTitle}.${ext}`).replace(
      /'/g,
      '%27'
    );
    res
      .set({
        'Content-Type': EXPORT_MEDIA_TYPES[ext],
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="resume.${ext}"; filename*=UTF-8''${encodedFilename}`,
      })
      .send(data);
  }
}
