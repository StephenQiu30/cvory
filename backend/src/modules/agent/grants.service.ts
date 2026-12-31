import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../common';
import { PrismaService } from '../../core';
import type { AgentGrant } from '../../generated/prisma/client';
import { AuthService, type AuthClaims } from '../auth';
import { DocumentsService } from '../career';
import { AgentClient, commitment, subject, verifyWorker } from './agent.client';

function redact(value: string): string {
  return value
    .trim()
    .replace(/[\w.+-]+@[\w.-]+\.[\w-]+/gi, '[邮箱]')
    .replace(/(?:\+?86[- ]?)?1[3-9](?:[- ]?\d){9}(?!\d)/g, '[电话]')
    .replace(/\d{17}[\dxX]/g, '[证件号码]')
    .replace(/https?:\/\/[^\s，。；]+/gi, '[链接]');
}

/** The browser never decides the account, stored excerpt, price, expiry or model endpoint. */
@Injectable()
export class GrantsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(GrantsService.name);
  private timer?: NodeJS.Timeout;
  private cleaning = false;
  constructor(
    private readonly db: PrismaService,
    private readonly documents: DocumentsService,
    private readonly auth: AuthService,
    private readonly client: AgentClient
  ) {}

  private async normalize(
    userId: string,
    body: ApiSchemas['AgentInput']
  ): Promise<ApiSchemas['AgentInput']> {
    const {
      resume_id: id,
      expected_version: version,
      target,
      capability,
    } = body;
    const selection = body.model === undefined ? {} : { model: body.model };
    const source = redact(body.source);
    const supplement =
      body.supplement === undefined ? undefined : redact(body.supplement);
    const tailoring = capability === 'tailor';
    if (body.supplement !== undefined && (!tailoring || !supplement)) {
      throwHttpError(422, '只有岗位共写可以补充本人事实');
    }
    if (
      tailoring &&
      (!source ||
        !body.context.trim() ||
        body.context.trim().length > 600 ||
        source.length + (supplement?.length ?? 0) > 598 ||
        /[\r\n]/u.test(source + (supplement ?? '')))
    ) {
      throwHttpError(422, '请提供一条经历和精简的岗位要求');
    }
    const approved = supplement ? { supplement } : {};
    // Ordinary rewrites have no access to the JD or additional facts.
    const context = capability === 'rewrite' ? '' : redact(body.context);
    if (
      (!source && !context) ||
      (['rewrite', 'evidence'].includes(capability) && !source) ||
      (['match', 'greeting', 'offer', 'followup'].includes(capability) &&
        !context) ||
      source.length > 4000 ||
      context.length > 4000
    ) {
      throwHttpError(422, '请核对所选经历和背景资料');
    }
    const { range_start: start, range_end: end } = body;
    const hasRange = start !== undefined || end !== undefined;
    const attached =
      id !== undefined || version !== undefined || target !== undefined;
    if (
      capability === 'navigate' &&
      (source || attached || context.length > 300)
    ) {
      throwHttpError(422, '页面请求只接受一条简短指令');
    }
    if (
      hasRange &&
      (!attached ||
        !['rewrite', 'tailor', 'evidence', 'interview'].includes(capability))
    ) {
      throwHttpError(422, '文字范围必须绑定原稿和选段');
    }
    if (attached) {
      if (!id || !version || !target) {
        throwHttpError(422, '缺少稿件、版本或选段');
      }
      let original = await this.documents.source(userId, id, version, target);
      if (hasRange) {
        if (
          start === undefined ||
          end === undefined ||
          start >= end ||
          end > original.length
        ) {
          throwHttpError(422, '文字范围无效');
        }
        original = original.slice(start, end);
        if (original !== original.trim() || /[\uD800-\uDFFF]/u.test(original)) {
          throwHttpError(422, '请重新选取完整文字');
        }
      }
      if (redact(original) !== source) {
        throwHttpError(409, '选段与已保存原文不一致，请重新预览');
      }
      return {
        capability,
        source,
        context,
        ...selection,
        ...approved,
        resume_id: id,
        expected_version: version,
        target,
        ...(hasRange ? { range_start: start, range_end: end } : {}),
      };
    }
    return { capability, source, context, ...selection, ...approved };
  }

  async preview(
    user: AuthClaims,
    body: ApiSchemas['AgentInput']
  ): Promise<ApiSchemas['AgentConsent']> {
    const input = await this.normalize(user.sub, body);
    const policy = await this.client.policy(user.sub);
    if (
      input.model &&
      input.model !== policy.model &&
      !policy.models?.includes(input.model)
    ) {
      throwHttpError(409, '模型不可用，请重新预览');
    }
    if (
      input.capability === 'tailor' &&
      (!policy.local_writing || policy.max_cost_micros !== 0)
    ) {
      throwHttpError(503, '岗位共写仅对免费本地模型开放');
    }
    const { source, context, supplement } = input;
    if (
      Buffer.byteLength(JSON.stringify({ source, context, supplement })) + 64 >
      policy.max_input_bytes
    ) {
      throwHttpError(422, '所选材料超过模型上下文，请精简后再预览');
    }
    const grant = await this.db.agentGrant.create({
      data: {
        user_id: user.sub,
        session_version: user.version,
        session_id: user.sid,
        capability: input.capability,
        resume_id: input.resume_id,
        expected_version: input.expected_version ?? 0,
        target: input.target ?? '',
        digest: commitment(input),
        policy_revision: policy.revision,
        expires_at: new Date(Date.now() + policy.retention_seconds * 1000),
      },
    });
    return {
      consent_id: grant.id,
      expires_at: grant.expires_at.toISOString(),
      input,
      policy: { ...policy, model: input.model ?? policy.model },
    };
  }

  private async active(
    id: string,
    user?: AuthClaims,
    confirmed = true
  ): Promise<AgentGrant> {
    const grant = await this.db.agentGrant.findFirst({
      where: { id, user_id: user?.sub, session_id: user?.sid },
      include: {
        users: {
          select: { disabled: true, session_version: true, identity: true },
        },
      },
    });
    if (!grant) {
      throwHttpError(404, '辅助任务不存在');
    }
    if (
      !grant.session_id ||
      grant.revoked_at ||
      grant.expires_at <= new Date() ||
      !grant.users.identity ||
      grant.users.disabled ||
      grant.users.session_version !== grant.session_version ||
      (confirmed && !grant.confirmed_at) ||
      (await this.auth.sessionRevoked(grant.session_id))
    ) {
      throwHttpError(410, '本次授权已失效');
    }
    if (
      grant.resume_id &&
      !(await this.db.resume.count({
        where: {
          id: grant.resume_id,
          user_id: grant.user_id,
          version: grant.expected_version,
          deleted_at: null,
        },
      }))
    ) {
      throwHttpError(409, '原稿已变化，请重新比较');
    }
    return grant;
  }

  async submit(
    user: AuthClaims,
    body: ApiSchemas['AgentSubmit']
  ): Promise<ApiSchemas['AgentRun']> {
    const grant = await this.active(body.consent_id, user, false);
    const input = await this.normalize(user.sub, body.input);
    if (
      commitment(input) !== grant.digest ||
      grant.session_version !== user.version
    ) {
      throwHttpError(409, '授权内容已变化，请重新核对');
    }
    const { count } = await this.db.agentGrant.updateMany({
      where: {
        id: grant.id,
        user_id: user.sub,
        session_id: user.sid,
        revoked_at: null,
        expires_at: { gt: new Date() },
      },
      data: { confirmed_at: grant.confirmed_at ?? new Date() },
    });
    if (!count) {
      throwHttpError(410, '授权已撤回或过期');
    }
    const result = await this.client.submit(grant, input);
    try {
      await this.active(grant.id, user);
      return result;
    } catch (error) {
      await this.revoke(user, grant.id);
      throw error;
    }
  }

  async authorize(header?: string): Promise<void> {
    const token = verifyWorker(header);
    const grant = await this.active(token.runId);
    if (subject(grant.user_id) !== token.subject) {
      throwHttpError(403, '服务授权不匹配');
    }
  }

  async read(user: AuthClaims, id: string): Promise<ApiSchemas['AgentRun']> {
    const grant = await this.active(id, user);
    const result = await this.client.read(grant);
    await this.active(id, user);
    return result;
  }

  async list(user: AuthClaims): Promise<ApiSchemas['AgentRunList']> {
    const rows = await this.db.agentGrant.findMany({
      where: {
        user_id: user.sub,
        session_version: user.version,
        session_id: user.sid,
        confirmed_at: { not: null },
        revoked_at: null,
        expires_at: { gt: new Date() },
      },
      orderBy: { confirmed_at: 'desc' },
    });
    return {
      items: rows.map((row) =>
        parseContractInput('AgentActiveRun', {
          run_id: row.id,
          capability: row.capability,
          expires_at: row.expires_at.toISOString(),
          ...(row.resume_id
            ? {
                resume_id: row.resume_id,
                expected_version: row.expected_version,
                target: row.target,
              }
            : {}),
        })
      ),
    };
  }

  private async clear(grant: AgentGrant): Promise<void> {
    if (grant.confirmed_at) {
      await this.client.revoke(grant);
    }
    await this.db.agentGrant.updateMany({
      where: { id: grant.id },
      data: { cleared_at: new Date() },
    });
  }

  async revoke(user: AuthClaims, id: string): Promise<void> {
    const rows = await this.db.agentGrant.updateManyAndReturn({
      where: { id, user_id: user.sub, session_id: user.sid },
      data: { revoked_at: new Date(), cleared_at: null },
    });
    const grant = rows.at(0);
    if (!grant) {
      throwHttpError(404, '辅助任务不存在');
    }
    // Local read and execution gates close first. Retry remote cleanup independently of the browser.
    await this.clear(grant).catch(() => {
      this.logger.warn('Temporary payload cleanup pending');
    });
  }

  async cleanup(): Promise<void> {
    if (this.cleaning) {
      return;
    }
    this.cleaning = true;
    try {
      const now = new Date();
      await this.db.careerRecord.deleteMany({
        where: { expires_at: { lte: now } },
      });
      await this.db.agentGrant.deleteMany({
        where: { expires_at: { lte: now } },
      });
      const pending = await this.db.agentGrant.findMany({
        where: {
          OR: [{ revoked_at: { not: null } }, { session_id: null }],
          cleared_at: null,
        },
        take: 15,
      });
      await Promise.allSettled(pending.map((grant) => this.clear(grant)));
    } finally {
      this.cleaning = false;
    }
  }
  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.cleanup().catch(() => {
        this.logger.error('Temporary data cleanup failed');
      });
    }, 15000);
    this.timer.unref();
  }
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }
}
