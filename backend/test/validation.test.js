import test from 'node:test';
import assert from 'node:assert/strict';
import {
  courseSchema,
  createUserSchema,
  gradeSchema,
  lessonSchema,
  loginSchema,
  passwordChangeSchema,
  registerSchema,
} from '../src/validation.js';
import { assertConfig, loadConfig } from '../src/config.js';

test('registerSchema lowercases email and accepts valid input', () => {
  const parsed = registerSchema.parse({ name: '  Ada Lovelace ', email: '  ADA@Example.COM ', password: 'Secret123' });
  assert.equal(parsed.name, 'Ada Lovelace');
  assert.equal(parsed.email, 'ada@example.com');
});

test('registerSchema rejects a client supplied role', () => {
  assert.throws(() => registerSchema.parse({ name: 'Eve', email: 'eve@example.com', password: 'Secret123', role: 'admin' }));
});

test('registerSchema rejects weak passwords and invalid emails', () => {
  assert.throws(() => registerSchema.parse({ name: 'Eve', email: 'not-an-email', password: 'Secret123' }));
  assert.throws(() => registerSchema.parse({ name: 'Eve', email: 'eve@example.com', password: 'short1' }));
  assert.throws(() => registerSchema.parse({ name: 'Eve', email: 'eve@example.com', password: 'allletters' }));
  assert.throws(() => registerSchema.parse({ name: 'E', email: 'eve@example.com', password: 'Secret123' }));
});

test('loginSchema requires both fields', () => {
  assert.throws(() => loginSchema.parse({ email: 'a@b.com' }));
  assert.equal(loginSchema.parse({ email: 'A@B.com', password: 'x' }).email, 'a@b.com');
});

test('courseSchema applies defaults and validates level', () => {
  const parsed = courseSchema.parse({ title: 'Intro to Testing', description: 'A course about automated testing' });
  assert.equal(parsed.category, 'General');
  assert.equal(parsed.level, 'Beginner');
  assert.throws(() => courseSchema.parse({ title: 'Intro to Testing', description: 'A course about testing', level: 'Guru' }));
  assert.throws(() => courseSchema.parse({ title: 'Hi', description: 'A course about testing' }));
});

test('lessonSchema coerces duration and rejects invalid values', () => {
  const parsed = lessonSchema.parse({ title: 'Lesson 1', content: 'Body', durationMinutes: '25' });
  assert.equal(parsed.durationMinutes, 25);
  assert.throws(() => lessonSchema.parse({ title: 'Lesson 1', content: 'Body', durationMinutes: 0 }));
  assert.throws(() => lessonSchema.parse({ title: 'Lesson 1', content: '' }));
});

test('gradeSchema bounds scores between 0 and 100', () => {
  assert.equal(gradeSchema.parse({ score: '87.5' }).score, 87.5);
  assert.throws(() => gradeSchema.parse({ score: 101 }));
  assert.throws(() => gradeSchema.parse({ score: -1 }));
});

test('createUserSchema defaults role to teacher and validates enum', () => {
  const parsed = createUserSchema.parse({ name: 'New Teacher', email: 'T@Example.com', password: 'Secret123' });
  assert.equal(parsed.role, 'teacher');
  assert.throws(() => createUserSchema.parse({ name: 'New Teacher', email: 't@example.com', password: 'Secret123', role: 'superuser' }));
});

test('passwordChangeSchema requires a strong new password', () => {
  assert.throws(() => passwordChangeSchema.parse({ currentPassword: 'old', newPassword: 'weak' }));
  assert.ok(passwordChangeSchema.parse({ currentPassword: 'old', newPassword: 'NewSecret123' }));
});

test('assertConfig enforces JWT secret and 2h expiry', () => {
  const good = loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'a-very-long-secret-value', JWT_EXPIRES_IN: '2h' });
  assert.equal(assertConfig(good), good);
  assert.throws(() => assertConfig({ ...good, jwtSecret: 'short' }));
  assert.throws(() => assertConfig({ ...good, databaseUrl: '' }));
  assert.throws(() => assertConfig({ ...good, jwtExpiresIn: '24h' }));
});
