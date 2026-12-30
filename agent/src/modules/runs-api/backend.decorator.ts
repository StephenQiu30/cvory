import { createParamDecorator, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

export interface BackendRequest extends FastifyRequest<{
  Params: { id?: string };
}> {
  agentSubject?: string;
}

export const BackendScope = Reflector.createDecorator<
  'policy' | 'submit' | 'read' | 'revoke'
>();
export const AgentSubject = createParamDecorator(
  (_data: unknown, context): string => {
    const { agentSubject } = context
      .switchToHttp()
      .getRequest<BackendRequest>();
    if (!agentSubject) {
      throw new UnauthorizedException();
    }
    return agentSubject;
  }
);
