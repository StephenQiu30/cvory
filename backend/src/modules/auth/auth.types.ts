import type { Request } from 'express';

export type TokenType = 'access' | 'refresh';

export interface AuthClaims {
  sub: string;
  role: 'user' | 'admin';
  provider: 'github' | 'google' | 'password';
  version: number;
  email: string;
  display_name?: string;
  avatar_url?: string;
  sid: string;
  jti: string;
  exp: number;
  type: TokenType;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthClaims;
}
