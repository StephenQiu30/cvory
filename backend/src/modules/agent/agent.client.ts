import { Injectable } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { createHash, createHmac } from 'node:crypto';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../common';
import type { AgentGrant } from '../../generated/prisma/client';

function secret(): string {
  const value = process.env.AGENT_INTERNAL_SECRET;
  if (!value || value.length < 32) {
    throwHttpError(503, '辅助服务尚未启用，仍可手动准备材料');
  }
  return value;
}
export function commitment(value: unknown): string {
  return createHmac('sha256', secret())
    .update(JSON.stringify(value))
    .digest('hex');
}
export function subject(userId: string): string {
  return commitment(['subject', userId]);
}

export function verifyWorker(header?: string): {
  runId: string;
  subject: string;
} {
  if (!header?.startsWith('Bearer ')) {
    throwHttpError(401, '缺少服务凭证');
  }
  try {
    const token = jwt.verify(header.slice(7), secret(), {
      algorithms: ['HS256'],
      issuer: 'cvory-agent',
      audience: 'cvory-backend',
      maxAge: 30,
    });
    if (
      typeof token !== 'string' &&
      typeof token.sub === 'string' &&
      typeof token.run_id === 'string' &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(token.run_id)
    ) {
      return { runId: token.run_id, subject: token.sub };
    }
  } catch {
    throwHttpError(401, '服务凭证无效');
  }
  throwHttpError(401, '服务凭证无效');
}

@Injectable()
export class AgentClient {
  private async call(
    userId: string,
    scope: string,
    path: string,
    method: string,
    body?: unknown
  ): Promise<unknown> {
    const endpoint = process.env.AGENT_SERVICE_URL;
    if (!endpoint) {
      throwHttpError(503, '辅助服务尚未启用，仍可手动准备材料');
    }
    const json = JSON.stringify(body ?? null);
    const token = jwt.sign(
      { scope, digest: createHash('sha256').update(json).digest('hex') },
      secret(),
      {
        algorithm: 'HS256',
        issuer: 'cvory-backend',
        audience: 'cvory-agent',
        subject: subject(userId),
        expiresIn: 20,
      }
    );
    let response: Response;
    try {
      response = await fetch(new URL(`/internal/v1/${path}`, endpoint), {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? json : undefined,
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      });
    } catch {
      throwHttpError(503, '辅助服务暂时无法连接，请查看任务状态');
    }
    if (response.status === 204) {
      return;
    }
    if (response.status === 422) {
      throwHttpError(422, '选段超出模型容量，请精简文字后重试');
    }
    if (response.status === 429) {
      throwHttpError(429, '今日辅助次数或额度已用完');
    }
    if (response.status === 409) {
      throwHttpError(409, '辅助设置或请求已变化，请重新预览');
    }
    if (response.status === 410 || response.status === 404) {
      throwHttpError(response.status, '任务不存在或已过期');
    }
    if (!response.ok) {
      throwHttpError(503, '辅助服务暂不可用，仍可手动准备材料');
    }
    try {
      return (await response.json()) as unknown;
    } catch {
      throwHttpError(502, '辅助结果不可用');
    }
  }

  async policy(userId: string): Promise<ApiSchemas['AgentPolicy']> {
    return parseContractInput(
      'AgentPolicy',
      await this.call(userId, 'policy', 'policy', 'GET')
    );
  }

  async submit(
    grant: AgentGrant,
    input: ApiSchemas['AgentInput']
  ): Promise<ApiSchemas['AgentRun']> {
    const value = await this.call(grant.user_id, 'submit', 'runs', 'POST', {
      run_id: grant.id,
      resume_id: grant.resume_id ?? '',
      expected_version: grant.expected_version,
      target: grant.target,
      policy_revision: grant.policy_revision,
      expires_at: grant.expires_at.toISOString(),
      input: {
        capability: input.capability,
        model: input.model,
        source: input.source,
        supplement: input.supplement,
        context: input.context,
      },
    });
    return this.result(grant, value);
  }

  async read(grant: AgentGrant): Promise<ApiSchemas['AgentRun']> {
    return this.result(
      grant,
      await this.call(
        grant.user_id,
        `read/${grant.id}`,
        `runs/${grant.id}`,
        'GET'
      )
    );
  }

  private result(grant: AgentGrant, value: unknown): ApiSchemas['AgentRun'] {
    const result = parseContractInput('AgentRun', value);
    if (
      result.run_id !== grant.id ||
      result.expires_at !== grant.expires_at.toISOString() ||
      (result.candidate &&
        (result.status !== 'succeeded' ||
          Boolean(result.candidate.assessment) !==
            ['match', 'tailor'].includes(grant.capability) ||
          Boolean(result.candidate.greeting) !==
            (grant.capability === 'tailor') ||
          Boolean(result.candidate.interview_question) !==
            (grant.capability === 'tailor') ||
          Boolean(result.candidate.action) !==
            (grant.capability === 'navigate')))
    ) {
      throwHttpError(502, '任务信息不一致');
    }
    return result;
  }

  async revoke(grant: AgentGrant): Promise<void> {
    await this.call(
      grant.user_id,
      `revoke/${grant.id}`,
      `runs/${grant.id}`,
      'DELETE'
    );
  }
}
