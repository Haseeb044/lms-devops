import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/**
 * Creates an isolated prom-client registry with default Node.js metrics plus
 * LearnHub's custom business and HTTP metrics.
 */
export function createMetrics() {
  const register = new Registry();
  collectDefaultMetrics({ register });

  const httpRequestsTotal = new Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests handled by the LearnHub API',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
  });

  const httpRequestDurationSeconds = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
  });

  const loginsTotal = new Counter({
    name: 'logins_total',
    help: 'Login attempts by result status',
    labelNames: ['status'],
    registers: [register],
  });

  const enrollmentsTotal = new Counter({
    name: 'enrollments_total',
    help: 'Total number of successful student course enrollments',
    registers: [register],
  });

  return { register, httpRequestsTotal, httpRequestDurationSeconds, loginsTotal, enrollmentsTotal };
}
