import { createApp } from '../../src/app.js';
import { createMetrics } from '../../src/metrics.js';
import { createFakePool } from './fakePool.js';

export const testConfig = {
  nodeEnv: 'test',
  port: 0,
  databaseUrl: 'postgres://fake:fake@localhost:5432/fake',
  jwtSecret: 'unit-test-secret-that-is-long-enough',
  jwtExpiresIn: '2h',
  bcryptRounds: 4,
  loginRateLimitMax: 10000,
  registerRateLimitMax: 10000,
};

export function createTestContext(overrides = {}) {
  const pool = createFakePool();
  const metrics = createMetrics();
  const cfg = { ...testConfig, ...overrides };
  const app = createApp({ pool, cfg, metrics });
  return { pool, metrics, cfg, app };
}

export async function startTestServer(app) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(path, { method = 'GET', token, body, rawBody, headers = {} } = {}) {
    const finalHeaders = { Accept: 'application/json', ...headers };
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
    let payload;
    if (rawBody !== undefined) {
      finalHeaders['Content-Type'] = 'application/json';
      payload = rawBody;
    } else if (body !== undefined) {
      finalHeaders['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers: finalHeaders, body: payload });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, body: json, text, headers: res.headers };
  }

  return {
    baseUrl,
    request,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
