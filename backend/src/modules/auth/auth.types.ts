import type { Request } from 'express';

export type TokenType = 'access' | 'refresh';

export interface AuthClaims {
  sub: string;
  email: string;
  jti: string;
  exp: number;
  type: TokenType;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthClaims;
}
