import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { createTestContext, startTestServer } from './helpers/testServer.js';

async function withServer(fn, overrides) {
  const ctx = createTestContext(overrides);
  const server = await startTestServer(ctx.app);
  try {
    await fn({ ...ctx, ...server });
  } finally {
    await server.close();
  }
}

test('register always creates a STUDENT and rejects client supplied roles', async () => {
  await withServer(async ({ request, pool }) => {
    const ok = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'New Student', email: 'New.Student@Example.com', password: 'Password123' },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.user.role, 'student');
    assert.equal(ok.body.user.email, 'new.student@example.com');
    assert.ok(ok.body.token);

    const decoded = jwt.decode(ok.body.token);
    assert.equal(decoded.exp - decoded.iat, 7200, 'JWT must expire after 2 hours');
    assert.equal(decoded.role, 'student');

    const roleAttempt = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Sneaky Admin', email: 'sneaky@example.com', password: 'Password123', role: 'admin' },
    });
    assert.equal(roleAttempt.status, 400);
    assert.equal(roleAttempt.body.error.code, 'VALIDATION_ERROR');
    assert.equal(pool.db.users.some((u) => u.email === 'sneaky@example.com'), false);
  });
});

test('register rejects duplicate emails case-insensitively', async () => {
  await withServer(async ({ request }) => {
    const first = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'First User', email: 'dup@example.com', password: 'Password123' },
    });
    assert.equal(first.status, 201);
    const second = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Second User', email: 'DUP@example.com', password: 'Password123' },
    });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'EMAIL_TAKEN');
  });
});

test('register rejects invalid payloads and invalid JSON', async () => {
  await withServer(async ({ request }) => {
    const bad = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'X', email: 'bad', password: '123' },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(bad.body.error.details));

    const malformed = await request('/api/auth/register', { method: 'POST', rawBody: '{"name": ' });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, 'INVALID_JSON');
  });
});

test('login succeeds with valid credentials, fails with bad ones, and records metrics', async () => {
  await withServer(async ({ request, metrics, pool }) => {
    await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Login User', email: 'login@example.com', password: 'Password123' },
    });
    const ok = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'LOGIN@example.com', password: 'Password123' },
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
    assert.equal(ok.body.user.password_hash, undefined);

    const bad = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'login@example.com', password: 'WrongPassword1' },
    });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');

    const unknown = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'nobody@example.com', password: 'WrongPassword1' },
    });
    assert.equal(unknown.status, 401);

    const text = await metrics.register.metrics();
    assert.match(text, /logins_total\{status="success"\} 1/);
    assert.match(text, /logins_total\{status="failure"\} 2/);

    // A deactivated account cannot log in
    const deactivated = pool.addUser({
      name: 'Inactive User',
      email: 'inactive@example.com',
      password_hash: bcrypt.hashSync('Password123', 4),
      is_active: false,
    });
    assert.ok(deactivated.is_active === false);
    const rejected = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'inactive@example.com', password: 'Password123' },
    });
    assert.equal(rejected.status, 401);
  });
});

test('protected routes require a valid, unexpired token for an active user', async () => {
  await withServer(async ({ request, pool, cfg }) => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Me User', email: 'me@example.com', password: 'Password123' },
    });
    const token = reg.body.token;

    const noToken = await request('/api/auth/me');
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.error.code, 'UNAUTHENTICATED');

    const garbage = await request('/api/auth/me', { token: 'not-a-real-token' });
    assert.equal(garbage.status, 401);

    const expired = jwt.sign({ sub: reg.body.user.id, role: 'student' }, cfg.jwtSecret, { expiresIn: '-10s' });
    const expiredRes = await request('/api/auth/me', { token: expired });
    assert.equal(expiredRes.status, 401);

    const me = await request('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'me@example.com');
    assert.equal(me.body.user.password_hash, undefined);

    // Deactivating the user invalidates existing tokens
    const user = pool.db.users.find((u) => u.email === 'me@example.com');
    user.is_active = false;
    const afterDeactivate = await request('/api/auth/me', { token });
    assert.equal(afterDeactivate.status, 401);
  });
});

test('role-based middleware blocks students from teacher and admin endpoints', async () => {
  await withServer(async ({ request, pool }) => {
    const student = pool.addUser({ name: 'Stu', email: 'stu@example.com', password_hash: bcrypt.hashSync('Password123', 4), role: 'student' });
    const teacher = pool.addUser({ name: 'Tea', email: 'tea@example.com', password_hash: bcrypt.hashSync('Password123', 4), role: 'teacher' });
    const login = async (email) =>
      (await request('/api/auth/login', { method: 'POST', body: { email, password: 'Password123' } })).body.token;
    const studentToken = await login('stu@example.com');
    const teacherToken = await login('tea@example.com');
    assert.ok(student.id && teacher.id);

    const createCourse = await request('/api/courses', {
      method: 'POST',
      token: studentToken,
      body: { title: 'Student Course', description: 'Students must not create courses', category: 'Test', level: 'Beginner' },
    });
    assert.equal(createCourse.status, 403);
    assert.equal(createCourse.body.error.code, 'FORBIDDEN');

    const adminStats = await request('/api/admin/stats', { token: studentToken });
    assert.equal(adminStats.status, 403);
    const adminStatsTeacher = await request('/api/admin/stats', { token: teacherToken });
    assert.equal(adminStatsTeacher.status, 403);
    const users = await request('/api/users', { token: studentToken });
    assert.equal(users.status, 403);
  });
});

test('health, readiness, metrics and unknown routes behave as expected', async () => {
  await withServer(async ({ request, metrics }) => {
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    const ready = await request('/health/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.db, 'up');

    metrics.enrollmentsTotal.inc();
    const metricsRes = await request('/metrics');
    assert.equal(metricsRes.status, 200);
    assert.match(metricsRes.text, /enrollments_total 1/);
    assert.match(metricsRes.text, /http_requests_total\{method="GET",route="\/health",status_code="200"\}/);

    const missing = await request('/api/does-not-exist');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
  });
});
