import { HttpException } from '@nestjs/common';

export type HttpErrorDetail = string | Record<string, unknown> | unknown[];

/**
 * Throws a NestJS HttpException with the unified `{ detail }` response envelope.
 */
export function throwHttpError(status: number, detail: HttpErrorDetail): never {
  throw new HttpException({ detail }, status);
}
