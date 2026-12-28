import { Logger } from '@nestjs/common';
import type { RequestHandler } from 'express';
import type { ApiSchemas } from '../../common';
import type { PrismaService } from '../../core';
import type { AuthenticatedRequest } from '../auth';

interface EventDescription {
  category: ApiSchemas['PlatformLog']['category'];
  action: string;
  target?: string;
}

const activities: Record<string, string> = {
  'POST /api/resumes': 'create_resume',
  'POST /api/resumes/claim': 'claim_resume',
  'POST /api/resumes/:id/duplicate': 'duplicate_resume',
  'DELETE /api/resumes/:id': 'delete_resume',
  'POST /api/resumes/import': 'import',
  'POST /api/uploads/avatar': 'avatar',
  'GET /api/resumes/:id/export/json': 'backup',
};

// Read only the route template registered by Nest, never URLs, tokens or request/response bodies.
function describe(
  endpoint: string,
  status: number,
  request: AuthenticatedRequest
): EventDescription | undefined {
  const failed = status >= 400;
  if (endpoint === 'POST /api/auth/logout') {
    return { category: 'auth', action: 'logout' };
  }
  if (
    failed &&
    (endpoint.startsWith('POST /api/auth/oauth/') ||
      endpoint.startsWith('POST /api/auth/password/'))
  ) {
    return { category: 'auth', action: 'login' };
  }
  if (failed && endpoint === 'POST /api/auth/refresh') {
    return { category: 'auth', action: 'refresh' };
  }
  if (status === 401 || status === 403) {
    return { category: 'auth', action: 'access_denied' };
  }
  if (
    endpoint === 'POST /api/export/:format' ||
    endpoint === 'POST /api/resumes/:id/export/:format'
  ) {
    const format = request.params.format;
    return {
      category: 'business',
      action: 'export',
      target:
        format === 'pdf' || format === 'docx' || format === 'png'
          ? format
          : undefined,
    };
  }
  if (endpoint === 'PATCH /api/resumes/:id/share') {
    return { category: 'business', action: 'share' };
  }
  const action = activities[endpoint];
  if (action) {
    return { category: 'business', action };
  }
  if (failed) {
    return { category: 'system', action: 'request_failed' };
  }
  // Login and admin writes are recorded in their own transaction.
  return undefined;
}

export function requestLog(db: PrismaService): RequestHandler {
  const logger = new Logger('RequestLog');
  return (request: AuthenticatedRequest, response, next): void => {
    if (request.path.startsWith('/api/admin/')) {
      response.setHeader('Cache-Control', 'private, no-store');
    }
    const start = performance.now();
    response.once('finish', () => {
      const route: unknown = request.route;
      if (
        !route ||
        typeof route !== 'object' ||
        !('path' in route) ||
        typeof route.path !== 'string' ||
        !route.path.startsWith('/api/')
      ) {
        return;
      }
      const endpoint = `${request.method} ${route.path}`;
      const status = response.statusCode;
      const event = describe(endpoint, status, request);
      if (!event) {
        return;
      }
      const duration = Math.round(performance.now() - start);
      // Observability failures must not turn a successful business response into a failed request.
      void db.adminEvent
        .create({
          data: {
            category: event.category,
            action: event.action,
            status,
            actor: request.user?.email ?? 'guest',
            target: event.target ?? '',
            endpoint,
            duration_ms: duration,
          },
        })
        .catch(() => {
          logger.warn('Request log write failed');
        });
    });
    next();
  };
}
