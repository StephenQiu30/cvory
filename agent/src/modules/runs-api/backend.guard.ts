import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { BackendScope, type BackendRequest } from './backend.decorator.js';

/** Bind the backend identity to this exact operation, resource and unmodified JSON body. */
@Injectable()
export class BackendGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<BackendRequest>();
    const auth = request.headers.authorization;
    const secret = process.env.AGENT_INTERNAL_SECRET;
    const operation: unknown = this.reflector.get(
      BackendScope,
      context.getHandler()
    );
    if (
      typeof operation !== 'string' ||
      !secret ||
      secret.length < 32 ||
      !auth?.startsWith('Bearer ')
    ) {
      throw new UnauthorizedException();
    }
    const scope = request.params.id
      ? `${operation}/${request.params.id}`
      : operation;
    try {
      const token = jwt.verify(auth.slice(7), secret, {
        algorithms: ['HS256'],
        issuer: 'cvory-backend',
        audience: 'cvory-agent',
        maxAge: 30,
      });
      if (
        typeof token !== 'string' &&
        typeof token.exp === 'number' &&
        typeof token.sub === 'string' &&
        token.sub &&
        token.scope === scope &&
        token.digest ===
          createHash('sha256')
            .update(JSON.stringify(request.body ?? null))
            .digest('hex')
      ) {
        request.agentSubject = token.sub;
        return true;
      }
    } catch {
      throw new UnauthorizedException();
    }
    throw new UnauthorizedException();
  }
}
