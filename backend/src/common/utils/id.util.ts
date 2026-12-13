import { randomUUID } from 'node:crypto';

/**
 * Generates a 32-character lowercase hexadecimal identifier without hyphens.
 */
export function generateId(): string {
  return randomUUID().replaceAll('-', '');
}
