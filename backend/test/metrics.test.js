import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetrics } from '../src/metrics.js';

test('metrics registry exposes default and custom metric names', async () => {
  const metrics = createMetrics();
  metrics.httpRequestsTotal.inc({ method: 'GET', route: '/api/courses', status_code: '200' });
  metrics.httpRequestDurationSeconds.observe({ method: 'GET', route: '/api/courses', status_code: '200' }, 0.02);
  metrics.loginsTotal.inc({ status: 'success' });
  metrics.enrollmentsTotal.inc();

  const text = await metrics.register.metrics();
  for (const name of [
    'http_requests_total',
    'http_request_duration_seconds_bucket',
    'http_request_duration_seconds_sum',
    'http_request_duration_seconds_count',
    'logins_total',
    'enrollments_total',
    'process_cpu_user_seconds_total',
    'nodejs_eventloop_lag_seconds',
  ]) {
    assert.ok(text.includes(name), `expected metric ${name} to be exposed`);
  }
  assert.match(text, /logins_total\{status="success"\} 1/);
  assert.match(text, /enrollments_total 1/);
  assert.match(text, /http_requests_total\{method="GET",route="\/api\/courses",status_code="200"\} 1/);
});
