// Adds the id set by RequestLoggerMiddleware to Express's Request type,
// so `req.requestId` is typed everywhere.
import 'express';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
  }
}
