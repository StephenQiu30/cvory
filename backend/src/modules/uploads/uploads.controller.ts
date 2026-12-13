import {
  Controller,
  HttpCode,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type ApiSchemas,
  MAX_UPLOAD_BYTES,
  throwHttpError,
} from '../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../auth';
import { AvatarsService } from './avatars.service';

const AVATAR_UPLOAD_INTERCEPTOR = FileInterceptor('file', {
  limits: { fileSize: MAX_UPLOAD_BYTES + 1, files: 1, fields: 8 },
});

@Controller('uploads')
export class UploadsController {
  constructor(private readonly avatarsService: AvatarsService) {}

  @Post('avatar')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(AVATAR_UPLOAD_INTERCEPTOR)
  uploadAvatar(
    @CurrentUser() user: AuthClaims,
    @UploadedFile() file: Express.Multer.File | undefined
  ): Promise<ApiSchemas['AvatarUploadResponse']> {
    if (!file) {
      throwHttpError(422, '请选择头像');
    }
    return this.avatarsService.upload(user.sub, file.buffer);
  }
}
