import { describe, expect, it } from 'vitest';
import { formatDate, formatScore, progressPercent, roleHome, validateEmail, validatePassword } from '../utils.js';

describe('roleHome', () => {
  it('returns the correct home route per role', () => {
    expect(roleHome('admin')).toBe('/admin');
    expect(roleHome('teacher')).toBe('/teacher');
    expect(roleHome('student')).toBe('/dashboard');
    expect(roleHome(undefined)).toBe('/dashboard');
  });
});

describe('progressPercent', () => {
  it('computes clamped rounded percentages', () => {
    expect(progressPercent(0, 4)).toBe(0);
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(4, 4)).toBe(100);
    expect(progressPercent(9, 4)).toBe(100);
    expect(progressPercent(2, 0)).toBe(0);
    expect(progressPercent(null, undefined)).toBe(0);
  });
});

describe('formatScore', () => {
  it('formats numeric scores and handles missing values', () => {
    expect(formatScore(92)).toBe('92%');
    expect(formatScore(87.6)).toBe('88%');
    expect(formatScore('75.4')).toBe('75%');
    expect(formatScore(null)).toBe('Not graded');
    expect(formatScore(undefined)).toBe('Not graded');
    expect(formatScore('abc')).toBe('Not graded');
  });
});

describe('formatDate', () => {
  it('formats ISO dates and ignores invalid input', () => {
    expect(formatDate('2026-01-15T10:00:00.000Z')).toMatch(/2026/);
    expect(formatDate('not-a-date')).toBe('');
    expect(formatDate(null)).toBe('');
  });
});

describe('input validators', () => {
  it('validates email addresses', () => {
    expect(validateEmail('student@example.com')).toBe(true);
    expect(validateEmail('bad-email')).toBe(false);
    expect(validateEmail('')).toBe(false);
  });

  it('validates password strength', () => {
    expect(validatePassword('Password123')).toBe('');
    expect(validatePassword('short1')).toMatch(/at least 8/);
    expect(validatePassword('allletters')).toMatch(/letter and a number/);
    expect(validatePassword('12345678')).toMatch(/letter and a number/);
  });
});
