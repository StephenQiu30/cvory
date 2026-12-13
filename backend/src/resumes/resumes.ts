import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Param,
  Header,
  Injectable,
  Module,
  HttpCode,
  UseGuards,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { AuthGuard, AuthModule, Current } from "../auth/auth";
import { Database, fail, id } from "../core";
import { content, input, visible, type Schema, type Snapshot } from "../contract";
import { Prisma, type Resume } from "../generated/prisma/client";

type Owner = { sub: string };
function detail(row: Resume) {
  const { user_id, deleted_at, share_token, ...rest } = row;
  return {
    ...rest,
    share_token: row.share_enabled ? share_token : null,
    content: content(row.content),
  };
}
function snapshot(row: Resume): Snapshot {
  return {
    title: row.title,
    template_id: row.template_id as Snapshot["template_id"],
    contract_version: row.contract_version,
    content: content(row.content),
  };
}
function data({ title, template_id, content, contract_version }: Snapshot) {
  return { title: title.trim(), template_id, content, contract_version, updated_at: new Date() };
}
function newDraft(user_id: string, body: Snapshot) {
  return {
    ...data(body),
    user_id,
    id: id(),
    version: 1,
    share_enabled: false,
    created_at: new Date(),
  };
}
@Injectable()
export class Resumes {
  constructor(private db: Database) {}
  async owned(user_id: string, id: string) {
    const row = await this.db.resume.findUnique({ where: { id } });
    if (!row) fail(404, "简历稿件不存在");
    if (row.user_id !== user_id) fail(403, "无权访问该简历稿件");
    if (row.deleted_at)
      fail(410, { code: "DOC_DELETED", message: "该简历稿件已被删除", deleted_at: row.deleted_at });
    return row;
  }
  async list(user_id: string) {
    const rows = await this.db.resume.findMany({
      where: { user_id, deleted_at: null },
      orderBy: { updated_at: "desc" },
    });
    return {
      items: rows.map((row) => {
        const { content, ...summary } = detail(row);
        const b = content.basics!;
        return { ...summary, avatar_url: b.avatar_alignment === "hidden" ? "" : b.avatar_url };
      }),
    };
  }
  async create(user: string, b: Snapshot) {
    return detail(await this.db.resume.create({ data: newDraft(user, b) }));
  }
  async save(user_id: string, id: string, b: Schema["SaveResumeRequest"]) {
    const [saved] = await this.db.resume.updateManyAndReturn({
      where: { id, user_id, deleted_at: null, version: b.expected_version },
      data: { ...data(b), version: { increment: 1 } },
    });
    if (saved) return detail(saved);
    const row = await this.owned(user_id, id);
    fail(409, {
      code: "VERSION_CONFLICT",
      message: "该简历已在另一台设备更新，请先拉取最新版本",
      current_version: row.version,
      updated_at: row.updated_at,
    });
  }
  async claim(user_id: string, b: Schema["ClaimResumeRequest"]) {
    const key = { user_id, client_draft_id: b.client_draft_id.trim() };
    const lookup = () =>
      this.db.resumeClaim.findUnique({ where: { user_id_client_draft_id: key } });
    const existing = async (resume_id: string) => ({
      resume: detail(await this.owned(user_id, resume_id)),
      already_claimed: true,
    });
    const previous = await lookup();
    if (previous) return existing(previous.resume_id);
    try {
      const row = await this.db.$transaction(async (tx) => {
        const draft = await tx.resume.create({ data: newDraft(user_id, b) });
        await tx.resumeClaim.create({
          data: { ...key, id: id(), created_at: new Date(), resume_id: draft.id },
        });
        return draft;
      });
      return { resume: detail(row), already_claimed: false };
    } catch (error) {
      // Losing transactions roll back both rows. Only reuse an actual winning receipt.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const winner = await lookup();
        if (winner) return existing(winner.resume_id);
      }
      throw error;
    }
  }
  async duplicate(user: string, id: string, title?: string | null) {
    const source = snapshot(await this.owned(user, id));
    return this.create(user, {
      ...source,
      title: title || Array.from(source.title).slice(0, 116).join("") + "（副本）",
    });
  }
  async share(user_id: string, id: string, enabled: boolean) {
    const row = await this.owned(user_id, id);
    const token = enabled ? (row.share_token ?? randomBytes(18).toString("base64url")) : null;
    const [updated] = await this.db.resume.updateManyAndReturn({
      where: { id, user_id, deleted_at: null, share_token: row.share_token },
      data: { share_enabled: enabled, share_token: token, updated_at: new Date() },
    });
    if (!updated) fail(409, "分享状态已变化，请刷新重试");
    return { id, share_enabled: enabled, share_token: token };
  }
  async publicView(share_token: string) {
    const row = await this.db.resume.findUnique({
      where: { share_token, share_enabled: true, deleted_at: null },
    });
    if (!row) fail(404, "分享链接不存在或已关闭");
    return { ...visible(snapshot(row)), updated_at: row.updated_at };
  }
  async remove(user_id: string, id: string) {
    const deleted_at = new Date();
    const { count } = await this.db.resume.updateMany({
      where: { id, user_id, deleted_at: null },
      data: { deleted_at, share_enabled: false, updated_at: deleted_at },
    });
    if (!count) await this.owned(user_id, id);
    return { id, deleted_at };
  }
  async backup(user: string, id: string) {
    return snapshot(await this.owned(user, id));
  }
}
@Controller("resumes")
@UseGuards(AuthGuard)
class ResumeController {
  constructor(private service: Resumes) {}
  @Get() list(@Current() u: Owner) {
    return this.service.list(u.sub);
  }
  @Post() create(
    @Current() u: Owner,
    @input("CreateResumeRequest") b: Schema["CreateResumeRequest"]
  ) {
    return this.service.create(u.sub, { ...b, content: b.content ?? content({}) });
  }
  @Post("claim") @HttpCode(200) claim(
    @Current() u: Owner,
    @input("ClaimResumeRequest") b: Schema["ClaimResumeRequest"]
  ) {
    return this.service.claim(u.sub, b);
  }
  @Get(":id") async get(@Current() u: Owner, @Param("id") id: string) {
    return detail(await this.service.owned(u.sub, id));
  }
  @Put(":id") save(
    @Current() u: Owner,
    @Param("id") id: string,
    @input("SaveResumeRequest") b: Schema["SaveResumeRequest"]
  ) {
    return this.service.save(u.sub, id, b);
  }
  @Delete(":id") remove(@Current() u: Owner, @Param("id") id: string) {
    return this.service.remove(u.sub, id);
  }
  @Post(":id/duplicate") duplicate(
    @Current() u: Owner,
    @Param("id") id: string,
    @input("DuplicateResumeRequest") b: Schema["DuplicateResumeRequest"]
  ) {
    return this.service.duplicate(u.sub, id, b.title);
  }
  @Patch(":id/share") share(
    @Current() u: Owner,
    @Param("id") id: string,
    @input("ToggleShareRequest") b: Schema["ToggleShareRequest"]
  ) {
    return this.service.share(u.sub, id, b.enabled);
  }
  @Get(":id/export/json") backup(@Current() u: Owner, @Param("id") id: string) {
    return this.service.backup(u.sub, id);
  }
}
@Controller("share")
class ShareController {
  constructor(private service: Resumes) {}
  @Get(":token")
  @Header("X-Robots-Tag", "noindex, nofollow, nosnippet")
  read(@Param("token") token: string) {
    return this.service.publicView(token);
  }
}
@Module({
  imports: [AuthModule],
  controllers: [ResumeController, ShareController],
  providers: [Resumes],
  exports: [Resumes],
})
export class ResumesModule {}
