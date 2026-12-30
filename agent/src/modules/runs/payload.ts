import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHmac,
} from 'node:crypto';

function key(): Buffer {
  const value = Buffer.from(process.env.AGENT_PAYLOAD_KEY ?? '', 'hex');
  if (value.length !== 32) {
    throw new Error('Payload key unavailable');
  }
  return value;
}
export function digest(value: unknown): string {
  return createHmac('sha256', key())
    .update(JSON.stringify(value))
    .digest('hex');
}
export function seal(scope: string, value: unknown): Buffer<ArrayBuffer> {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(scope));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}
export function open(scope: string, value: Uint8Array): unknown {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key(),
    value.subarray(0, 12)
  );
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(value.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      decipher.update(value.subarray(28)),
      decipher.final(),
    ]).toString('utf8')
  ) as unknown;
}
