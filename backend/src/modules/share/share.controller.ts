import { Controller, Get, Header, Param } from '@nestjs/common';
import { type PublicResumeView, ShareService } from './share.service';

@Controller('share')
export class ShareController {
  constructor(private readonly shareService: ShareService) {}

  @Get(':token')
  @Header('X-Robots-Tag', 'noindex, nofollow, nosnippet')
  getSharedResume(
    @Param('token') shareToken: string
  ): Promise<PublicResumeView> {
    return this.shareService.getPublicResume(shareToken);
  }
}
