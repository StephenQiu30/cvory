import { Type } from 'typebox';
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
  briefTool,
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
    signal: AbortSignal,
    reauthorize?: () => Promise<boolean>
  ): Promise<Completion> {
    signal.throwIfAborted();
    const tailoring = input.capability === 'tailor';
    if (tailoring && (!config.policy.local_writing || !reauthorize)) {
      throw new Error('The read-only writing tool requires local consent');
    }
    const brief = { requested: false, read: false };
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
              if (tailoring) {
                pi.registerTool({
                  name: briefTool,
                  label: '本次共写材料',
                  description:
                    '只读本次已确认的简历原句、本人补充和招聘要求。无参数，只调用一次。',
                  parameters: Type.Object({}, { additionalProperties: false }),
                  async execute(_id, _args, toolSignal) {
                    if (brief.requested) {
                      throw new Error('Brief already requested');
                    }
                    // Pi can execute tool calls from the same response concurrently.
                    brief.requested = true;
                    if (!(await reauthorize?.())) {
                      throw new Error('Brief unavailable');
                    }
                    signal.throwIfAborted();
                    toolSignal?.throwIfAborted();
                    brief.read = true;
                    return {
                      content: [{ type: 'text', text: userMaterial(input) }],
                      details: {},
                    };
                  },
                });
              }
              pi.on('turn_end', ({ message, toolResults, turnIndex }, ctx) => {
                if (message.role !== 'assistant') {
                  return;
                }
                const calls = message.content.filter(
                  (part) => part.type === 'toolCall'
                );
                if (
                  calls.length &&
                  (!tailoring ||
                    turnIndex !== 0 ||
                    !brief.read ||
                    calls.length !== 1 ||
                    calls[0].name !== briefTool ||
                    toolResults.length !== 1 ||
                    toolResults[0].isError)
                ) {
                  ctx.abort();
                }
              });
              pi.on('before_provider_request', ({ payload }) => {
                const request = {
                  ...(typeof payload === 'object' && payload !== null
                    ? payload
                    : {}),
                  ...(config.ollama
                    ? { reasoning_effort: 'none', temperature: 0 }
                    : {}),
                };
                // Pi drives tool execution and the next turn. No independent retry loop.
                if (tailoring && !brief.read) {
                  return {
                    ...request,
                    max_tokens: 128,
                    tool_choice: 'required',
                  };
                }
                return {
                  ...request,
                  ...(tailoring
                    ? { tools: undefined, tool_choice: undefined }
                    : {}),
                  max_tokens: MAX_OUTPUT,
                  response_format: {
                    type: 'json_schema',
                    json_schema: {
                      name: 'career',
                      strict: true,
                      schema: responseSchema(input),
                    },
                  },
                };
              });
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
          tools: tailoring ? [briefTool] : [],
          thinkingLevel: 'off',
        });
        const abort = (): void => {
          void session.abort().catch(() => undefined);
        };
        try {
          await session.bindExtensions({});
          signal.throwIfAborted();
          signal.addEventListener('abort', abort, { once: true });
          await session.prompt(
            tailoring
              ? '请调用 read_writing_brief 读取本次已确认材料，再完成岗位共写。'
              : userMaterial(input),
            {
              expandPromptTemplates: false,
              source: 'rpc',
            }
          );
          signal.throwIfAborted();
          const last = session.messages.at(-1);
          if (
            last?.role !== 'assistant' ||
            last.stopReason === 'error' ||
            last.stopReason === 'aborted'
          ) {
            throw new Error('Provider unavailable');
          }
          const turns = session.messages.filter((m) => m.role === 'assistant');
          return {
            text: session.getLastAssistantText() ?? '',
            complete:
              last.stopReason === 'stop' &&
              (tailoring
                ? brief.read && turns.length === 2
                : turns.length === 1),
            inputTokens: turns.reduce(
              (total, { usage }) =>
                total + usage.input + usage.cacheRead + usage.cacheWrite,
              0
            ),
            outputTokens: turns.reduce(
              (total, { usage }) => total + usage.output,
              0
            ),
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
