import { createHash } from 'node:crypto';
import { z } from 'zod';

export const MAX_OUTPUT = 1024;
export const CONTEXT_WINDOW = 16384;
export const MAX_AGE_SECONDS = 900;
export const PROMPT_VERSION = 'career-12';
const price = z
  .string()
  .regex(/^\d+$/)
  .pipe(z.coerce.number<string>().int().nonnegative().max(100000000));
const modelId = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[\w./:-]+$/);
const config = z.object({
  AGENT_MODEL: modelId,
  AGENT_ALTERNATE_MODELS: z
    .string()
    .default('')
    .transform((value) => (value.trim() ? value.split(',') : []))
    .pipe(z.array(modelId)),
  AGENT_MODEL_BASE_URL: z.url(),
  AGENT_CONTEXT_WINDOW: z.coerce
    .number()
    .int()
    .min(3072)
    .max(131072)
    .optional(),
  AGENT_INPUT_MICROS_PER_K: price,
  AGENT_OUTPUT_MICROS_PER_K: price,
  AGENT_DAILY_LIMIT_MICROS: price,
  AGENT_DAILY_RUNS: z.coerce.number().int().min(1).max(1000).default(30),
  AGENT_PAYLOAD_KEY: z.string().regex(/^[a-f\d]{64}$/i),
  AGENT_INTERNAL_SECRET: z.string().min(32),
});

/** USD micro-units per thousand tokens. Only explicitly configured endpoints are eligible. */
export function modelConfig(): ModelConfig | null {
  if (process.env.AGENT_ENABLED !== 'true') {
    return null;
  }
  const parsed = config.safeParse(process.env);
  if (!parsed.success) {
    return null;
  }
  const env = parsed.data;
  const url = new URL(env.AGENT_MODEL_BASE_URL);
  const local = [
    '127.0.0.1',
    'localhost',
    '[::1]',
    'host.docker.internal',
  ].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return null;
  }
  const ollama = local && url.port === '11434';
  const contextWindow =
    env.AGENT_CONTEXT_WINDOW ?? (ollama ? 4096 : CONTEXT_WINDOW);
  const input = env.AGENT_INPUT_MICROS_PER_K;
  const output = env.AGENT_OUTPUT_MICROS_PER_K;
  const reserve = Math.ceil(
    (contextWindow * input + MAX_OUTPUT * output) / 1000
  );
  if ((!local && !reserve) || reserve > env.AGENT_DAILY_LIMIT_MICROS) {
    return null;
  }
  const models = [...new Set([env.AGENT_MODEL, ...env.AGENT_ALTERNATE_MODELS])];
  const policy = {
    ...(models.length > 1 ? { models } : {}),
    model: env.AGENT_MODEL,
    local_writing: local && reserve === 0,
    recipient: url.origin,
    max_cost_micros: reserve,
    // Conservative UTF-8 bound for the user JSON plus space for instructions and chat framing.
    max_input_bytes: contextWindow - MAX_OUTPUT - 1024,
    retention_seconds: MAX_AGE_SECONDS,
  };
  const revision = createHash('sha256')
    .update(
      JSON.stringify([
        PROMPT_VERSION,
        policy,
        url.href,
        input,
        output,
        env.AGENT_DAILY_LIMIT_MICROS,
        env.AGENT_DAILY_RUNS,
      ])
    )
    .digest('hex');
  return {
    baseUrl: url.href.replace(/\/$/, ''),
    local,
    ollama,
    contextWindow,
    input,
    output,
    dailyLimit: env.AGENT_DAILY_LIMIT_MICROS,
    dailyRuns: env.AGENT_DAILY_RUNS,
    policy: { ...policy, revision },
  };
}
/** Only the model id may vary within one price and endpoint policy. */
export function selectModel(
  config: ModelConfig,
  model?: string
): ModelConfig | null {
  if (model === undefined || model === config.policy.model) {
    return config;
  }
  if (!config.policy.models?.includes(model)) {
    return null;
  }
  return { ...config, policy: { ...config.policy, model } };
}

export interface ModelConfig {
  baseUrl: string;
  local: boolean;
  ollama: boolean;
  contextWindow: number;
  input: number;
  output: number;
  dailyLimit: number;
  dailyRuns: number;
  policy: {
    model: string;
    models?: string[];
    local_writing: boolean;
    recipient: string;
    max_cost_micros: number;
    max_input_bytes: number;
    retention_seconds: number;
    revision: string;
  };
}
