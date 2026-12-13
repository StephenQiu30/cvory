import {
  Controller,
  Module,
  Post,
  HttpCode,
  UseInterceptors,
  UploadedFile,
  UseGuards,
  Param,
  Res,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { AuthGuard, AuthModule, Current } from "../auth/auth";
import { ResumesModule, Resumes } from "../resumes/resumes";
import { input, type Snapshot } from "../contract";
import { fail } from "../core";
import { Avatars } from "./avatars";
import { limit, extract } from "./import";
import { Renderer, media } from "./render";

const upload = FileInterceptor("file", { limits: { fileSize: limit + 1, files: 1, fields: 8 } });
@Controller()
class FilesController {
  constructor(
    private avatars: Avatars,
    private resumes: Resumes,
    private renderer: Renderer
  ) {}
  @Post("resumes/import")
  @HttpCode(200)
  @UseInterceptors(upload)
  read(@UploadedFile() file: Express.Multer.File) {
    if (!file) fail(422, "请选择文件");
    return extract(file.originalname, file.buffer);
  }
  @Post("uploads/avatar")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @UseInterceptors(upload)
  upload(@Current() user: { sub: string }, @UploadedFile() file: Express.Multer.File) {
    if (!file) fail(422, "请选择头像");
    return this.avatars.upload(user.sub, file.buffer);
  }
  @Post("export/:format")
  @HttpCode(200)
  guest(
    @Param("format") format: string,
    @input("ExportSnapshotRequest") snapshot: Snapshot,
    @Res() res: Response
  ) {
    return this.download(snapshot, format, res);
  }
  @Post("resumes/:id/export/:format")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async saved(
    @Current() user: { sub: string },
    @Param("id") id: string,
    @Param("format") format: string,
    @Res() res: Response
  ) {
    return this.download(await this.resumes.backup(user.sub, id), format, res);
  }
  private async download(snapshot: Snapshot, format: string, res: Response) {
    if (format !== "pdf" && format !== "png" && format !== "docx") fail(404, "格式不存在");
    const { ext, data } = await this.renderer.render(snapshot, format);
    if (!data.length) fail(500, "导出文件为空");
    const title =
      snapshot.title.replace(/[\\/:*?"<>|\x00-\x1f\x7f]+/g, "_").replace(/^[ ._]+|[ ._]+$/g, "") ||
      "cvory-resume";
    const name = encodeURIComponent(title + "." + ext).replace(/'/g, "%27");
    res
      .set({
        "Content-Type": media[ext],
        "Cache-Control": "no-store",
        "Content-Disposition":
          'attachment; filename="resume.' + ext + "\"; filename*=UTF-8''" + name,
      })
      .send(data);
  }
}
@Module({
  imports: [AuthModule, ResumesModule],
  providers: [Renderer, Avatars],
  controllers: [FilesController],
})
export class FilesModule {}
