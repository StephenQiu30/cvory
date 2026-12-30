import { Injectable } from '@nestjs/common';
import {
  createAgentSession,
  DefaultResourceLoader,
  ModelRuntime,
  SessionManager,
  SettingsManager,
} from '@earendil-works/pi-coding-agent';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_OUTPUT, type ModelConfig } from '../../config/model.config.js';
import {
  type CareerInput,
  systemInstructions,
  userMaterial,
  responseSchema,
} from '../resume/index.js';

export interface Completion {
  text: string;
  inputTokens: number;
  outputTokens: number;
  complete: boolean;
  requestId?: string;
}

/** Pi owns the complete inference lifecycle. No credentials or history inherited from a developer session. */
@Injectable()
export class PiService {
  async generate(
    input: CareerInput,
    config: ModelConfig,
    signal: AbortSignal
  ): Promise<Completion> {
    signal.throwIfAborted();
    const key = config.ollama
      ? 'ollama'
      : (process.env.AGENT_MODEL_API_KEY?.trim() ??
        (config.local ? 'local' : ''));
    if (!key) {
      throw new Error('Missing provider key');
    }
    const cwd = await mkdtemp(join(tmpdir(), 'cvory-pi-'));
    try {
      const modelRuntime = await ModelRuntime.create({
        authPath: join(cwd, 'auth.json'),
        modelsPath: null,
        modelsStorePath: join(cwd, 'models'),
        allowModelNetwork: false,
        refreshOnCreate: false,
      });
      try {
        const id = config.policy.model;
        modelRuntime.registerProvider('cvory', {
          baseUrl: config.baseUrl,
          api: 'openai-completions',
          apiKey: 'AGENT_MODEL_API_KEY',
          models: [
            {
              id,
              name: id,
              reasoning: false,
              input: ['text'],
              contextWindow: config.contextWindow,
              maxTokens: MAX_OUTPUT,
              cost: {
                input: config.input / 1000,
                output: config.output / 1000,
                cacheRead: config.input / 1000,
                cacheWrite: config.input / 1000,
              },
              compat: {
                supportsDeveloperRole: false,
                supportsStore: false,
                maxTokensField: 'max_tokens',
                supportsUsageInStreaming: true,
              },
            },
          ],
        });
        await modelRuntime.setRuntimeApiKey('cvory', key);
        const model = modelRuntime.getModel('cvory', id);
        if (!model) {
          throw new Error('Model unavailable');
        }
        const settingsManager = SettingsManager.inMemory({
          retry: { enabled: false, maxRetries: 0, provider: { maxRetries: 0 } },
          cacheWarming: 'off',
          compaction: { enabled: false },
        });
        const resourceLoader = new DefaultResourceLoader({
          cwd,
          agentDir: cwd,
          settingsManager,
          noContextFiles: true,
          noExtensions: true,
          noSkills: true,
          noPromptTemplates: true,
          noThemes: true,
          systemPrompt: systemInstructions(input),
          extensionFactories: [
            (pi) => {
              pi.on('turn_end', ({ message }, ctx) => {
                // No tool permission on a single consent. A spurious tool call must not start another turn.
                if (
                  message.role === 'assistant' &&
                  message.content.some((part) => part.type === 'toolCall')
                )
                  ctx.abort();
              });
              pi.on('before_provider_request', ({ payload }) => ({
                ...(typeof payload === 'object' && payload !== null
                  ? payload
                  : {}),
                max_tokens: MAX_OUTPUT,
                ...(config.ollama
                  ? { reasoning_effort: 'none', temperature: 0 }
                  : {}),
                response_format: {
                  type: 'json_schema',
                  json_schema: {
                    name: 'career',
                    strict: true,
                    schema: responseSchema(input),
                  },
                },
              }));
            },
          ],
        });
        await resourceLoader.reload();
        const { session } = await createAgentSession({
          cwd,
          agentDir: cwd,
          resourceLoader,
          settingsManager,
          modelRuntime,
          model,
          sessionManager: SessionManager.inMemory(cwd),
          tools: [],
          thinkingLevel: 'off',
        });
        const abort = (): void => {
          void session.abort().catch(() => undefined);
        };
        try {
          await session.bindExtensions({});
          signal.throwIfAborted();
          signal.addEventListener('abort', abort, { once: true });
          await session.prompt(userMaterial(input), {
            expandPromptTemplates: false,
            source: 'rpc',
          });
          signal.throwIfAborted();
          const last = session.messages.at(-1);
          if (
            last?.role !== 'assistant' ||
            last.stopReason === 'error' ||
            last.stopReason === 'aborted'
          ) {
            throw new Error('Provider unavailable');
          }
          return {
            text: session.getLastAssistantText() ?? '',
            complete: last.stopReason === 'stop',
            inputTokens:
              last.usage.input + last.usage.cacheRead + last.usage.cacheWrite,
            outputTokens: last.usage.output,
            requestId: last.responseId,
          };
        } finally {
          signal.removeEventListener('abort', abort);
          session.dispose();
        }
      } finally {
        await modelRuntime.dispose();
      }
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
}
