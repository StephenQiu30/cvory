import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../../common';
import { retentionDays } from '../records.service';

export type Capability = ApiSchemas['BossOffer']['capabilities'][number];
type Mode = ApiSchemas['BossStatus']['mode'];
type ResponseKind =
  'BossBinding' | 'BossPage' | 'BossInspection' | 'BossResult';

// Identity for comparing snapshots, never an authorization token.
export function digest(value: unknown): string {
  return createHash('sha256')
    .update(
      JSON.stringify(value, (_key, item: unknown) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          return Object.fromEntries(
            Object.entries(item).sort(([a], [b]) =>
              a < b ? -1 : a === b ? 0 : 1
            )
          );
        }
        return item;
      })
    )
    .digest('hex');
}

interface Settings {
  mode: Mode;
  url: string;
  secret: string;
  scopes: string[];
  reason: string;
}
function disabled(reason: string): Settings {
  return { mode: 'off', url: '', secret: '', scopes: [], reason };
}
function settings(): Settings {
  const mode = process.env.BOSS_CHANNEL_MODE;
  if (mode !== 'authorized' && mode !== 'sandbox') {
    return disabled(
      '尚未开通 BOSS 求职端授权接口。可使用自备岗位、复制消息和下载附件。'
    );
  }
  if (!retentionDays()) {
    return disabled('未启用求职资料留存，可继续在本页准备。');
  }
  const secret = process.env.BOSS_ADAPTER_TOKEN?.trim() ?? '';
  const scopes = (process.env.BOSS_CHANNEL_SCOPES ?? 'read')
    .split(',')
    .map((s) => s.trim());
  if (secret.length < 32 || !scopes.includes('read')) {
    return disabled('渠道凭据或读取权限未配置。');
  }
  try {
    const url = new URL(process.env.BOSS_ADAPTER_URL ?? '');
    const loopback =
      mode === 'sandbox' &&
      process.env.APP_ENV === 'test' &&
      url.hostname === '127.0.0.1' &&
      url.protocol === 'http:';
    if (
      (url.protocol !== 'https:' && !loopback) ||
      url.username ||
      url.password ||
      url.hash ||
      url.search
    ) {
      return disabled('请核对渠道服务地址。');
    }
    return {
      mode,
      url: url.href.replace(/\/$/u, ''),
      secret,
      scopes,
      reason: '',
    };
  } catch {
    return disabled('尚未设置渠道服务地址。');
  }
}

/** CVory's contract with a separately licensed integration. No public job-board URL or browser session. */
@Injectable()
export class BossAdapter {
  get mode(): Mode {
    return settings().mode;
  }
  get reason(): string {
    return settings().reason;
  }
  get gatewayKey(): string {
    const { mode, url } = settings();
    return mode === 'off' ? '' : digest([mode, url]);
  }
  get background(): boolean {
    const { mode, scopes } = settings();
    return (
      mode !== 'off' &&
      scopes.includes('batch') &&
      !!process.env.KAFKA_BROKERS?.trim()
    );
  }
  enabled(cap: Capability): boolean {
    const s = settings();
    return (
      s.mode !== 'off' &&
      s.scopes.includes(cap) &&
      (cap !== 'batch' || this.background)
    );
  }
  async binding(user: string): Promise<{
    account: string;
    offer: ApiSchemas['BossOffer'];
    gateway: string;
    simulated: boolean;
  }> {
    const gateway = this.gatewayKey;
    const b = await this.call(
      'binding',
      { subject: user },
      'BossBinding',
      gateway
    );
    const capabilities = b.capabilities
      .filter((cap) => this.enabled(cap))
      .sort();
    if (
      gateway !== this.gatewayKey ||
      b.subject !== user ||
      !b.account_id.trim() ||
      !b.label.trim() ||
      !capabilities.includes('read') ||
      Date.parse(b.expires_at) <= Date.now()
    ) {
      throwHttpError(403, '未找到有效的本人渠道授权');
    }
    const { url, mode } = settings();
    // Temporary capability restrictions must still allow verification of an older write.
    // Intersect current capability sets on each call, without expanding the original grant.
    const policy = digest([
      mode,
      url,
      user,
      b.account_id,
      b.label,
      b.policy_version,
    ]);
    return {
      account: b.account_id,
      gateway,
      simulated: mode === 'sandbox',
      offer: { label: b.label, capabilities, expires_at: b.expires_at, policy },
    };
  }
  async call<T extends ResponseKind>(
    path: 'binding' | 'search' | 'inspect' | 'act' | 'verify',
    payload: unknown,
    kind: T,
    gateway: string
  ): Promise<ApiSchemas[T]> {
    const s = settings();
    if (s.mode === 'off') {
      throwHttpError(503, s.reason);
    }
    if (gateway !== this.gatewayKey) {
      throwHttpError(409, '渠道环境已变化，请重新核实授权');
    }
    try {
      const response = await fetch(`${s.url}/v1/boss/${path}`, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          authorization: `Bearer ${s.secret}`,
          'content-type': 'application/json',
          'x-cvory-mode': s.mode,
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify(payload),
      });
      if (!response.ok || !response.body) {
        throw new Error('Channel response error');
      }
      const reader = response.body.getReader();
      const parts: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        length += chunk.value.length;
        if (length > 2 * 1024 * 1024) {
          await reader.cancel();
          throw new Error('Channel response too large');
        }
        parts.push(chunk.value);
      }
      return parseContractInput(
        kind,
        JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown
      );
    } catch {
      // Never log provider data or infer that a timed-out write failed.
      throwHttpError(502, '渠道没有返回可核实的结果，请检查原操作。');
    }
  }
}
