import { randomUUID } from 'node:crypto';
import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../interfaces/auth-user.interface.js';

export const REQUEST_ID_HEADER = 'X-Request-Id';

// A client may send its own id (letters, digits, "-" and "_", up to 64
// characters). Anything else is ignored and a fresh UUID is used instead.
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;

// Swagger UI loads many files; logging each one would hide the real API calls.
const SKIPPED_PREFIXES = ['/api/docs'];

/**
 * Runs before every route handler (and before the guards):
 *  1. gives the request an id and returns it in the X-Request-Id header,
 *  2. when the response is sent, logs one line:
 *     method, path, status, duration, and who called it.
 *
 * Example:
 *   [HTTP] GET /doctors 200 12.4ms - anonymous - id=3f1c...
 *   [HTTP] POST /appointments 409 31.0ms - PATIENT 6a2b... - id=9d0e...
 *
 * Only the path is logged, never the query string, body or headers,
 * so passwords, tokens and search terms do not end up in the logs.
 */
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.get(REQUEST_ID_HEADER);
    const requestId =
      incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();

    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const path = req.originalUrl.split('?')[0];
    if (SKIPPED_PREFIXES.some((prefix) => path.startsWith(prefix))) {
      return next();
    }

    const start = process.hrtime.bigint();

    // "finish" fires once the response has been sent. By then the JWT guard
    // has run, so req.user tells us who made the call.
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1_000_000;
      const user = req.user as AuthUser | undefined;
      const who = user ? `${user.role} ${user.id}` : 'anonymous';
      const line = `${req.method} ${path} ${res.statusCode} ${ms.toFixed(1)}ms - ${who} - id=${requestId}`;

      if (res.statusCode >= 500) this.logger.error(line);
      else if (res.statusCode >= 400) this.logger.warn(line);
      else this.logger.log(line);
    });

    next();
  }
}
