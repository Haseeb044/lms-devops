import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createMetrics } from './metrics.js';
import { createAuth } from './middleware/auth.js';
import { metricsMiddleware } from './middleware/metrics.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { createAuthRouter } from './routes/auth.js';
import { createProfileRouter } from './routes/profile.js';
import { createCoursesRouter } from './routes/courses.js';
import { createLessonsRouter } from './routes/lessons.js';
import { createEnrollmentsRouter } from './routes/enrollments.js';
import { createGradesRouter } from './routes/grades.js';
import { createUsersRouter } from './routes/users.js';
import { createAdminRouter } from './routes/admin.js';
import { createHealthRouter } from './routes/health.js';

function rateLimitHandler(_req, res) {
  res.status(429).json({
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' },
  });
}

export function createApp({ pool, cfg, metrics = createMetrics() }) {
  const app = express();
  app.disable('x-powered-by');
  // Exactly one reverse proxy (nginx) sits in front of the API.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(metricsMiddleware(metrics));

  // Prometheus metrics: scraped in-cluster only. nginx never proxies /metrics.
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', metrics.register.contentType);
    res.end(await metrics.register.metrics());
  });

  app.use('/', createHealthRouter({ pool }));

  const { authenticate, optionalAuth, requireRole } = createAuth({ pool, cfg });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: cfg.loginRateLimitMax,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: rateLimitHandler,
  });
  const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: cfg.registerRateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: rateLimitHandler,
  });

  app.use('/api/auth/register', registerLimiter);
  app.use('/api/auth/login', loginLimiter);

  app.use('/api/auth', createAuthRouter({ pool, cfg, metrics, authenticate }));
  app.use('/api/profile', createProfileRouter({ pool, cfg, authenticate }));
  app.use('/api/courses', createCoursesRouter({ pool, authenticate, optionalAuth, requireRole }));
  app.use('/api', createLessonsRouter({ pool, authenticate, requireRole }));
  app.use('/api', createEnrollmentsRouter({ pool, authenticate, requireRole, metrics }));
  app.use('/api/grades', createGradesRouter({ pool, authenticate, requireRole }));
  app.use('/api/users', createUsersRouter({ pool, cfg, authenticate, requireRole }));
  app.use('/api/admin', createAdminRouter({ pool, authenticate, requireRole }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
