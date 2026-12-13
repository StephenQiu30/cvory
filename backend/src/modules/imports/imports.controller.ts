import {
  Controller,
  HttpCode,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_UPLOAD_BYTES, throwHttpError } from '../../common';
import { type ExtractedResumeText, ImportService } from './import.service';

const RESUME_UPLOAD_INTERCEPTOR = FileInterceptor('file', {
  limits: { fileSize: MAX_UPLOAD_BYTES + 1, files: 1, fields: 8 },
});

@Controller('resumes')
export class ImportsController {
  constructor(private readonly importService: ImportService) {}

  @Post('import')
  @HttpCode(200)
  @UseInterceptors(RESUME_UPLOAD_INTERCEPTOR)
  importResume(
    @UploadedFile() file: Express.Multer.File | undefined
  ): Promise<ExtractedResumeText> {
    if (!file) {
      throwHttpError(422, '请选择文件');
    }
    return this.importService.extract(file.originalname, file.buffer);
  }
}
