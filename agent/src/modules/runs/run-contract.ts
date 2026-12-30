import { z } from 'zod';
import { careerInput } from '../resume/index.js';

export const submission = z.strictObject({
  run_id: z.uuid(),
  resume_id: z.string().max(36),
  expected_version: z.number().int().min(0).max(2147483647),
  target: z.string().max(200),
  policy_revision: z.string().length(64),
  expires_at: z.iso.datetime(),
  input: careerInput,
});
export type Submission = z.infer<typeof submission>;
export interface RunResult {
  run_id: string;
  status: string;
  last_seq: number;
  expires_at: string;
  error_code?: string;
  candidate?: unknown;
}
